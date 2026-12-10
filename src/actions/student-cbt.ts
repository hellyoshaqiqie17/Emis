"use server";

import { and, count, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import { positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";
import {
  EXAM_SAVE_GRACE_SECONDS,
  EXAM_SUBMIT_GRACE_SECONDS,
  formatJakartaStampWithSeconds,
  gradeCbtPgQuestions,
  isExamTimeExpired,
  matchesExamToken,
} from "@/lib/student-portal-helpers";

class TxAbortError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TxAbortError";
  }
}

function formatNowStamp(): string {
  return formatJakartaStampWithSeconds();
}

async function requireActiveStudent() {
  const user = await requireUser();
  if (user.role !== "SISWA" || !canAccess(user, "/area-siswa/ujian")) {
    return {
      user: null,
      profile: null,
      error: "Fitur ruang ujian hanya tersedia untuk akun siswa aktif.",
    };
  }
  const [profile] = await db
    .select()
    .from(schema.studentProfiles)
    .where(eq(schema.studentProfiles.userId, user.id))
    .limit(1);
  if (!profile || profile.status !== "AKTIF") {
    return {
      user: null,
      profile: null,
      error: "Profil siswa tidak aktif atau belum ditautkan.",
    };
  }
  return { user, profile, error: null };
}

const startExamSchema = z.object({
  examId: positiveIntId,
  token: z.string().trim().min(2, "Token ujian wajib diisi.").max(24),
});

