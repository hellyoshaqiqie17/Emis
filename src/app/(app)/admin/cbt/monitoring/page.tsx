import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getScopedCbtBase } from "@/lib/phase3-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import {
  CbtMonitoringClient,
  type MonitoringRow,
} from "@/components/phase3/cbt-monitoring-client";

export const dynamic = "force-dynamic";

export default async function CbtMonitoringPage() {
  const user = await requireUser();
  if (!canAccess(user, "/admin/cbt/monitoring")) {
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

  const rows: MonitoringRow[] = attempts.map((a) => {
    const exam = examMap.get(a.examId);
    const bank = exam ? bankMap.get(exam.bankId) : undefined;
    return {
      id: a.id,
      examId: a.examId,
      examTitle: exam?.title ?? "-",
      bankTitle: bank?.title ?? "-",
      studentName: userMap.get(a.studentUserId) ?? `Peserta #${a.studentUserId}`,
      participantType: a.participantType,
      startedAt: a.startedAt,
      finishedAt: a.finishedAt,
      status: a.status,
      cheatCount: a.cheatCount,
      cheatLog: a.cheatLog,
      score: a.score,
    };
  });

  const studentCandidates = users.filter(
    (u) => u.role === "SISWA" || u.role === "CALON_SISWA",
  );

  return (
    <CbtMonitoringClient
      attempts={rows}
      exams={exams}
      students={studentCandidates}
    />
  );
}
