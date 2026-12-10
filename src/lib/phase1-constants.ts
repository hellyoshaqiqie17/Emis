export const DAYS_OF_WEEK = [
  { id: 1, short: "Sen", name: "Senin" },
  { id: 2, short: "Sel", name: "Selasa" },
  { id: 3, short: "Rab", name: "Rabu" },
  { id: 4, short: "Kam", name: "Kamis" },
  { id: 5, short: "Jum", name: "Jumat" },
  { id: 6, short: "Sab", name: "Sabtu" },
  { id: 7, short: "Min", name: "Minggu" },
] as const;

export const DAY_NAME: Record<number, string> = Object.fromEntries(
  DAYS_OF_WEEK.map((d) => [d.id, d.name]),
);

export const GRADE_LEVELS = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "Lainnya",
] as const;

export const OPERATIONAL_SCOPES = [
  { value: "GLOBAL", label: "GLOBAL (UMUM)" },
  { value: "1", label: "Tingkat 1 (SD)" },
  { value: "2", label: "Tingkat 2 (SD)" },
  { value: "3", label: "Tingkat 3 (SD)" },
  { value: "4", label: "Tingkat 4 (SD)" },
  { value: "5", label: "Tingkat 5 (SD)" },
  { value: "6", label: "Tingkat 6 (SD)" },
  { value: "7", label: "Tingkat 7 (SMP)" },
  { value: "8", label: "Tingkat 8 (SMP)" },
  { value: "9", label: "Tingkat 9 (SMP)" },
  { value: "10", label: "Tingkat 10 (SMA)" },
  { value: "11", label: "Tingkat 11 (SMA)" },
  { value: "12", label: "Tingkat 12 (SMA)" },
] as const;

export const SUBJECT_GROUPS = [
  "Umum",
  "Peminatan",
  "Muatan Lokal",
  "Ekstrakurikuler",
] as const;

export const ALUMNI_STATUS_LABEL = {
  KULIAH: "Kuliah (Lanjut Studi)",
  BEKERJA: "Bekerja",
  WIRAUSAHA: "Wirausaha / Bisnis",
  MENCARI_KERJA: "Mencari Kerja",
  LAINNYA: "Lainnya / Di Rumah",
} as const;

export function todayIsoDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function jakartaTimeParts(now: Date = new Date()): {
  hour: number;
  minute: number;
  hhmm: string;
  totalMin: number;
  dayOfWeekId: number;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const hRaw = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const hour = hRaw === 24 ? 0 : hRaw;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  const wd = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const wdMap: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  return {
    hour,
    minute,
    hhmm: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    totalMin: hour * 60 + minute,
    dayOfWeekId: wdMap[wd] ?? 1,
  };
}

export function currentDayOfWeekId(now: Date = new Date()): number {
  return jakartaTimeParts(now).dayOfWeekId;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(totalMin: number): string {
  const clamped = ((totalMin % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
