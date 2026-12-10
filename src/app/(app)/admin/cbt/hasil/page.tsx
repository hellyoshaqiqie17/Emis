import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getScopedCbtBase } from "@/lib/phase3-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import {
  CbtResultsClient,
  type ResultRow,
} from "@/components/phase3/cbt-results-client";

export const dynamic = "force-dynamic";

export default async function CbtHasilPage() {
  const user = await requireUser();
  if (!canAccess(user, "/admin/cbt/hasil")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const { banks, exams, attempts, users } = await getScopedCbtBase(
    user,
    activeScope,
  );

  const bankMap = new Map(banks.map((b) => [b.id, b]));
  const examMap = new Map(exams.map((e) => [e.id, e]));
  const userMap = new Map(users.map((u) => [u.id, u.name]));

  const rows: ResultRow[] = attempts
    .filter((a) => a.status === "SELESAI")
    .map((a) => {
      const exam = examMap.get(a.examId);
      const bank = exam ? bankMap.get(exam.bankId) : undefined;
      return {
        id: a.id,
        examId: a.examId,
        examTitle: exam?.title ?? "-",
        bankTitle: bank?.title ?? "-",
        passingScore: exam?.passingScore ?? 75,
        studentName: userMap.get(a.studentUserId) ?? `Peserta #${a.studentUserId}`,
        participantType: a.participantType,
        finishedAt: a.finishedAt,
        status: a.status,
        score: a.score,
      };
    });

  return <CbtResultsClient results={rows} exams={exams} />;
}
