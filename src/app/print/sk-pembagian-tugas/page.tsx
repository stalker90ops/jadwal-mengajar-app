"use client";

import React, { useEffect, useState, useMemo, useRef, Suspense } from "react";
import Link from "next/link";
import {
  Printer,
  ArrowLeft,
  FileSpreadsheet,
  SlidersHorizontal,
} from "lucide-react";
import { downloadCsvFile } from "@/lib/csv-helper";

interface Teacher {
  id: string;
  code: string;
  nip: string | null;
  name: string;
  phone: string | null;
  maxPeriods: number;
}

interface Subject {
  id: string;
  code: string;
  name: string;
}

interface ClassGroup {
  id: string;
  code: string;
  name: string;
  grade: string;
}

interface TeachingAssignment {
  id: string;
  teacherId: string | null;
  subjectId: string;
  classGroupId: string;
  totalPeriods: number;
  subject?: Subject;
  classGroup?: ClassGroup;
}

interface ScheduleItem {
  id: string;
  teacherId: string;
  subjectId: string;
  classGroupId: string;
  subject?: Subject;
  classGroup?: ClassGroup;
}

interface AdditionalDuty {
  id: string;
  category: "TTU" | "TTLE";
  name: string;
  equivalentHours: number;
  teacherId: string | null;
  nomorSk: string | null;
  notes: string | null;
}

interface SubjectMatrixRow {
  subjectName: string;
  classHours: Record<string, number>;
}

function detectEmploymentStatus(nip: string | null): string {
  const clean = (nip || "").replace(/\D/g, "");
  if (!clean || clean.length < 15) return "Honorer";
  const sub = clean.slice(8, 14);
  if (sub.endsWith("21")) return "PPPK";
  return "PNS";
}

function stripGradePrefix(className: string, grade: string): string {
  const trimmed = (className || "").trim();
  const re = new RegExp(`^${grade}\\s+`, "i");
  return trimmed.replace(re, "").trim() || trimmed;
}

