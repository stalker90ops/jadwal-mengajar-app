export interface MinimalAdditionalDuty {
  name: string;
  teacher?: { name: string } | null;
}

const MAJOR_MAP: Array<{ keywords: string[]; label: string }> = [
  { keywords: ["DKV"], label: "Desain Komunikasi Visual" },
  { keywords: ["DPIB"], label: "Desain Pemodelan dan Informasi Bangunan" },
  { keywords: ["TKR", "TSM", "TO"], label: "Teknik Otomotif" },
  { keywords: ["TAV", "TE"], label: "Teknik Elektronika" },
  { keywords: ["TKL"], label: "Teknik Ketenagalistrikan" },
  { keywords: ["TKP"], label: "Teknik Konstruksi dan Perumahan" },
  { keywords: ["TPFL"], label: "Teknik Pengelasan dan Fabrikasi Logam" },
  { keywords: ["TPM"], label: "Teknik Mesin" },
];

export function getProgramKeahlian(classCodeOrName: string): string {
  const upper = (classCodeOrName || "").toUpperCase();
  const tokens = upper.split(/[^A-Z0-9]+/).filter(Boolean);

  for (const entry of MAJOR_MAP) {
    if (entry.keywords.some((kw) => tokens.includes(kw))) {
      return entry.label;
    }
  }
  return "-";
}

function normalizeClassKey(value: string): string {
  return (value || "")
    .toUpperCase()
    .replace(/\bTITL\b/g, "TKL")
    .replace(/\bTPL\b/g, "TPFL")
    .replace(/\bTM\b/g, "TPM")
    .replace(/[^A-Z0-9]/g, "");
}

export function findWaliKelasForClass(
  className: string,
  classCode: string,
  duties: MinimalAdditionalDuty[]
): string {
  const targetName = normalizeClassKey(className);
  const targetCode = normalizeClassKey(classCode);

  for (const duty of duties) {
    const dutyName = duty.name || "";
    if (!dutyName.toLowerCase().includes("wali kelas")) continue;
    const stripped = dutyName.replace(/wali\s*kelas/gi, "");
    const dutyKey = normalizeClassKey(stripped);
    if (!dutyKey) continue;
    if (dutyKey === targetName || dutyKey === targetCode) {
      return duty.teacher?.name || "-";
    }
  }
  return "-";
}

export function isCeremonySlot(slot: { label?: string; isBreak?: boolean; periodNumber?: number }): boolean {
  const label = (slot.label || "").toLowerCase();
  return label.includes("upacara");
}
