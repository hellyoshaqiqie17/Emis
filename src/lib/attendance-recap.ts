export type RecapPeriodMode =
  | "BULANAN"
  | "SEMESTER"
  | "TAHUNAN"
  | "HARIAN"
  | "CUSTOM"
  | "ALL";

export type SemesterKind = "GANJIL" | "GENAP";
export type AnnualKind = "ACADEMIC" | "CALENDAR";

export type RecapDateRange = {
  startDate: string | null; // YYYY-MM-DD inclusive
  endDate: string | null; // YYYY-MM-DD inclusive
  label: string;
  fileSlug: string;
};

export type AttendanceSummaryCounts = {
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  alpa: number;
  total: number;
  qrCount: number;
  rfidCount: number;
  manualCount: number;
  attendanceRatePct: number;
};

export type MonthlyRecapRow = AttendanceSummaryCounts & {
  monthKey: string; // YYYY-MM
  monthLabel: string;
};

export type AttendanceLikeRow = {
  date: string;
  status: string;
  source?: string | null;
};

const MONTH_NAMES_ID = [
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

export function formatMonthLabelId(monthKey: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!m) return monthKey;
  const year = m[1];
  const idx = Number(m[2]) - 1;
  const name = MONTH_NAMES_ID[idx] ?? m[2];
  return `${name} ${year}`;
}

export function getLastDayOfMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

/**
 * Default Indonesian academic year string from an ISO date (YYYY-MM-DD).
 * July-Dec YYYY -> "YYYY/(YYYY+1)" (Semester GANJIL)
 * Jan-Jun YYYY  -> "(YYYY-1)/YYYY" (Semester GENAP)
 */
export function resolveAcademicYearFromDate(isoDate: string): {
  academicYear: string;
  semester: SemesterKind;
  calendarYear: number;
  monthKey: string;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  const year = match ? Number(match[1]) : new Date().getFullYear();
  const month = match ? Number(match[2]) : new Date().getMonth() + 1;
  const monthStr = String(month).padStart(2, "0");

  if (month >= 7) {
    return {
      academicYear: `${year}/${year + 1}`,
      semester: "GANJIL",
      calendarYear: year,
      monthKey: `${year}-${monthStr}`,
    };
  }
  return {
    academicYear: `${year - 1}/${year}`,
    semester: "GENAP",
    calendarYear: year,
    monthKey: `${year}-${monthStr}`,
  };
}

export function parseAcademicYearStart(academicYear: string): number {
  const m = /^(\d{4})\s*\/\s*(\d{4})$/.exec(academicYear.trim());
  if (m) return Number(m[1]);
  const fallback = Number.parseInt(academicYear, 10);
  return Number.isFinite(fallback) && fallback >= 2000 && fallback <= 2100
    ? fallback
    : new Date().getFullYear();
}