function SkPembagianTugasContent() {
  const [loading, setLoading] = useState(true);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [assignments, setAssignments] = useState<TeachingAssignment[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [additionalDuties, setAdditionalDuties] = useState<AdditionalDuty[]>([]);

  const [lampiranMode, setLampiranMode] = useState<"LAMPIRAN_1" | "LAMPIRAN_2">("LAMPIRAN_1");
  const [hourSource, setHourSource] = useState<"SCHEDULES" | "ASSIGNMENTS">("SCHEDULES");
  const [showSettings, setShowSettings] = useState(false);
  const [autoZoom, setAutoZoom] = useState<number>(1);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const tableRef = useRef<HTMLTableElement | null>(null);

  // Konfigurasi SK & Pejabat Penandatangan
  const [skConfig, setSkConfig] = useState({
    lampiranLabel: "Lampiran 1 : SK Kepala UPT SMKN 2 Parepare",
    lampiran2Label: "Lampiran 2 : SK Kepala UPT SMKN 2 Parepare",
    nomorSk: "421.5/001/UPT SMKN.2/PRP/DISDIK",
    tanggalSk: "03 Januari 2026",
    judulLampiran1: "PEMBAGIAN TUGAS GURU DALAM KEGIATAN PEMBELAJARAN",
    judulLampiran2: "PENETAPAN GURU PADA TUGAS TAMBAHAN",
    jabatanKepala: "Kepala UPT SMKN 2 Parepare,",
    namaKepala: "ANWAR NUR, S.Pd, M.Si",
    pangkatKepala: "Pangkat : Pembina Utama Muda",
    nipKepala: "NIP. 197304281999031003",
  });

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const res = await fetch("/api/master");
        if (res.ok) {
          const data = await res.json();
          setTeachers(data.teachers || []);
          setClasses(data.classes || []);
          setAssignments(data.assignments || []);
          setSchedules(data.schedules || []);
          setAdditionalDuties(data.additionalDuties || []);
        }
      } catch (err) {
        console.error("Gagal memuat data master:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  // Kelompokkan kelas per tingkat X, XI, XII
  const groupedClasses = useMemo(() => {
    const gradeX = classes.filter((c) => c.grade.toUpperCase() === "X");
    const gradeXI = classes.filter((c) => c.grade.toUpperCase() === "XI");
    const gradeXII = classes.filter((c) => c.grade.toUpperCase() === "XII");
    return { gradeX, gradeXI, gradeXII, all: [...gradeX, ...gradeXI, ...gradeXII] };
  }, [classes]);

  // Hitung baris matriks Lampiran 1 per guru -> per mapel (tiap mapel punya baris sendiri)
  const teacherMatrixRows = useMemo(() => {
    return teachers.map((t, index) => {
      const subjectMap = new Map<string, SubjectMatrixRow>();
      let teachingHours = 0;

      if (hourSource === "SCHEDULES") {
        const tScheds = schedules.filter((s) => s.teacherId === t.id);
        for (const s of tScheds) {
          const subKey = s.subjectId || s.subject?.name || "MAPEL";
          const subName = s.subject?.name || "Mata Pelajaran";
          if (!subjectMap.has(subKey)) {
            subjectMap.set(subKey, { subjectName: subName, classHours: {} });
          }
          if (s.classGroupId) {
            const entry = subjectMap.get(subKey)!;
            entry.classHours[s.classGroupId] = (entry.classHours[s.classGroupId] || 0) + 1;
            teachingHours += 1;
          }
        }
      } else {
        const tAssigns = assignments.filter((a) => a.teacherId === t.id);
        for (const a of tAssigns) {
          const subKey = a.subjectId || a.subject?.name || "MAPEL";
          const subName = a.subject?.name || "Mata Pelajaran";
          if (!subjectMap.has(subKey)) {
            subjectMap.set(subKey, { subjectName: subName, classHours: {} });
          }
          if (a.classGroupId) {
            const jp = Number(a.totalPeriods) || 0;
            const entry = subjectMap.get(subKey)!;
            entry.classHours[a.classGroupId] = (entry.classHours[a.classGroupId] || 0) + jp;
            teachingHours += jp;
          }
        }
      }

      const subjectRows: SubjectMatrixRow[] =
        subjectMap.size > 0
          ? Array.from(subjectMap.values())
          : [{ subjectName: "-", classHours: {} }];

      const duties = additionalDuties.filter((d) => d.teacherId === t.id);
      let ttuHours = 0;
      let ttleHours = 0;
      for (const d of duties) {
        const h = Number(d.equivalentHours) || 0;
        if (d.category === "TTU" || h === 12) {
          ttuHours += 12;
        } else {
          ttleHours += h;
        }
      }

      const hasTTU = ttuHours > 0;
      const recognizedDutyHours = hasTTU ? 12 : Math.min(6, ttleHours);
      const totalJam = teachingHours + recognizedDutyHours;
      const minTeaching = hasTTU ? 12 : ttleHours > 0 ? 18 : 24;
      const isValidTPG = totalJam >= 24 && teachingHours >= minTeaching;

      const keterangan = isValidTPG
        ? "Memenuhi (≥24 JP)"
        : teachingHours === 0 && duties.length === 0
        ? "Belum Ada Jam"
        : `Kurang ${Math.max(0, 24 - totalJam)} JP`;

      return {
        no: index + 1,
        teacher: t,
        statusPegawai: detectEmploymentStatus(t.nip),
        subjectRows,
        teachingHours,
        duties,
        recognizedDutyHours,
        totalJam,
        isValidTPG,
        keterangan,
      };
    });
  }, [teachers, schedules, assignments, additionalDuties, hourSource]);

  // Auto-fit horizontal agar kolom TOTAL JAM & KETERANGAN tidak pernah terpotong pada A4 Landscape
  useEffect(() => {
    if (loading || lampiranMode !== "LAMPIRAN_1" || !tableRef.current || !sheetRef.current) {
      setAutoZoom(1);
      return;
    }
    setAutoZoom(1);
    const timer = setTimeout(() => {
      if (!tableRef.current || !sheetRef.current) return;
      const tableWidth = tableRef.current.scrollWidth;
      const maxLandscapePx = 1075; // ~285mm aman untuk A4 landscape (297mm - margin)
      if (tableWidth > maxLandscapePx) {
        const scale = Math.max(0.65, Number((maxLandscapePx / tableWidth).toFixed(3)));
        setAutoZoom(scale);
      } else {
        setAutoZoom(1);
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [loading, lampiranMode, teacherMatrixRows, groupedClasses]);

  // Hitung daftar guru yang memiliki tugas tambahan untuk Lampiran 2
  const lampiran2Rows = useMemo(() => {
    return teachers
      .map((t) => {
        const duties = additionalDuties.filter((d) => d.teacherId === t.id);
        return { teacher: t, duties };
      })
      .filter((item) => item.duties.length > 0)
      .map((item, idx) => ({
        no: idx + 1,
        teacher: item.teacher,
        statusPegawai: detectEmploymentStatus(item.teacher.nip),
        rutin: "Guru Mapel",
        tambahan: item.duties.map((d) => d.name).join(" / "),
        ket: item.duties
          .map((d) => `${d.equivalentHours} JP${d.nomorSk ? ` (SK: ${d.nomorSk})` : ""}`)
          .join("; "),
      }));
  }, [teachers, additionalDuties]);

  const handleExportCsv = () => {
    if (lampiranMode === "LAMPIRAN_1") {
      const headers = [
        "NO.",
        "NAMA GURU / NIP GURU",
        "MATA PELAJARAN",
        ...groupedClasses.all.map((c) => c.name),
        "JML JAM",
        "TUGAS TAMBAHAN (NAMA)",
        "TUGAS TAMBAHAN (JP)",
        "TOTAL JAM",
        "KETERANGAN",
      ];
      const rows: (string | number)[][] = [];
      for (const r of teacherMatrixRows) {
        r.subjectRows.forEach((sub, sIdx) => {
          rows.push([
            sIdx === 0 ? r.no : "",
            sIdx === 0 ? `${r.teacher.name} / ${r.teacher.nip || "-"} (${r.statusPegawai})` : "",
            sub.subjectName === "-" ? "-" : `- ${sub.subjectName}`,
            ...groupedClasses.all.map((c) => sub.classHours[c.id] || ""),
            sIdx === 0 ? r.teachingHours : "",
            sIdx === 0 ? r.duties.map((d) => d.name).join("; ") || "-" : "",
            sIdx === 0 ? r.duties.map((d) => d.equivalentHours).join("; ") || "-" : "",
            sIdx === 0 ? r.totalJam : "",
            sIdx === 0 ? r.keterangan : "",
          ]);
        });
      }
      downloadCsvFile("Lampiran_1_Pembagian_Tugas_Guru.csv", headers, rows);
    } else {
      const headers = ["NO.", "NAMA / NIP", "STATUS", "BIDANG TUGAS RUTIN", "BIDANG TUGAS TAMBAHAN", "KET."];
      const rows = lampiran2Rows.map((r) => [
        r.no,
        `${r.teacher.name}\n${r.teacher.nip || "-"}`,
        r.statusPegawai,
        r.rutin,
        r.tambahan,
        r.ket,
      ]);
      downloadCsvFile("Lampiran_2_Penetapan_Tugas_Tambahan.csv", headers, rows);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white p-6 rounded-2xl shadow-md text-center space-y-3">
          <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-sm font-semibold text-slate-700">
            Menyiapkan Format SK Pembagian Tugas Guru...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 py-4 px-3 sm:px-6">
      {/* ==================== TOP ACTION BAR (NO PRINT) ==================== */}
      <div className="max-w-[297mm] mx-auto mb-4 bg-slate-900 text-white p-3.5 rounded-2xl shadow-xl space-y-3 no-print border border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/roster"
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl transition-colors"
              title="Kembali ke Panel Admin"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="font-bold text-sm leading-tight">
                Generator PDF SK Pembagian Tugas Guru (Lampiran 1 &amp; 2)
              </h1>
              <p className="text-[11px] text-slate-400">
                Otomatis terhubung dengan database Guru, Kelas X/XI/XII, Jam Mengajar &amp; Tugas Tambahan
                {lampiranMode === "LAMPIRAN_1" && autoZoom < 1
                  ? ` (Auto-Fit ${Math.round(autoZoom * 100)}%)`
                  : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Switch Lampiran 1 vs Lampiran 2 */}
            <div className="flex bg-slate-800 p-1 rounded-xl border border-slate-700">
              <button
                onClick={() => setLampiranMode("LAMPIRAN_1")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  lampiranMode === "LAMPIRAN_1"
                    ? "bg-blue-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Lampiran 1 (Matriks Mengajar)
              </button>
              <button
                onClick={() => setLampiranMode("LAMPIRAN_2")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  lampiranMode === "LAMPIRAN_2"
                    ? "bg-blue-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Lampiran 2 (Tugas Tambahan)
              </button>
            </div>

            {lampiranMode === "LAMPIRAN_1" && (
              <select
                value={hourSource}
                onChange={(e) => setHourSource(e.target.value as "SCHEDULES" | "ASSIGNMENTS")}
                className="bg-slate-800 border border-slate-700 text-white text-xs font-semibold px-3 py-2 rounded-xl outline-none"
                title="Sumber penghitungan jam mengajar per kelas"
              >
                <option value="SCHEDULES">Sumber: Jadwal Terpasang ({schedules.length} JP)</option>
                <option value="ASSIGNMENTS">Sumber: Beban Mengajar ({assignments.length} Item)</option>
              </select>
            )}

            <button
              onClick={() => setShowSettings((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                showSettings ? "bg-amber-600 text-white" : "bg-slate-700 hover:bg-slate-600 text-white"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Edit Nomor SK &amp; TTD</span>
            </button>

            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export CSV</span>
            </button>

            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-600/30"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak / Save PDF</span>
            </button>
          </div>
        </div>

        {/* Panel Edit Nomor SK, Tanggal, & Kepala Sekolah */}
        {showSettings && (
          <div className="pt-3 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-slate-400 mb-1">Label Lampiran 1</label>
              <input
                type="text"
                value={skConfig.lampiranLabel}
                onChange={(e) => setSkConfig({ ...skConfig, lampiranLabel: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Nomor SK</label>
              <input
                type="text"
                value={skConfig.nomorSk}
                onChange={(e) => setSkConfig({ ...skConfig, nomorSk: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Tanggal SK</label>
              <input
                type="text"
                value={skConfig.tanggalSk}
                onChange={(e) => setSkConfig({ ...skConfig, tanggalSk: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Nama Kepala Sekolah</label>
              <input
                type="text"
                value={skConfig.namaKepala}
                onChange={(e) => setSkConfig({ ...skConfig, namaKepala: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Jabatan Penandatangan</label>
              <input
                type="text"
                value={skConfig.jabatanKepala}
                onChange={(e) => setSkConfig({ ...skConfig, jabatanKepala: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Pangkat Kepala Sekolah</label>
              <input
                type="text"
                value={skConfig.pangkatKepala}
                onChange={(e) => setSkConfig({ ...skConfig, pangkatKepala: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">NIP Kepala Sekolah</label>
              <input
                type="text"
                value={skConfig.nipKepala}
                onChange={(e) => setSkConfig({ ...skConfig, nipKepala: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-white"
              />
            </div>
          </div>
        )}
      </div>

      {/* ==================== LEMBAR DOKUMEN CETAK SK ==================== */}
      <div
        ref={sheetRef}
        style={{
          fontFamily: '"Times New Roman", Times, serif',
          lineHeight: 1.12,
          zoom: lampiranMode === "LAMPIRAN_1" ? autoZoom : 1,
        }}
        className="print-sheet max-w-[297mm] mx-auto bg-white p-4 sm:p-5 rounded-none sm:rounded-xl shadow-xl sm:border border-slate-200 text-black"
      >
        {/* Header Lampiran SK */}
        <div className="text-[8.5pt] mb-2.5 leading-snug">
          <div className="font-bold">
            {lampiranMode === "LAMPIRAN_1" ? skConfig.lampiranLabel : skConfig.lampiran2Label}
          </div>
          <div className="pl-20">Nomor &nbsp;&nbsp;: {skConfig.nomorSk}</div>
          <div className="pl-20">Tanggal : {skConfig.tanggalSk}</div>
        </div>

        {/* Judul Lampiran */}
        <div className="text-center font-bold text-[10.5pt] uppercase mb-2.5 tracking-wide">
          {lampiranMode === "LAMPIRAN_1" ? skConfig.judulLampiran1 : skConfig.judulLampiran2}
        </div>

        {lampiranMode === "LAMPIRAN_1" ? (
          <table
            ref={tableRef}
            className="w-full border-collapse border-[1.5px] border-black text-[6.5pt]"
          >
            <thead>
              <tr className="bg-slate-100 font-bold text-center">
                <th rowSpan={2} className="border border-black px-1 py-1 w-5">
                  NO.
                </th>
                <th rowSpan={2} className="border border-black px-1 py-1 w-[108px]">
                  NAMA GURU / NIP GURU
                </th>
                <th rowSpan={2} className="border border-black px-1 py-1 w-[108px]">
                  MATA PELAJARAN
                </th>
                {groupedClasses.gradeX.length > 0 && (
                  <th
                    colSpan={groupedClasses.gradeX.length}
                    className="border border-black px-0.5 py-1 bg-blue-50"
                  >
                    KELAS X MERDEKA
                  </th>
                )}
                {groupedClasses.gradeXI.length > 0 && (
                  <th
                    colSpan={groupedClasses.gradeXI.length}
                    className="border border-black px-0.5 py-1 bg-emerald-50"
                  >
                    KELAS XI MERDEKA
                  </th>
                )}
                {groupedClasses.gradeXII.length > 0 && (
                  <th
                    colSpan={groupedClasses.gradeXII.length}
                    className="border border-black px-0.5 py-1 bg-amber-50"
                  >
                    KELAS XII MERDEKA
                  </th>
                )}
                <th rowSpan={2} className="border border-black px-0.5 py-1 w-7">
                  JML JAM
                </th>
                <th colSpan={2} className="border border-black px-0.5 py-1">
                  TUGAS TAMBAHAN
                </th>
                <th rowSpan={2} className="border border-black px-0.5 py-1 w-8">
                  TOTAL JAM
                </th>
                <th rowSpan={2} className="border border-black px-0.5 py-1 w-[54px]">
                  KETERANGAN
                </th>
              </tr>
              <tr className="bg-slate-50 font-bold text-center text-[6pt]">
                {groupedClasses.gradeX.map((c) => (
                  <th key={c.id} className="border border-black px-[1px] py-1 align-bottom w-[14px]">
                    <div className="vertical-col">{stripGradePrefix(c.name, "X")}</div>
                  </th>
                ))}
                {groupedClasses.gradeXI.map((c) => (
                  <th key={c.id} className="border border-black px-[1px] py-1 align-bottom w-[14px]">
                    <div className="vertical-col">{stripGradePrefix(c.name, "XI")}</div>
                  </th>
                ))}
                {groupedClasses.gradeXII.map((c) => (
                  <th key={c.id} className="border border-black px-[1px] py-1 align-bottom w-[14px]">
                    <div className="vertical-col">{stripGradePrefix(c.name, "XII")}</div>
                  </th>
                ))}
                <th className="border border-black px-1 py-1 w-[74px]">NAMA</th>
                <th className="border border-black px-0.5 py-1 w-5">JP</th>
              </tr>
            </thead>
            <tbody>
              {teacherMatrixRows.map((row) => {
                const subCount = row.subjectRows.length;
                return row.subjectRows.map((sub, subIdx) => {
                  const isFirstSub = subIdx === 0;
                  const isLastSub = subIdx === subCount - 1;

                  return (
                    <tr
                      key={`${row.teacher.id}-${subIdx}`}
                      className={`break-inside-avoid ${
                        isLastSub ? "border-b-[1.5px] border-black" : ""
                      }`}
                    >
                      {isFirstSub && (
                        <td
                          rowSpan={subCount}
                          className="border border-black px-0.5 py-1 text-center align-top"
                        >
                          {row.no}
                        </td>
                      )}
                      {isFirstSub && (
                        <td
                          rowSpan={subCount}
                          className="border border-black px-1 py-1 align-top break-words"
                        >
                          <div className="font-bold leading-tight">{row.teacher.name}</div>
                          <div className="text-[6pt] text-slate-700 leading-tight">
                            {row.teacher.nip || "-"}
                          </div>
                          <div className="text-[6pt] font-semibold leading-tight">
                            {row.statusPegawai}
                          </div>
                        </td>
                      )}

                      {/* Baris per Mata Pelajaran dengan garis pemisah antar mapel */}
                      <td className="border border-black px-1 py-0.5 align-middle leading-tight">
                        {sub.subjectName === "-" ? (
                          <span className="text-slate-400">-</span>
                        ) : (
                          <span>- {sub.subjectName}</span>
                        )}
                      </td>

                      {groupedClasses.all.map((c) => {
                        const jp = sub.classHours[c.id] || 0;
                        return (
                          <td
                            key={c.id}
                            className={`border border-black px-[1px] py-0.5 text-center align-middle ${
                              jp > 0 ? "font-bold bg-slate-50/70" : ""
                            }`}
                          >
                            {jp > 0 ? jp : ""}
                          </td>
                        );
                      })}

                      {isFirstSub && (
                        <td
                          rowSpan={subCount}
                          className="border border-black px-0.5 py-1 text-center font-bold align-middle"
                        >
                          {row.teachingHours}
                        </td>
                      )}
                      {isFirstSub && (
                        <td
                          rowSpan={subCount}
                          className="border border-black px-1 py-1 align-top break-words"
                        >
                          {row.duties.length === 0 ? (
                            <div className="text-center">-</div>
                          ) : (
                            row.duties.map((d) => (
                              <div key={d.id} className="leading-tight">
                                {d.name}
                              </div>
                            ))
                          )}
                        </td>
                      )}
                      {isFirstSub && (
                        <td
                          rowSpan={subCount}
                          className="border border-black px-0.5 py-1 text-center align-top"
                        >
                          {row.duties.length === 0 ? (
                            <div>-</div>
                          ) : (
                            row.duties.map((d) => (
                              <div key={d.id} className="font-bold leading-tight">
                                {d.equivalentHours}
                              </div>
                            ))
                          )}
                        </td>
                      )}
                      {isFirstSub && (
                        <td
                          rowSpan={subCount}
                          className="border border-black px-0.5 py-1 text-center font-bold align-middle"
                        >
                          {row.totalJam}
                        </td>
                      )}
                      {isFirstSub && (
                        <td
                          rowSpan={subCount}
                          className="border border-black px-0.5 py-1 text-center align-middle text-[6pt] leading-tight"
                        >
                          {row.keterangan}
                        </td>
                      )}
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>
        ) : (
          <table className="w-full border-collapse border border-black text-[8.5pt]">
            <thead>
              <tr className="bg-slate-100 font-bold text-center">
                <th rowSpan={2} className="border border-black px-2 py-1.5 w-10">
                  NO.
                </th>
                <th rowSpan={2} className="border border-black px-3 py-1.5 w-64">
                  NAMA / NIP
                </th>
                <th rowSpan={2} className="border border-black px-2 py-1.5 w-24">
                  STATUS
                </th>
                <th colSpan={2} className="border border-black px-2 py-1.5">
                  BIDANG TUGAS
                </th>
                <th rowSpan={2} className="border border-black px-2 py-1.5 w-36">
                  KET.
                </th>
              </tr>
              <tr className="bg-slate-50 font-bold text-center">
                <th className="border border-black px-2 py-1 w-28">RUTIN</th>
                <th className="border border-black px-3 py-1">TAMBAHAN</th>
              </tr>
            </thead>
            <tbody>
              {lampiran2Rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="border border-black py-6 text-center text-slate-500">
                    Belum ada data tugas tambahan guru yang terdaftar.
                  </td>
                </tr>
              ) : (
                lampiran2Rows.map((r) => (
                  <tr key={r.teacher.id} className="break-inside-avoid">
                    <td className="border border-black px-2 py-1.5 text-center align-top">
                      {r.no}
                    </td>
                    <td className="border border-black px-3 py-1.5 align-top">
                      <div className="font-bold">{r.teacher.name}</div>
                      <div className="text-[7.5pt]">{r.teacher.nip || "-"}</div>
                    </td>
                    <td className="border border-black px-2 py-1.5 text-center align-top">
                      {r.statusPegawai}
                    </td>
                    <td className="border border-black px-2 py-1.5 text-center align-top">
                      {r.rutin}
                    </td>
                    <td className="border border-black px-3 py-1.5 align-top">{r.tambahan}</td>
                    <td className="border border-black px-2 py-1.5 align-top text-[7.5pt]">
                      {r.ket}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {/* Blok Tanda Tangan Kepala Sekolah */}
        <div className="mt-6 flex justify-end pr-8 break-inside-avoid">
          <div className="text-[9.5pt] leading-snug min-w-[230px]">
            <div>{skConfig.jabatanKepala}</div>
            <div className="h-14"></div>
            <div className="font-bold underline">{skConfig.namaKepala}</div>
            <div>{skConfig.pangkatKepala}</div>
            <div>{skConfig.nipKepala}</div>
          </div>
        </div>
      </div>

      <style jsx global>{`
        .vertical-col {
          writing-mode: vertical-rl;
          transform: rotate(180deg);
          white-space: nowrap;
          margin: 0 auto;
          max-height: 70px;
        }
        @media print {
          html,
          body {
            background: white !important;
            color: black !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .no-print {
            display: none !important;
          }
          .print-sheet {
            max-width: 100% !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
          }
          @page {
            size: ${lampiranMode === "LAMPIRAN_1" ? "A4 landscape" : "A4 portrait"};
            margin: 5mm 5mm 7mm 5mm;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>
    </div>
  );
}

export default function SkPembagianTugasPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
          <div className="text-sm font-semibold text-slate-700">Memuat Generator SK...</div>
        </div>
      }
    >
      <SkPembagianTugasContent />
    </Suspense>
  );
}