export async function startStudentExamAction(input: unknown): Promise<{
  ok: boolean;
  message: string;
  attemptId?: number;
}> {
  const { user, profile, error } = await requireActiveStudent();
  if (!user || !profile) return { ok: false, message: error! };

  const parsed = startExamSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data mulai ujian tidak valid.",
    };
  }

  try {
    const [exam] = await db
      .select()
      .from(schema.cbtExams)
      .where(eq(schema.cbtExams.id, parsed.data.examId))
      .limit(1);
    if (!exam) return { ok: false, message: "Sesi ujian tidak ditemukan." };
    if (exam.schoolId !== profile.schoolId) {
      return { ok: false, message: "Ujian ini bukan untuk unit sekolah Anda." };
    }
    if (exam.classroomId !== null && exam.classroomId !== profile.classroomId) {
      return { ok: false, message: "Ujian ini tidak ditujukan untuk kelas Anda." };
    }
    if (exam.status !== "BERLANGSUNG") {
      return {
        ok: false,
        message: `Ujian belum dibuka atau sudah ditutup (status: ${exam.status}).`,
      };
    }

    const [existing] = await db
      .select()
      .from(schema.cbtAttempts)
      .where(
        and(
          eq(schema.cbtAttempts.examId, exam.id),
          eq(schema.cbtAttempts.studentUserId, user.id),
        ),
      )
      .limit(1);

    if (existing) {
      if (existing.status === "SELESAI") {
        return {
          ok: false,
          message: "Anda sudah menyelesaikan ujian ini dan tidak dapat mengulang.",
        };
      }
      return {
        ok: true,
        attemptId: existing.id,
        message: "Melanjutkan sesi ujian yang sedang berlangsung.",
      };
    }

    if (!matchesExamToken(parsed.data.token, exam.token)) {
      return {
        ok: false,
        message: "Token ujian tidak cocok. Periksa kembali token dari pengawas/guru.",
      };
    }

    const [qCount] = await db
      .select({ total: count() })
      .from(schema.cbtQuestions)
      .where(eq(schema.cbtQuestions.bankId, exam.bankId));
    if (Number(qCount?.total ?? 0) === 0) {
      return {
        ok: false,
        message: "Paket soal untuk ujian ini masih kosong. Hubungi pengawas ujian.",
      };
    }

    const [inserted] = await db
      .insert(schema.cbtAttempts)
      .values({
        examId: exam.id,
        studentUserId: user.id,
        participantType: "SISWA",
        startedAt: formatNowStamp(),
        status: "MENGERJAKAN",
        cheatCount: 0,
        answersJson: {},
        score: 0,
      })
      .onConflictDoNothing({
        target: [schema.cbtAttempts.examId, schema.cbtAttempts.studentUserId],
      })
      .returning();

    let attempt = inserted;
    if (!attempt) {
      const [reloaded] = await db
        .select()
        .from(schema.cbtAttempts)
        .where(
          and(
            eq(schema.cbtAttempts.examId, exam.id),
            eq(schema.cbtAttempts.studentUserId, user.id),
          ),
        )
        .limit(1);
      if (!reloaded || reloaded.status === "SELESAI") {
        return { ok: false, message: "Sesi ujian Anda sudah selesai." };
      }
      attempt = reloaded;
    }

    await recordAudit({
      userId: user.id,
      schoolId: exam.schoolId,
      action: "STUDENT_START_CBT",
      entity: "cbt_attempts",
      entityId: attempt.id,
      meta: { examId: exam.id, nis: profile.nis },
    });

    revalidatePath("/admin/cbt/monitoring");
    revalidatePath("/area-siswa/belajar");
    revalidatePath(`/area-siswa/ujian/${exam.id}`);
    return {
      ok: true,
      attemptId: attempt.id,
      message: "Token valid. Selamat mengerjakan ujian!",
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const saveAnswerSchema = z.object({
  attemptId: positiveIntId,
  questionId: positiveIntId,
  answer: z.string().max(4000),
});

export async function saveStudentAnswerAction(input: unknown): Promise<{
  ok: boolean;
  message: string;
  expired?: boolean;
}> {
  const { user, error } = await requireActiveStudent();
  if (!user) return { ok: false, message: error! };

  const parsed = saveAnswerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Format jawaban tidak valid." };
  }

  try {
    const [attempt] = await db
      .select()
      .from(schema.cbtAttempts)
      .where(
        and(
          eq(schema.cbtAttempts.id, parsed.data.attemptId),
          eq(schema.cbtAttempts.studentUserId, user.id),
        ),
      )
      .limit(1);
    if (!attempt) return { ok: false, message: "Sesi ujian tidak ditemukan." };
    if (attempt.status !== "MENGERJAKAN") {
      return { ok: false, message: "Sesi ujian sudah ditutup atau diselesaikan." };
    }

    const [exam] = await db
      .select()
      .from(schema.cbtExams)
      .where(eq(schema.cbtExams.id, attempt.examId))
      .limit(1);
    if (!exam || exam.status !== "BERLANGSUNG") {
      return { ok: false, message: "Ujian sudah dihentikan oleh pengawas." };
    }
    if (
      isExamTimeExpired(
        attempt.startedAt,
        exam.durationMinutes,
        Date.now(),
        EXAM_SAVE_GRACE_SECONDS,
      )
    ) {
      return {
        ok: false,
        expired: true,
        message: "Waktu ujian telah habis.",
      };
    }

    const [question] = await db
      .select({
        id: schema.cbtQuestions.id,
        questionType: schema.cbtQuestions.questionType,
      })
      .from(schema.cbtQuestions)
      .where(
        and(
          eq(schema.cbtQuestions.id, parsed.data.questionId),
          eq(schema.cbtQuestions.bankId, exam.bankId),
        ),
      )
      .limit(1);
    if (!question) {
      return { ok: false, message: "Soal tidak termasuk dalam paket ujian ini." };
    }

    let cleanAnswer = parsed.data.answer.trim();
    if (question.questionType === "PG") {
      cleanAnswer = cleanAnswer.toUpperCase();
      if (!["A", "B", "C", "D"].includes(cleanAnswer)) {
        return { ok: false, message: "Pilihan jawaban harus A, B, C, atau D." };
      }
    }

    const key = String(question.id);
    const [updated] = await db
      .update(schema.cbtAttempts)
      .set({
        answersJson: sql`${schema.cbtAttempts.answersJson} || jsonb_build_object(${key}::text, ${cleanAnswer}::text)`,
      })
      .where(
        and(
          eq(schema.cbtAttempts.id, attempt.id),
          eq(schema.cbtAttempts.studentUserId, user.id),
          eq(schema.cbtAttempts.status, "MENGERJAKAN"),
        ),
      )
      .returning({ id: schema.cbtAttempts.id });

    if (!updated) {
      return { ok: false, message: "Sesi ujian sudah diselesaikan." };
    }
    return { ok: true, message: "Jawaban tersimpan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const tabSwitchSchema = z.object({
  attemptId: positiveIntId,
  reason: z.string().trim().max(120).optional(),
});

export async function reportStudentTabSwitchAction(input: unknown): Promise<{
  ok: boolean;
  cheatCount?: number;
}> {
  const { user } = await requireActiveStudent();
  if (!user) return { ok: false };

  const parsed = tabSwitchSchema.safeParse(input);
  if (!parsed.success) return { ok: false };

  try {
    const [attempt] = await db
      .select({
        id: schema.cbtAttempts.id,
        examId: schema.cbtAttempts.examId,
        status: schema.cbtAttempts.status,
        startedAt: schema.cbtAttempts.startedAt,
      })
      .from(schema.cbtAttempts)
      .where(
        and(
          eq(schema.cbtAttempts.id, parsed.data.attemptId),
          eq(schema.cbtAttempts.studentUserId, user.id),
        ),
      )
      .limit(1);
    if (!attempt || attempt.status !== "MENGERJAKAN") return { ok: false };

    const [exam] = await db
      .select({
        status: schema.cbtExams.status,
        durationMinutes: schema.cbtExams.durationMinutes,
      })
      .from(schema.cbtExams)
      .where(eq(schema.cbtExams.id, attempt.examId))
      .limit(1);
    if (!exam || exam.status !== "BERLANGSUNG") return { ok: false };
    if (
      isExamTimeExpired(
        attempt.startedAt,
        exam.durationMinutes,
        Date.now(),
        EXAM_SAVE_GRACE_SECONDS,
      )
    ) {
      return { ok: false };
    }

    const stamp = formatNowStamp();
    const note = (parsed.data.reason || "Berpindah tab/layar").replace(/[;<>]/g, "");
    const entry = `${note} (${stamp})`;

    const [updated] = await db
      .update(schema.cbtAttempts)
      .set({
        cheatCount: sql`${schema.cbtAttempts.cheatCount} + 1`,
        cheatLog: sql`CASE WHEN ${schema.cbtAttempts.cheatLog} IS NULL OR ${schema.cbtAttempts.cheatLog} = '' THEN ${entry} ELSE ${schema.cbtAttempts.cheatLog} || '; ' || ${entry} END`,
      })
      .where(
        and(
          eq(schema.cbtAttempts.id, parsed.data.attemptId),
          eq(schema.cbtAttempts.studentUserId, user.id),
          eq(schema.cbtAttempts.status, "MENGERJAKAN"),
        ),
      )
      .returning({ cheatCount: schema.cbtAttempts.cheatCount });

    if (!updated) return { ok: false };
    revalidatePath("/admin/cbt/monitoring");
    return { ok: true, cheatCount: updated.cheatCount };
  } catch {
    return { ok: false };
  }
}

const submitExamSchema = z.object({
  attemptId: positiveIntId,
  answersSnapshot: z.record(z.string().max(24), z.string().max(4000)).optional(),
});

export async function submitStudentExamAction(input: unknown): Promise<{
  ok: boolean;
  message: string;
  showResult?: boolean;
  score?: number | null;
  passingScore?: number | null;
  hasEssay?: boolean;
}> {
  const { user, profile, error } = await requireActiveStudent();
  if (!user || !profile) return { ok: false, message: error! };

  const parsed = submitExamSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Data pengumpulan ujian tidak valid." };
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [attempt] = await tx
        .select()
        .from(schema.cbtAttempts)
        .where(
          and(
            eq(schema.cbtAttempts.id, parsed.data.attemptId),
            eq(schema.cbtAttempts.studentUserId, user.id),
          ),
        )
        .limit(1);
      if (!attempt) throw new TxAbortError("Sesi ujian tidak ditemukan.");
      if (attempt.status !== "MENGERJAKAN") {
        throw new TxAbortError("Ujian Anda sudah dikumpulkan sebelumnya.");
      }

      const [exam] = await tx
        .select()
        .from(schema.cbtExams)
        .where(eq(schema.cbtExams.id, attempt.examId))
        .limit(1);
      if (!exam) throw new TxAbortError("Data ujian tidak ditemukan.");

      const questions = await tx
        .select()
        .from(schema.cbtQuestions)
        .where(eq(schema.cbtQuestions.bankId, exam.bankId));

      const validQuestionMap = new Map(questions.map((q) => [String(q.id), q]));
      const mergedAnswers: Record<string, string> = { ...(attempt.answersJson ?? {}) };
      const deadlinePassed = isExamTimeExpired(
        attempt.startedAt,
        exam.durationMinutes,
        Date.now(),
        EXAM_SUBMIT_GRACE_SECONDS,
      );

      if (
        parsed.data.answersSnapshot &&
        !deadlinePassed &&
        exam.status === "BERLANGSUNG"
      ) {
        for (const [qKey, rawVal] of Object.entries(parsed.data.answersSnapshot)) {
          const q = validQuestionMap.get(qKey);
          if (!q) continue;
          const clean = rawVal.trim();
          if (q.questionType === "PG") {
            const up = clean.toUpperCase();
            if (["A", "B", "C", "D"].includes(up)) {
              mergedAnswers[qKey] = up;
            }
          } else if (clean.length > 0) {
            mergedAnswers[qKey] = clean.slice(0, 4000);
          }
        }
      }

      const graded = gradeCbtPgQuestions(questions, mergedAnswers);

      const [updated] = await tx
        .update(schema.cbtAttempts)
        .set({
          status: "SELESAI",
          finishedAt: formatNowStamp(),
          answersJson: mergedAnswers,
          score: graded.score,
        })
        .where(
          and(
            eq(schema.cbtAttempts.id, attempt.id),
            eq(schema.cbtAttempts.studentUserId, user.id),
            eq(schema.cbtAttempts.status, "MENGERJAKAN"),
          ),
        )
        .returning({ id: schema.cbtAttempts.id });

      if (!updated) throw new TxAbortError("Ujian sudah dikumpulkan sebelumnya.");

      return {
        examId: exam.id,
        schoolId: exam.schoolId,
        showResultsToStudents: exam.showResultsToStudents,
        passingScore: exam.passingScore,
        score: graded.score,
        hasEssay: graded.essayCount > 0,
      };
    });

    await recordAudit({
      userId: user.id,
      schoolId: result.schoolId,
      action: "STUDENT_SUBMIT_CBT",
      entity: "cbt_attempts",
      entityId: parsed.data.attemptId,
      meta: { examId: result.examId, nis: profile.nis, score: result.score },
    });

    revalidatePath("/admin/cbt/monitoring");
    revalidatePath("/admin/cbt/hasil");
    revalidatePath("/area-siswa/belajar");
    revalidatePath(`/area-siswa/ujian/${result.examId}`);

    return {
      ok: true,
      message: result.showResultsToStudents
        ? "Ujian selesai dikumpulkan. Nilai Anda sudah tersedia."
        : "Ujian berhasil dikumpulkan. Hasil ujian akan tampil setelah dirilis oleh Admin/Guru.",
      showResult: result.showResultsToStudents,
      score: result.showResultsToStudents ? result.score : null,
      passingScore: result.showResultsToStudents ? result.passingScore : null,
      hasEssay: result.hasEssay,
    };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}
