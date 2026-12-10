import Link from "next/link";
import { redirect } from "next/navigation";
import { and, asc, count, eq } from "drizzle-orm";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { db, schema } from "@/db";
import { canAccess, homeForActor } from "@/lib/nav";
import { requireUser } from "@/lib/session";
import {
  computeRemainingExamSeconds,
  sanitizeStudentExamResult,
} from "@/lib/student-portal-helpers";
import {
  StudentExamRunner,
  type StudentExamQuestion,
} from "@/components/phase6/student-exam-runner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

function UnavailableCard({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-lg py-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="size-5 text-amber-600" aria-hidden="true" />
            Ujian Tidak Tersedia
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{message}</p>
          <Button asChild variant="outline" size="sm">
            <Link href="/area-siswa/belajar">
              <ArrowLeft className="mr-1.5 size-4" aria-hidden="true" />
              Kembali ke Portal Siswa
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export default async function StudentExamRoomPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const user = await requireUser();
  if (!canAccess(user, "/area-siswa/ujian")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  if (user.role !== "SISWA") {
    redirect("/area-siswa/belajar");
  }

  const { examId: rawId } = await params;
  const examId = Number(rawId);
  if (!Number.isInteger(examId) || examId <= 0) {
    return <UnavailableCard message="ID ujian tidak valid." />;
  }

  const [profile] = await db
    .select()
    .from(schema.studentProfiles)
    .where(eq(schema.studentProfiles.userId, user.id))
    .limit(1);

  if (!profile || profile.status !== "AKTIF") {
    return (
      <UnavailableCard message="Profil siswa Anda belum aktif. Silakan hubungi admin sekolah." />
    );
  }

  const [exam] = await db
    .select()
    .from(schema.cbtExams)
    .where(eq(schema.cbtExams.id, examId))
    .limit(1);

  if (
    !exam ||
    exam.status === "DRAFT" ||
    exam.schoolId !== profile.schoolId ||
    (exam.classroomId !== null && exam.classroomId !== profile.classroomId)
  ) {
    return (
      <UnavailableCard message="Sesi ujian ini tidak ditemukan atau tidak diperuntukkan bagi kelas Anda." />
    );
  }

  const [[bank], [existingAttempt], [qMeta], [classroom]] = await Promise.all([
    db
      .select({
        id: schema.cbtQuestionBanks.id,
        title: schema.cbtQuestionBanks.title,
        code: schema.cbtQuestionBanks.code,
        subjectName: schema.subjects.name,
      })
      .from(schema.cbtQuestionBanks)
      .leftJoin(
        schema.subjects,
        eq(schema.cbtQuestionBanks.subjectId, schema.subjects.id),
      )
      .where(eq(schema.cbtQuestionBanks.id, exam.bankId))
      .limit(1),
    db
      .select()
      .from(schema.cbtAttempts)
      .where(
        and(
          eq(schema.cbtAttempts.examId, exam.id),
          eq(schema.cbtAttempts.studentUserId, user.id),
        ),
      )
      .limit(1),
    db
      .select({ total: count() })
      .from(schema.cbtQuestions)
      .where(eq(schema.cbtQuestions.bankId, exam.bankId)),
    profile.classroomId
      ? db
          .select({ name: schema.classrooms.name })
          .from(schema.classrooms)
          .where(eq(schema.classrooms.id, profile.classroomId))
          .limit(1)
      : Promise.resolve([]),
  ]);

  // Only load questions once the student has an active MENGERJAKAN attempt,
  // and NEVER select or serialize correctAnswer to the client.
  let safeQuestions: StudentExamQuestion[] = [];
  if (existingAttempt && existingAttempt.status === "MENGERJAKAN") {
    const rawQuestions = await db
      .select({
        id: schema.cbtQuestions.id,
        questionType: schema.cbtQuestions.questionType,
        prompt: schema.cbtQuestions.prompt,
        optionA: schema.cbtQuestions.optionA,
        optionB: schema.cbtQuestions.optionB,
        optionC: schema.cbtQuestions.optionC,
        optionD: schema.cbtQuestions.optionD,
        weight: schema.cbtQuestions.weight,
        sortOrder: schema.cbtQuestions.sortOrder,
      })
      .from(schema.cbtQuestions)
      .where(eq(schema.cbtQuestions.bankId, exam.bankId))
      .orderBy(asc(schema.cbtQuestions.sortOrder), asc(schema.cbtQuestions.id));

    safeQuestions = rawQuestions.map((q) => ({
      id: q.id,
      questionType: q.questionType === "ESSAY" ? "ESSAY" : "PG",
      prompt: q.prompt,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      weight: q.weight,
      sortOrder: q.sortOrder,
    }));
  }

  const sanitizedAttempt = sanitizeStudentExamResult(
    existingAttempt ?? null,
    exam.showResultsToStudents,
    false,
  );

  const remainingSeconds =
    existingAttempt && existingAttempt.status === "MENGERJAKAN"
      ? computeRemainingExamSeconds(existingAttempt.startedAt, exam.durationMinutes)
      : exam.durationMinutes * 60;

  return (
    <StudentExamRunner
      key={
        sanitizedAttempt
          ? `${sanitizedAttempt.id}-${sanitizedAttempt.status}`
          : "token-gate"
      }
      student={{
        name: user.name,
        nis: profile.nis,
        classroomName: classroom?.name ?? "Belum masuk rombel",
      }}
      exam={{
        id: exam.id,
        title: exam.title,
        examType: exam.examType,
        subjectName: bank?.subjectName ?? "Mata Pelajaran",
        bankTitle: bank?.title ?? "-",
        durationMinutes: exam.durationMinutes,
        passingScore: exam.passingScore,
        startAt: exam.startAt,
        endAt: exam.endAt,
        status: exam.status,
        showResultsToStudents: exam.showResultsToStudents,
        questionCount: Number(qMeta?.total ?? 0),
      }}
      attempt={
        sanitizedAttempt
          ? {
              id: sanitizedAttempt.id,
              status: sanitizedAttempt.status,
              startedAt: sanitizedAttempt.startedAt,
              finishedAt: sanitizedAttempt.finishedAt,
              cheatCount: sanitizedAttempt.cheatCount,
              answersJson:
                sanitizedAttempt.status === "MENGERJAKAN"
                  ? sanitizedAttempt.answersJson
                  : {},
              score: sanitizedAttempt.score,
              resultVisible: sanitizedAttempt.resultVisible,
            }
          : null
      }
      questions={safeQuestions}
      initialRemainingSeconds={remainingSeconds}
    />
  );
}
