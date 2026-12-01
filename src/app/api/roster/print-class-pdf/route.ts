import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import fs from "fs";
import path from "path";
import os from "os";
import { execFile } from "child_process";
import { promisify } from "util";
import {
  findWaliKelasForClass,
  getProgramKeahlian,
  isCeremonySlot,
} from "@/lib/class-print-helper";

export const dynamic = "force-dynamic";

const execFileAsync = promisify(execFile);

function escapeHtml(value: string): string {
  return (value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const classId = searchParams.get("id");

    if (!classId) {
      return NextResponse.json({ error: "Parameter 'id' kelas diperlukan." }, { status: 400 });
    }

    const classGroup = await prisma.classGroup.findUnique({
      where: { id: classId },
    });

    if (!classGroup) {
      return NextResponse.json({ error: "Kelas tidak ditemukan." }, { status: 404 });
    }

    const [activeDays, schedules, additionalDuties, rawPrintConfig] = await Promise.all([
      prisma.activeDay.findMany({
        where: { isActive: true },
        orderBy: { dayNumber: "asc" },
        include: {
          timeSlots: {
            orderBy: { periodNumber: "asc" },
          },
        },
      }),
      prisma.schedule.findMany({
        where: { classGroupId: classId },
        include: {
          activeDay: true,
          timeSlot: true,
          teacher: true,
          subject: true,
          room: true,
        },
      }),
      prisma.additionalDuty.findMany({
        include: {
          teacher: true,
        },
      }),
      prisma.schoolPrintConfig.findUnique({
        where: { id: "default" },
      }),
    ]);

    const printConfig = rawPrintConfig ?? {
      logoDataUrl: null,
      govLine: "PEMERINTAH PROVINSI SULAWESI SELATAN",
      deptLine: "DINAS PENDIDIKAN",
      schoolName: "UPT SMK NEGERI 2 PAREPARE",
      addressLine: "Jl. Jend. Ahmad Yani No. 151 ☎ (0421) 21962 - Fax. (0421) 28149 Parepare 91131",
      contactLine: "Email: smkn2pare2@gmail.com     Website: www.smknegeri2parepare.sch.id",
      docTitle: "JADWAL PELAKSANAAN PEMBELAJARAN TATAP MUKA DI KELAS",
      semesterTp: "Ganjil / 2026-2027",
      effectiveDate: "13 Juli 2026",
    };

    let logoSrc = printConfig.logoDataUrl || "";
    if (!logoSrc) {
      const logoPath = path.join(process.cwd(), "public", "logo-sulsel.png");
      if (fs.existsSync(logoPath)) {
        logoSrc = `data:image/png;base64,${fs.readFileSync(logoPath).toString("base64")}`;
      }
    }

    const programKeahlian = getProgramKeahlian(classGroup.code || classGroup.name);
    const waliKelas = findWaliKelasForClass(classGroup.name, classGroup.code, additionalDuties);

    const dayRowsHtml = activeDays
      .map((day) => {
        const sortedSlots = [...day.timeSlots].sort((a, b) => a.periodNumber - b.periodNumber);
        const rows: Array<{
          type: "CEREMONY" | "BREAK" | "TEACHING";
          time: string;
          periodNum: string | number;
          subjectName: string;
          teacherName: string;
          roomName: string;
        }> = [];

        let hasCeremonySlot = sortedSlots.some((s) => isCeremonySlot(s));
        if (day.dayNumber === 1 && !hasCeremonySlot) {
          rows.push({
            type: "CEREMONY",
            time: "07.00 - 08.00",
            periodNum: "",
            subjectName: "UPACARA BENDERA",
            teacherName: "",
            roomName: "LP",
          });
        }

        let regularIndex = 1;
        for (const slot of sortedSlots) {
          const timeStr = `${slot.startTime.replace(":", ".")} - ${slot.endTime.replace(":", ".")}`;
          if (isCeremonySlot(slot)) {
            rows.push({
              type: "CEREMONY",
              time: timeStr,
              periodNum: "",
              subjectName: slot.label ? slot.label.toUpperCase() : "UPACARA BENDERA",
              teacherName: "",
              roomName: "LP",
            });
            continue;
          }

          if (slot.isBreak) {
            rows.push({
              type: "BREAK",
              time: timeStr,
              periodNum: "",
              subjectName: slot.label || "Istirahat",
              teacherName: "",
              roomName: "",
            });
            continue;
          }

          const slotSchedules = schedules.filter(
            (s) => s.activeDayId === day.id && s.timeSlotId === slot.id
          );

          const subjects = Array.from(
            new Set(slotSchedules.map((s) => s.subject?.name?.toUpperCase()).filter(Boolean))
          );
          const teachersList = Array.from(
            new Set(slotSchedules.map((s) => s.teacher?.name).filter(Boolean))
          );
          const roomsList = Array.from(
            new Set(
              slotSchedules
                .map((s) => s.room?.code?.toUpperCase() || s.room?.name?.toUpperCase())
                .filter(Boolean)
            )
          );

          rows.push({
            type: "TEACHING",
            time: timeStr,
            periodNum: regularIndex++,
            subjectName: subjects.join(" / "),
            teacherName: teachersList.join(" / "),
            roomName: roomsList.join(" / "),
          });
        }

        if (rows.length === 0) return "";

        const letters = day.dayName.toUpperCase().split("").join("<br/>");
        return rows
          .map((row, idx) => {
            const dayCell =
              idx === 0
                ? `<td rowspan="${rows.length}" class="day-cell">${letters}</td>`
                : "";

            if (row.type === "CEREMONY") {
              return `<tr class="ceremony-row">
                ${dayCell}
                <td class="time-cell">${escapeHtml(row.time)}</td>
                <td class="num-cell"></td>
                <td class="subject-cell center bold">${escapeHtml(row.subjectName)}</td>
                <td class="teacher-cell"></td>
                <td class="room-cell center bold">${escapeHtml(row.roomName)}</td>
              </tr>`;
            }

            if (row.type === "BREAK") {
              return `<tr class="break-row">
                ${dayCell}
                <td class="time-cell">${escapeHtml(row.time)}</td>
                <td class="num-cell"></td>
                <td colspan="3" class="break-text">${escapeHtml(row.subjectName)}</td>
              </tr>`;
            }

            return `<tr>
              ${dayCell}
              <td class="time-cell">${escapeHtml(row.time)}</td>
              <td class="num-cell">${row.periodNum}</td>
              <td class="subject-cell">${escapeHtml(row.subjectName)}</td>
              <td class="teacher-cell">${escapeHtml(row.teacherName)}</td>
              <td class="room-cell">${escapeHtml(row.roomName)}</td>
            </tr>`;
          })
          .join("\n");
      })
      .join("\n");

    const htmlDoc = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Jadwal Kelas ${escapeHtml(classGroup.name)}</title>
  <style>
    @page { size: A4 portrait; margin: 5mm 7mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body {
      margin: 0;
      padding: 0;
      background: white;
      color: black;
      font-family: "Times New Roman", Times, serif;
      line-height: 1.05;
    }
    #print-root {
      width: 100%;
    }
    .kop {
      display: flex;
      align-items: center;
      gap: 10px;
      padding-bottom: 4px;
    }
    .kop-logo {
      width: 58px;
      text-align: center;
      flex-shrink: 0;
    }
    .kop-logo img {
      width: 54px;
      max-height: 70px;
      object-fit: contain;
    }
    .kop-text {
      flex: 1;
      text-align: center;
      line-height: 1.08;
    }
    .kop-gov { font-size: 11.5pt; font-weight: bold; text-transform: uppercase; }
    .kop-dept { font-size: 11.5pt; font-weight: bold; text-transform: uppercase; }
    .kop-school { font-size: 13.5pt; font-weight: 900; text-transform: uppercase; letter-spacing: 0.4px; }
    .kop-sub { font-size: 8pt; }
    .double-line-top { border-bottom: 2.5px solid #000; margin-bottom: 1.5px; }
    .double-line-bot { border-bottom: 1px solid #000; margin-bottom: 6px; }
    .doc-title {
      text-align: center;
      font-weight: bold;
      font-size: 10.5pt;
      text-transform: uppercase;
      margin-bottom: 6px;
    }
    .meta-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9pt;
      margin-bottom: 6px;
    }
    .meta-table td {
      padding: 1px 2px;
      vertical-align: top;
    }
    .meta-label { width: 135px; font-weight: bold; }
    .meta-colon { width: 10px; font-weight: bold; }
    .meta-val { font-weight: normal; }
    .meta-right { text-align: left; font-weight: bold; width: 42%; }
    table.sched {
      width: 100%;
      border-collapse: collapse;
      border: 1.5px solid #000;
      font-size: 7.5pt;
    }
    table.sched th, table.sched td {
      border: 1px solid #000;
      padding: 1.5px 4px;
      line-height: 1.05;
      vertical-align: middle;
    }
    table.sched thead th {
      background-color: #70AD47;
      color: #000;
      font-weight: bold;
      text-align: center;
      font-size: 8.5pt;
      padding: 3px 4px;
    }
    table.sched thead th.corner {
      background-color: #FCE4D6;
    }
    .day-cell {
      width: 24px;
      background-color: #FCE4D6;
      text-align: center;
      font-weight: bold;
      font-size: 7.5pt;
      line-height: 1.05;
      padding: 2px 1px !important;
    }
    .time-cell { width: 72px; text-align: center; white-space: nowrap; }
    .num-cell { width: 22px; text-align: center; font-weight: bold; }
    .subject-cell { text-align: center; }
    .teacher-cell { width: 32%; text-align: center; }
    .room-cell { width: 14%; text-align: center; }
    .center { text-align: center; }
    .bold { font-weight: bold; }
    .ceremony-row td:not(.day-cell) {
      background-color: #FFFF00;
      font-weight: bold;
    }
    .break-row td:not(.day-cell) {
      background-color: #00B050;
      color: #FFFFFF;
      font-weight: bold;
      text-align: center;
    }
  </style>
</head>
<body>
  <div id="print-root">
    <div class="kop">
      <div class="kop-logo">
        ${logoSrc ? `<img src="${logoSrc}" alt="Logo" />` : ""}
      </div>
      <div class="kop-text">
        <div class="kop-gov">${escapeHtml(printConfig.govLine)}</div>
        <div class="kop-dept">${escapeHtml(printConfig.deptLine)}</div>
        <div class="kop-school">${escapeHtml(printConfig.schoolName)}</div>
        ${printConfig.addressLine ? `<div class="kop-sub">${escapeHtml(printConfig.addressLine)}</div>` : ""}
        ${printConfig.contactLine ? `<div class="kop-sub">${escapeHtml(printConfig.contactLine)}</div>` : ""}
      </div>
    </div>
    <div class="double-line-top"></div>
    <div class="double-line-bot"></div>

    <div class="doc-title">JADWAL PELAKSANAAN TATAP MUKA</div>

    <table class="meta-table">
      <tr>
        <td class="meta-label">PROGRAM KEAHLIAN</td>
        <td class="meta-colon">:</td>
        <td class="meta-val">${escapeHtml(programKeahlian)}</td>
        <td class="meta-right"></td>
      </tr>
      <tr>
        <td class="meta-label">KELAS</td>
        <td class="meta-colon">:</td>
        <td class="meta-val">${escapeHtml(classGroup.name)}</td>
        <td class="meta-right"></td>
      </tr>
      <tr>
        <td class="meta-label">SEMESTER</td>
        <td class="meta-colon">:</td>
        <td class="meta-val">${escapeHtml(printConfig.semesterTp)}</td>
        <td class="meta-right">Wali Kelas : <span style="font-weight: normal;">${escapeHtml(waliKelas)}</span></td>
      </tr>
    </table>

    <table class="sched">
      <thead>
        <tr>
          <th class="corner"></th>
          <th colspan="2">JAM</th>
          <th>MAPEL</th>
          <th>NAMA GURU</th>
          <th>RUANG</th>
        </tr>
      </thead>
      <tbody>
        ${dayRowsHtml}
      </tbody>
    </table>
  </div>

  <script>
    (function () {
      var root = document.getElementById('print-root');
      if (root) {
        var maxH = 1040;
        var h = root.scrollHeight;
        if (h > maxH) {
          root.style.zoom = (maxH / h).toFixed(3);
        }
      }
    })();
  </script>
</body>
</html>`;

    const tmpDir = os.tmpdir();
    const tmpHtml = path.join(tmpDir, `jadwal_kelas_${classGroup.id}_${Date.now()}.html`);
    const tmpPdf = path.join(tmpDir, `jadwal_kelas_${classGroup.id}_${Date.now()}.pdf`);

    fs.writeFileSync(tmpHtml, htmlDoc, "utf-8");

    const edgePaths = [
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    ];

    let edgeExe = null;
    for (const ep of edgePaths) {
      if (fs.existsSync(ep)) {
        edgeExe = ep;
        break;
      }
    }

    if (edgeExe) {
      try {
        await execFileAsync(edgeExe, [
          "--headless",
          "--disable-gpu",
          "--no-pdf-header-footer",
          `--print-to-pdf=${tmpPdf}`,
          tmpHtml,
        ]);

        if (fs.existsSync(tmpPdf) && fs.statSync(tmpPdf).size > 0) {
          const pdfBuffer = fs.readFileSync(tmpPdf);

          try {
            fs.unlinkSync(tmpHtml);
            fs.unlinkSync(tmpPdf);
          } catch {}

          const cleanClassName = classGroup.name.replace(/[^a-zA-Z0-9_-]/g, "_");
          return new NextResponse(pdfBuffer, {
            status: 200,
            headers: {
              "Content-Type": "application/pdf",
              "Content-Disposition": `attachment; filename="Jadwal_Kelas_${cleanClassName}.pdf"`,
            },
          });
        }
      } catch (edgeErr) {
        console.error("Gagal menjalankan Edge headless untuk PDF:", edgeErr);
      }
    }

    return new NextResponse(htmlDoc, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
      },
    });
  } catch (err: any) {
    console.error("Error generating class schedule PDF:", err);
    return NextResponse.json({ error: err.message || "Gagal mencetak jadwal kelas" }, { status: 500 });
  }
}
