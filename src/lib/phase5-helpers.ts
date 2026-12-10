// Pure client-safe constants and calculation helpers for Phase 5 modules.

export const EBOOK_SOURCES = ["SEKOLAH", "ONLINE"] as const;
export type EbookSource = (typeof EBOOK_SOURCES)[number];

export const LOAN_STATUSES = ["DIPINJAM", "KEMBALI", "HILANG"] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const FINE_BILLING_TYPES = ["TUNAI", "TAGIHAN_SISWA", "TABUNGAN"] as const;
export type FineBillingType = (typeof FINE_BILLING_TYPES)[number];

export const FINE_BILLING_LABEL: Record<FineBillingType, string> = {
  TUNAI: "Bayar Tunai di Perpustakaan",
  TAGIHAN_SISWA: "Catat ke Tagihan Siswa",
  TABUNGAN: "Potong Saldo Tabungan",
};

export const ASSET_CONDITIONS = [
  "BAIK",
  "RUSAK_RINGAN",
  "RUSAK_BERAT",
  "SERVIS",
] as const;
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];

export const ASSET_CONDITION_LABEL: Record<AssetCondition, string> = {
  BAIK: "Baik / Layak Pakai",
  RUSAK_RINGAN: "Rusak Ringan",
  RUSAK_BERAT: "Rusak Berat",
  SERVIS: "Dalam Perbaikan",
};

export const FUNDING_SOURCES = [
  "YAYASAN",
  "BOS",
  "HIBAH",
  "KOMITE",
  "LAINNYA",
] as const;

export const BK_CATEGORIES = ["RINGAN", "SEDANG", "BERAT"] as const;
export type BkCategory = (typeof BK_CATEGORIES)[number];

export const BK_CASE_STATUSES = ["TERCATAT", "PEMBINAAN", "SELESAI"] as const;
export type BkCaseStatus = (typeof BK_CASE_STATUSES)[number];

export const LETTER_STATUSES_IN = ["DITERIMA", "DISPOSISI", "ARSIP"] as const;
export const LETTER_STATUSES_OUT = ["DRAFT", "TERBIT", "ARSIP"] as const;
export const PAPER_FORMATS = ["A4", "F4"] as const;

export const LETTER_HEADER_LAYOUTS = [
  {
    value: "LOGO_KIRI",
    label: "Logo Kiri + Teks Tengah",
    description: "Format standar dinas dengan lambang di sisi kiri kop.",
  },
  {
    value: "LOGO_KANAN",
    label: "Logo Kanan + Teks Tengah",
    description: "Lambang institusi diletakkan di sisi kanan kop surat.",
  },
  {
    value: "KIRI_KANAN",
    label: "Logo Yayasan Kiri & Unit Kanan",
    description: "Menampilkan dua lambang (Yayasan dan Unit Sekolah) simetris.",
  },
  {
    value: "TENGAH_ATAS",
    label: "Logo Terpusat di Atas",
    description: "Lambang diletakkan simetris tepat di atas nama institusi.",
  },
] as const;
export type LetterHeaderLayout = (typeof LETTER_HEADER_LAYOUTS)[number]["value"];

export const NUMBERING_TOKENS = [
  { token: "{SEQ}", label: "No. Urut (001)" },
  { token: "{CAT}", label: "Kode Kategori (UND)" },
  { token: "{UNIT}", label: "Kode Unit (SMA)" },
  { token: "{ROMAN_MONTH}", label: "Bulan Romawi (XII)" },
  { token: "{YEAR}", label: "Tahun (2026)" },
] as const;

export const PAYROLL_ROLE_DEFAULTS = [
  { roleKey: "KEPALA_SEKOLAH", roleLabel: "Kepala Sekolah" },
  { roleKey: "GURU", roleLabel: "Guru / Pengajar" },
  { roleKey: "WALI_KELAS", roleLabel: "Wali Kelas" },
  { roleKey: "TATA_USAHA", roleLabel: "Tata Usaha" },
  { roleKey: "BENDAHARA_LEMBAGA", roleLabel: "Bendahara Lembaga" },
  { roleKey: "USTADZ", roleLabel: "Ustadz / Pengajar" },
  { roleKey: "BK", roleLabel: "Bimbingan Konseling" },
  { roleKey: "PUSTAKAWAN", roleLabel: "Pustakawan" },
  { roleKey: "SARPRAS", roleLabel: "Sarpras" },
  { roleKey: "SATPAM", roleLabel: "Satpam / Security" },
] as const;

export const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

const ROMAN_MONTHS = [
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
] as const;

export function toRomanMonth(month: number): string {
  const idx = Math.max(0, Math.min(11, Math.floor(month) - 1));
  return ROMAN_MONTHS[idx] ?? "I";
}

export function formatLetterNumber(
  pattern: string,
  params: {
    seq: number;
    catCode: string;
    unitCode: string;
    dateIso: string;
  },
): string {
  const parts = params.dateIso.split("-");
  const year = parts[0] && parts[0].length === 4 ? parts[0] : String(new Date().getFullYear());
  const monthNum = Number(parts[1]) || new Date().getMonth() + 1;
  const monthStr = String(monthNum).padStart(2, "0");
  const seqStr = String(Math.max(1, params.seq)).padStart(3, "0");

  return (pattern || "{SEQ}/{CAT}/{UNIT}/{ROMAN_MONTH}/{YEAR}")
    .replaceAll("{SEQ}", seqStr)
    .replaceAll("{CAT}", (params.catCode || "UMUM").toUpperCase())
    .replaceAll("{UNIT}", (params.unitCode || "SEKOLAH").toUpperCase())
    .replaceAll("{ROMAN_MONTH}", toRomanMonth(monthNum))
    .replaceAll("{MONTH}", monthStr)
    .replaceAll("{YEAR}", year);
}

function parseIsoUtcMs(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return 0;
  return Date.UTC(y, m - 1, d);
}

export function computeLateFine(
  dueDate: string,
  returnDate: string,
  finePerDay: number,
): { lateDays: number; fineAmount: number } {
  const dueMs = parseIsoUtcMs(dueDate);
  const retMs = parseIsoUtcMs(returnDate);
  if (!dueMs || !retMs || retMs <= dueMs) {
    return { lateDays: 0, fineAmount: 0 };
  }
  const lateDays = Math.max(0, Math.floor((retMs - dueMs) / 86400000));
  return {
    lateDays,
    fineAmount: lateDays * Math.max(0, finePerDay),
  };
}

export function addDaysIso(isoDate: string, days: number): string {
  const ms = parseIsoUtcMs(isoDate) || Date.now();
  const next = new Date(ms + days * 86400000);
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, "0");
  const d = String(next.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function renderTemplatePreview(
  body: string,
  vars: Record<string, string>,
): string[] {
  let text = body;
  for (const [k, v] of Object.entries(vars)) {
    text = text.replaceAll(`{{${k}}}`, v);
  }
  return text.split(/\r?\n/);
}
