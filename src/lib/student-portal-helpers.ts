import crypto from "node:crypto";

export function normalizeGuardianText(raw: string | null | undefined): string {
  return (raw ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

export function constantTimeTextEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function matchesStudentGuardianName(
  inputPassword: string,
  profile: {
    guardianName: string;
    fatherName?: string | null;
    motherName?: string | null;
  },
): boolean {
  const inputNorm = normalizeGuardianText(inputPassword);
  if (inputNorm.length < 2) return false;
  const candidates = [profile.guardianName, profile.fatherName, profile.motherName]
    .map(normalizeGuardianText)
    .filter((v) => v.length >= 2);
  let matched = false;
  for (const cand of candidates) {
    if (constantTimeTextEqual(inputNorm, cand)) {
      matched = true;
    }
  }
  return matched;
}

export function matchesExamToken(inputToken: string, expectedToken: string): boolean {
  const cleanInput = inputToken.trim().toUpperCase();
  const cleanExpected = expectedToken.trim().toUpperCase();
  if (!cleanInput || !cleanExpected) return false;
  return constantTimeTextEqual(cleanInput, cleanExpected);
}

export type GradableQuestion = {
  id: number;
  questionType: string;
  correctAnswer: string;
  weight: number;
  sortOrder: number;
};

export function gradeCbtPgQuestions(
  questions: GradableQuestion[],
  answers: Record<string, string>,
): {
  score: number;
  earnedWeight: number;
  totalWeight: number;
  pgCount: number;
  essayCount: number;
  answeredPgCount: number;
} {
  const pgQuestions = questions.filter((q) => q.questionType === "PG");
  const essayCount = questions.length - pgQuestions.length;
  const totalWeight = pgQuestions.reduce((sum, q) => sum + Math.max(0, q.weight), 0);

  let earnedWeight = 0;
  let answeredPgCount = 0;

  for (const q of pgQuestions) {
    const rawChosen = answers[String(q.id)] ?? answers[String(q.sortOrder)];
    const chosen = typeof rawChosen === "string" ? rawChosen.trim().toUpperCase() : "";
    if (chosen) {
      answeredPgCount += 1;
      if (chosen === q.correctAnswer.trim().toUpperCase()) {
        earnedWeight += Math.max(0, q.weight);
      }
    }
  }

  const score = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;
  return {
    score,
    earnedWeight,
    totalWeight,
    pgCount: pgQuestions.length,
    essayCount,
    answeredPgCount,
  };
}

export function sanitizeStudentExamResult<
  T extends { score: number; status: string },
>(
  attempt: T | null,
  showResultsToStudents: boolean,
  canBypassVisibility = false,
): (Omit<T, "score"> & { score: number | null; resultVisible: boolean }) | null {
  if (!attempt) return null;
  const resultVisible =
    canBypassVisibility ||
    (attempt.status === "SELESAI" && Boolean(showResultsToStudents));

  return {
    ...attempt,
    score: resultVisible ? attempt.score : null,
    resultVisible,
  };
}

export const EXAM_SAVE_GRACE_SECONDS = 5;
export const EXAM_SUBMIT_GRACE_SECONDS = 15;

export function formatJakartaStampWithSeconds(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  const hourRaw = pick("hour");
  const hour = hourRaw === "24" ? "00" : hourRaw.padStart(2, "0");
  return `${pick("year")}-${pick("month")}-${pick("day")} ${hour}:${pick("minute").padStart(2, "0")}:${pick("second").padStart(2, "0")}`;
}

export function parseJakartaStampToEpochMs(
  stamp: string | null | undefined,
): number | null {
  if (!stamp) return null;
  const trimmed = stamp.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return null;
  const [, y, m, d, hh, mm, ss = "00"] = match;
  const parsed = Date.parse(`${y}-${m}-${d}T${hh}:${mm}:${ss}+07:00`);
  return Number.isFinite(parsed) ? parsed : null;
}

export function computeRemainingExamSeconds(
  startedAtStamp: string | null | undefined,
  durationMinutes: number,
  nowEpochMs: number = Date.now(),
): number {
  const maxSeconds = Math.max(60, Math.round(durationMinutes * 60));
  const startMs = parseJakartaStampToEpochMs(startedAtStamp);
  if (startMs === null) return maxSeconds;
  const elapsedSeconds = Math.floor((nowEpochMs - startMs) / 1000);
  if (elapsedSeconds < 0) return maxSeconds;
  return Math.max(0, maxSeconds - elapsedSeconds);
}

export function isExamTimeExpired(
  startedAtStamp: string | null | undefined,
  durationMinutes: number,
  nowEpochMs: number = Date.now(),
  graceSeconds: number = 0,
): boolean {
  const startMs = parseJakartaStampToEpochMs(startedAtStamp);
  if (startMs === null) return false;
  const maxSeconds = Math.max(60, Math.round(durationMinutes * 60));
  const deadlineMs = startMs + (maxSeconds + Math.max(0, graceSeconds)) * 1000;
  return nowEpochMs > deadlineMs;
}
