"use client";

import React, { useEffect, useState, useMemo, useRef, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Printer,
  Download,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Settings,
} from "lucide-react";
import {
  findWaliKelasForClass,
  getProgramKeahlian,
  isCeremonySlot,
} from "@/lib/class-print-helper";

interface TimeSlot {
  id: string;
  activeDayId: string;
  periodNumber: number;
  label: string;
  startTime: string;
  endTime: string;
  isBreak: boolean;
}

interface ActiveDay {
  id: string;
  dayNumber: number;
  dayName: string;
  isActive: boolean;
  timeSlots: TimeSlot[];
}

interface ClassGroup {
  id: string;
  code: string;
  name: string;
  grade: string;
}

interface AdditionalDuty {
  id: string;
  name: string;
  teacherId: string | null;
  teacher?: { id: string; name: string } | null;
}

interface ScheduleItem {
  id: string;
  activeDayId: string;
  timeSlotId: string;
  teacherId: string;
  subjectId: string;
  classGroupId: string;
  roomId: string;
  teacher?: { id: string; name: string; code: string };
  subject?: { id: string; name: string; code: string };
  room?: { id: string; name: string; code: string };
}

interface PrintConfig {
  logoDataUrl: string | null;
  govLine: string;
  deptLine: string;
  schoolName: string;
  addressLine: string;
  contactLine: string;
  docTitle: string;
  semesterTp: string;
  effectiveDate: string;
}