export function resolveRecapDateRange(params: {
  mode: RecapPeriodMode;
  dayIso: string;
  monthKey: string; // YYYY-MM
  academicYear: string; // e.g. 2026/2027
  semester: SemesterKind;
  annualKind: AnnualKind;
  calendarYear: number;
  customStart: string;
  customEnd: string;
}): RecapDateRange {
  if (params.mode === "ALL") {
    return {
      startDate: null,
      endDate: null,
      label: "Semua Periode",
      fileSlug: "semua_periode",
    };
  }

  if (params.mode === "HARIAN") {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(params.dayIso) ? params.dayIso : null;
    return {
      startDate: day,
      endDate: day,
      label: day ? `Harian (${day})` : "Harian",
      fileSlug: day ? `harian_${day}` : "harian",
    };
  }

  if (params.mode === "BULANAN") {
    const m = /^(\d{4})-(\d{2})$/.exec(params.monthKey);
    if (!m) {
      return {
        startDate: null,
        endDate: null,
        label: "Bulanan",
        fileSlug: "bulanan",
      };
    }
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const lastDay = String(getLastDayOfMonth(y, mo)).padStart(2, "0");
    return {
      startDate: `${m[1]}-${m[2]}-01`,
      endDate: `${m[1]}-${m[2]}-${lastDay}`,
      label: `Bulanan (${formatMonthLabelId(params.monthKey)})`,
      fileSlug: `bulanan_${params.monthKey}`,
    };
  }

  if (params.mode === "SEMESTER") {
    const startYear = parseAcademicYearStart(params.academicYear);
    if (params.semester === "GANJIL") {
      return {
        startDate: `${startYear}-07-01`,
        endDate: `${startYear}-12-31`,
        label: `Semester Ganjil TA ${startYear}/${startYear + 1} (Jul - Des ${startYear})`,
        fileSlug: `semester_ganjil_${startYear}_${startYear + 1}`,
      };
    }
    const endYear = startYear + 1;
    return {
      startDate: `${endYear}-01-01`,
      endDate: `${endYear}-06-30`,
      label: `Semester Genap TA ${startYear}/${endYear} (Jan - Jun ${endYear})`,
      fileSlug: `semester_genap_${startYear}_${endYear}`,
    };
  }

  if (params.mode === "TAHUNAN") {
    if (params.annualKind === "CALENDAR") {
      const y =
        Number.isInteger(params.calendarYear) && params.calendarYear >= 2000
          ? params.calendarYear
          : new Date().getFullYear();
      return {
        startDate: `${y}-01-01`,
        endDate: `${y}-12-31`,
        label: `Tahunan Kalender ${y} (Jan - Des ${y})`,
        fileSlug: `tahunan_kalender_${y}`,
      };
    }
    const startYear = parseAcademicYearStart(params.academicYear);
    const endYear = startYear + 1;
    return {
      startDate: `${startYear}-07-01`,
      endDate: `${endYear}-06-30`,
      label: `Tahunan TA ${startYear}/${endYear} (Jul ${startYear} - Jun ${endYear})`,
      fileSlug: `tahunan_ta_${startYear}_${endYear}`,
    };
  }

  // CUSTOM
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(params.customStart)
    ? params.customStart
    : null;
  const endDate = /^\d{4}-\d{2}-\d{2}$/.test(params.customEnd)
    ? params.customEnd
    : null;
  return {
    startDate,
    endDate,
    label:
      startDate || endDate
        ? `Rentang ${startDate ?? "..."} s.d. ${endDate ?? "..."}`
        : "Rentang Bebas",
    fileSlug: `rentang_${startDate ?? "awal"}_${endDate ?? "akhir"}`,
  };
}

export function isDateInRange(
  isoDate: string,
  range: Pick<RecapDateRange, "startDate" | "endDate">,
): boolean {
  if (range.startDate && isoDate < range.startDate) return false;
  if (range.endDate && isoDate > range.endDate) return false;
  return true;
}

export function summarizeAttendanceRows(
  rows: readonly AttendanceLikeRow[],
): AttendanceSummaryCounts {
  let hadir = 0;
  let terlambat = 0;
  let izin = 0;
  let sakit = 0;
  let alpa = 0;
  let qrCount = 0;
  let rfidCount = 0;
  let manualCount = 0;

  for (const r of rows) {
    if (r.status === "HADIR") hadir += 1;
    else if (r.status === "TERLAMBAT") terlambat += 1;
    else if (r.status === "IZIN") izin += 1;
    else if (r.status === "SAKIT") sakit += 1;
    else if (r.status === "ALPA") alpa += 1;

    if (r.source === "QR_DYNAMIC") qrCount += 1;
    else if (r.source === "KIOSK_RFID") rfidCount += 1;
    else if (r.source) manualCount += 1;
  }

  const total = rows.length;
  const present = hadir + terlambat;
  const attendanceRatePct =
    total > 0 ? Math.round((present / total) * 1000) / 10 : 0;

  return {
    hadir,
    terlambat,
    izin,
    sakit,
    alpa,
    total,
    qrCount,
    rfidCount,
    manualCount,
    attendanceRatePct,
  };
}

export function groupAttendanceByMonth(
  rows: readonly AttendanceLikeRow[],
): MonthlyRecapRow[] {
  const buckets = new Map<string, AttendanceLikeRow[]>();
  for (const r of rows) {
    const key = r.date.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(key)) continue;
    const list = buckets.get(key);
    if (list) list.push(r);
    else buckets.set(key, [r]);
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([monthKey, list]) => ({
      monthKey,
      monthLabel: formatMonthLabelId(monthKey),
      ...summarizeAttendanceRows(list),
    }));
}

export function formatAttendanceSourceLabel(source: string | null | undefined): string {
  if (source === "QR_DYNAMIC") return "QR Dinamis";
  if (source === "KIOSK_RFID") return "Kiosk RFID";
  if (source === "MOBILE_GPS") return "Mobile GPS";
  if (source === "MANUAL") return "Manual";
  return source || "-";
}