const DEFAULT_PRINT_CONFIG: PrintConfig = {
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

interface ClassPrintRow {
  type: "CEREMONY" | "BREAK" | "TEACHING";
  time: string;
  periodNum: string | number;
  subjectName: string;
  teacherName: string;
  roomName: string;
}

function ClassPrintContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const requestedClassId = searchParams.get("id");

  const [loading, setLoading] = useState(true);
  const [activeDays, setActiveDays] = useState<ActiveDay[]>([]);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [additionalDuties, setAdditionalDuties] = useState<AdditionalDuty[]>([]);
  const [printConfig, setPrintConfig] = useState<PrintConfig>(DEFAULT_PRINT_CONFIG);
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [autoZoom, setAutoZoom] = useState<number>(1);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const res = await fetch("/api/master");
        if (res.ok) {
          const data = await res.json();
          const cList: ClassGroup[] = data.classes || [];
          setActiveDays(data.activeDays || []);
          setClasses(cList);
          setSchedules(data.schedules || []);
          setAdditionalDuties(data.additionalDuties || []);
          if (data.printConfig) {
            setPrintConfig({
              ...DEFAULT_PRINT_CONFIG,
              ...data.printConfig,
            });
          }

          if (requestedClassId && cList.some((c) => c.id === requestedClassId)) {
            setSelectedClassId(requestedClassId);
          } else if (cList.length > 0) {
            setSelectedClassId(cList[0].id);
          }
        }
      } catch (err) {
        console.error("Gagal memuat data master jadwal:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [requestedClassId]);

  const currentClass = useMemo(() => {
    return classes.find((c) => c.id === selectedClassId) || null;
  }, [classes, selectedClassId]);

  const classIndex = useMemo(() => {
    return classes.findIndex((c) => c.id === selectedClassId);
  }, [classes, selectedClassId]);

  const handlePrevClass = () => {
    if (classIndex > 0) {
      const prev = classes[classIndex - 1];
      setSelectedClassId(prev.id);
      router.push(`/print/class?id=${prev.id}`);
    }
  };

  const handleNextClass = () => {
    if (classIndex < classes.length - 1) {
      const next = classes[classIndex + 1];
      setSelectedClassId(next.id);
      router.push(`/print/class?id=${next.id}`);
    }
  };

  const classSchedules = useMemo(() => {
    if (!selectedClassId) return [];
    return schedules.filter((s) => s.classGroupId === selectedClassId);
  }, [schedules, selectedClassId]);

  const programKeahlian = useMemo(() => {
    if (!currentClass) return "-";
    return getProgramKeahlian(currentClass.code || currentClass.name);
  }, [currentClass]);

  const waliKelas = useMemo(() => {
    if (!currentClass) return "-";
    return findWaliKelasForClass(currentClass.name, currentClass.code, additionalDuties);
  }, [currentClass, additionalDuties]);

  const handleDownloadPdf = async () => {
    if (!selectedClassId) return;
    try {
      setDownloadingPdf(true);
      const res = await fetch(`/api/roster/print-class-pdf?id=${selectedClassId}`);
      if (!res.ok) {
        window.print();
        return;
      }
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/pdf")) {
        window.print();
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const cleanName = (currentClass?.name || "Kelas").replace(/[^a-zA-Z0-9_-]/g, "_");
      a.download = `Jadwal_Kelas_${cleanName}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      window.print();
    } finally {
      setDownloadingPdf(false);
    }
  };

  // Bangun seluruh slot jam dari jam ke-1 hingga jam ke-12 per hari aktif
  const dayScheduleData = useMemo(() => {
    const activeOnly = activeDays
      .filter((d) => d.isActive)
      .sort((a, b) => a.dayNumber - b.dayNumber);

    return activeOnly
      .map((day) => {
        const sortedSlots = [...(day.timeSlots || [])].sort(
          (a, b) => a.periodNumber - b.periodNumber
        );
        const rows: ClassPrintRow[] = [];

        const hasCeremonySlot = sortedSlots.some((s) => isCeremonySlot(s));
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

          const slotSchedules = classSchedules.filter(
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

        return {
          day,
          rows,
        };
      })
      .filter((d) => d.rows.length > 0);
  }, [activeDays, classSchedules]);

  // Auto-fit: pastikan seluruh konten muat tepat 1 halaman A4
  useEffect(() => {
    if (loading || !sheetRef.current) return;
    setAutoZoom(1);
    const timer = setTimeout(() => {
      if (!sheetRef.current) return;
      const naturalHeight = sheetRef.current.scrollHeight;
      const maxA4HeightPx = 1045;
      if (naturalHeight > maxA4HeightPx) {
        const computedScale = Math.max(0.55, Number((maxA4HeightPx / naturalHeight).toFixed(3)));
        setAutoZoom(computedScale);
      } else {
        setAutoZoom(1);
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [loading, selectedClassId, dayScheduleData, printConfig]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white p-6 rounded-2xl shadow-md text-center space-y-3">
          <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-sm font-semibold text-slate-700">Mempersiapkan Lembar Cetak Jadwal Kelas...</p>
        </div>
      </div>
    );
  }

  if (!currentClass) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-md text-center space-y-4 max-w-md">
          <p className="text-base font-bold text-slate-800">Kelas Tidak Ditemukan</p>
          <p className="text-xs text-slate-500">
            Data kelas yang Anda pilih tidak tersedia dalam database jadwal.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Halaman Utama
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 py-4 px-3 sm:px-6">
      {/* ==================== TOP ACTION BAR (NO PRINT) ==================== */}
      <div className="max-w-[210mm] mx-auto mb-4 bg-slate-900 text-white p-3.5 rounded-2xl shadow-xl flex flex-wrap items-center justify-between gap-3 no-print border border-slate-800">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl transition-colors"
            title="Kembali ke Halaman Utama"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-bold text-sm leading-tight">
              Format Cetak Resmi Jadwal Pelajaran Kelas
            </h1>
            <p className="text-[11px] text-slate-400">
              Otomatis Fit 1 Lembar Kertas A4{" "}
              {autoZoom < 1 ? `(Skala Otomatis ${Math.round(autoZoom * 100)}%)` : "(100% Fit)"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-slate-800 rounded-xl p-1 border border-slate-700">
            <button
              onClick={handlePrevClass}
              disabled={classIndex <= 0}
              className="p-1.5 hover:bg-slate-700 text-slate-300 hover:text-white disabled:opacity-30 rounded-lg"
              title="Kelas Sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <select
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                router.push(`/print/class?id=${e.target.value}`);
              }}
              className="bg-transparent text-white font-semibold text-xs px-2 py-1 outline-none cursor-pointer max-w-[190px] truncate"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id} className="bg-slate-900 text-white">
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
            <button
              onClick={handleNextClass}
              disabled={classIndex >= classes.length - 1}
              className="p-1.5 hover:bg-slate-700 text-slate-300 hover:text-white disabled:opacity-30 rounded-lg"
              title="Kelas Berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <Link
            href="/roster?tab=print_config"
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl text-xs font-semibold transition-colors"
            title="Atur Kop Surat, Logo, Semester & Tanggal Berlaku"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Atur Kop</span>
          </Link>

          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-600/30"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak / PDF (1 Hal)</span>
          </button>

          <button
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-600/30"
          >
            <Download className="w-4 h-4" />
            <span>{downloadingPdf ? "Menyiapkan..." : "Download PDF"}</span>
          </button>
        </div>
      </div>

      {/* ==================== LEMBAR DOKUMEN CETAK RESMI (1 HALAMAN A4) ==================== */}
      <div
        ref={sheetRef}
        style={{
          zoom: autoZoom,
          fontFamily: '"Times New Roman", Times, serif',
          lineHeight: 1.05,
        }}
        className="print-sheet max-w-[210mm] mx-auto bg-white p-5 sm:p-6 rounded-none sm:rounded-xl shadow-xl sm:border border-slate-200 text-black"
      >
        {/* 1. KOP SURAT RESMI SEKOLAH */}
        <div className="flex items-center gap-3 pb-1 mb-0">
          <div className="w-16 shrink-0 text-center">
            <img
              src={printConfig.logoDataUrl || "/logo-sulsel.png"}
              alt="Logo Instansi"
              className="w-15 h-auto max-h-20 mx-auto object-contain"
              onError={(e) => {
                (e.target as HTMLElement).style.display = "none";
              }}
            />
          </div>
          <div className="flex-1 text-center leading-none space-y-0.5">
            <div className="text-[12pt] font-bold tracking-wide uppercase">
              {printConfig.govLine}
            </div>
            <div className="text-[12pt] font-bold tracking-wide uppercase">
              {printConfig.deptLine}
            </div>
            <div className="text-[14pt] font-black tracking-wider uppercase">
              {printConfig.schoolName}
            </div>
            {printConfig.addressLine && (
              <div className="text-[8.5pt] text-black m-0">{printConfig.addressLine}</div>
            )}
            {printConfig.contactLine && (
              <div className="text-[8.5pt] text-black m-0">{printConfig.contactLine}</div>
            )}
          </div>
        </div>

        {/* Garis Ganda Kop Surat */}
        <div className="border-b-[2.5px] border-black mb-[1px]"></div>
        <div className="border-b-[1px] border-black mb-1.5"></div>

        {/* 2. JUDUL DOKUMEN */}
        <div className="text-center font-bold text-[11pt] uppercase tracking-wide mb-1.5 text-black leading-none">
          JADWAL PELAKSANAAN TATAP MUKA
        </div>

        {/* 3. IDENTITAS KELAS & WALI KELAS (SPASI 1, TANPA AFTER/BEFORE) */}
        <div className="text-[9pt] text-black mb-1.5 leading-[1.1]">
          <div className="flex m-0 p-0">
            <span className="w-36 shrink-0 font-bold">PROGRAM KEAHLIAN</span>
            <span className="w-3 font-bold">:</span>
            <span>{programKeahlian}</span>
          </div>
          <div className="flex m-0 p-0">
            <span className="w-36 shrink-0 font-bold">KELAS</span>
            <span className="w-3 font-bold">:</span>
            <span>{currentClass.name}</span>
          </div>
          <div className="flex m-0 p-0 items-baseline justify-between">
            <div className="flex m-0 p-0">
              <span className="w-36 shrink-0 font-bold">SEMESTER</span>
              <span className="w-3 font-bold">:</span>
              <span>{printConfig.semesterTp}</span>
            </div>
            <div className="w-[44%] text-left">
              <span className="font-bold">Wali Kelas : </span>
              <span>{waliKelas}</span>
            </div>
          </div>
        </div>

        {/* 4. TABEL JADWAL KELAS (TIMES NEW ROMAN, HEADER HIJAU OLIVE, HARI PINK VERTIKAL) */}
        <div className="border-[1.5px] border-black overflow-hidden">
          <table
            className="w-full border-collapse text-[8pt] text-black"
            style={{ lineHeight: 1.05 }}
          >
            <thead>
              <tr className="border-b-[1.5px] border-black text-center font-bold text-[8.5pt]">
                <th
                  className="w-7 border-r border-black py-[3px] px-1"
                  style={{ backgroundColor: "#FCE4D6" }}
                ></th>
                <th
                  colSpan={2}
                  className="w-24 border-r border-black py-[3px] px-1"
                  style={{ backgroundColor: "#70AD47" }}
                >
                  JAM
                </th>
                <th
                  className="border-r border-black py-[3px] px-2"
                  style={{ backgroundColor: "#70AD47" }}
                >
                  MAPEL
                </th>
                <th
                  className="w-[32%] border-r border-black py-[3px] px-2"
                  style={{ backgroundColor: "#70AD47" }}
                >
                  NAMA GURU
                </th>
                <th
                  className="w-[14%] py-[3px] px-1"
                  style={{ backgroundColor: "#70AD47" }}
                >
                  RUANG
                </th>
              </tr>
            </thead>
            <tbody>
              {dayScheduleData.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-600 font-semibold">
                    Belum ada slot jam pelajaran yang dikonfigurasi.
                  </td>
                </tr>
              ) : (
                dayScheduleData.map(({ day, rows }) => {
                  const dayLetters = day.dayName.toUpperCase().split("");
                  return rows.map((row, rowIdx) => {
                    const isFirstRowOfDay = rowIdx === 0;
                    const isLastRowOfDay = rowIdx === rows.length - 1;

                    return (
                      <tr
                        key={`${day.id}-${rowIdx}`}
                        className={isLastRowOfDay ? "border-b-[1.5px] border-black" : ""}
                      >
                        {isFirstRowOfDay && (
                          <td
                            rowSpan={rows.length}
                            className="border-r border-b border-black text-center font-bold text-[7.5pt] align-middle select-none py-0.5 px-0.5"
                            style={{ backgroundColor: "#FCE4D6" }}
                          >
                            <div className="flex flex-col items-center justify-center leading-[1.05]">
                              {dayLetters.map((char, idx) => (
                                <span key={idx}>{char}</span>
                              ))}
                            </div>
                          </td>
                        )}

                        {row.type === "CEREMONY" ? (
                          <>
                            <td
                              className="border border-black py-[1.5px] px-1 text-center font-bold whitespace-nowrap"
                              style={{ backgroundColor: "#FFFF00" }}
                            >
                              {row.time}
                            </td>
                            <td
                              className="border border-black py-[1.5px] px-1 text-center w-6"
                              style={{ backgroundColor: "#FFFF00" }}
                            ></td>
                            <td
                              className="border border-black py-[1.5px] px-1.5 text-center font-bold tracking-wide"
                              style={{ backgroundColor: "#FFFF00" }}
                            >
                              {row.subjectName}
                            </td>
                            <td
                              className="border border-black py-[1.5px] px-1 text-center"
                              style={{ backgroundColor: "#FFFF00" }}
                            ></td>
                            <td
                              className="border border-black py-[1.5px] px-1 text-center font-bold"
                              style={{ backgroundColor: "#FFFF00" }}
                            >
                              {row.roomName}
                            </td>
                          </>
                        ) : row.type === "BREAK" ? (
                          <>
                            <td
                              className="border border-black py-[1.5px] px-1 text-center font-bold whitespace-nowrap text-white"
                              style={{ backgroundColor: "#00B050" }}
                            >
                              {row.time}
                            </td>
                            <td
                              className="border border-black py-[1.5px] px-1 text-center w-6 text-white"
                              style={{ backgroundColor: "#00B050" }}
                            ></td>
                            <td
                              colSpan={3}
                              className="border border-black py-[1.5px] px-2 text-center font-bold text-white"
                              style={{ backgroundColor: "#00B050" }}
                            >
                              {row.subjectName}
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="border border-black py-[1.5px] px-1 text-center whitespace-nowrap">
                              {row.time}
                            </td>
                            <td className="border border-black py-[1.5px] px-1 text-center font-bold w-6">
                              {row.periodNum}
                            </td>
                            <td className="border border-black py-[1.5px] px-1.5 text-center">
                              {row.subjectName}
                            </td>
                            <td className="border border-black py-[1.5px] px-1.5 text-center">
                              {row.teacherName}
                            </td>
                            <td className="border border-black py-[1.5px] px-1 text-center">
                              {row.roomName}
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  });
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ==================== PRINT MEDIA STYLES (STRICT 1 PAGE A4) ==================== */}
      <style jsx global>{`
        @media print {
          html,
          body {
            background: white !important;
            color: black !important;
            padding: 0 !important;
            margin: 0 !important;
            height: 100% !important;
            overflow: hidden !important;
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
            page-break-after: avoid !important;
            page-break-inside: avoid !important;
          }
          @page {
            size: A4 portrait;
            margin: 5mm 7mm 5mm 7mm;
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

export default function ClassPrintPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
          <div className="text-sm font-semibold text-slate-700">Memuat halaman cetak kelas...</div>
        </div>
      }
    >
      <ClassPrintContent />
    </Suspense>
  );
}
