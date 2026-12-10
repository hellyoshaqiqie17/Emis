import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getScopedCbtBase } from "@/lib/phase3-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import {
  CbtExamsClient,
  type ExamRow,
} from "@/components/phase3/cbt-exams-client";

export const dynamic = "force-dynamic";

export default async function CbtJadwalPage() {
  const user = await requireUser();
  if (!canAccess(user, "/admin/cbt/jadwal")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const { schools, classrooms, banks, exams, attempts } = await getScopedCbtBase(
    user,
    activeScope,
  );

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const bankMap = new Map(banks.map((b) => [b.id, b]));
  const classMap = new Map(classrooms.map((c) => [c.id, c.name]));
  const attemptCounts = new Map<number, number>();
  for (const a of attempts) {
    attemptCounts.set(a.examId, (attemptCounts.get(a.examId) ?? 0) + 1);
  }

  const rows: ExamRow[] = exams.map((ex) => {
    const bank = bankMap.get(ex.bankId);
    return {
      ...ex,
      schoolName: schoolMap.get(ex.schoolId) ?? "-",
      bankTitle: bank?.title ?? "-",
      bankCode: bank?.code ?? "-",
      classroomName: ex.classroomId
        ? (classMap.get(ex.classroomId) ?? "Semua Kelas")
        : "Semua Kelas",
      attemptCount: attemptCounts.get(ex.id) ?? 0,
    };
  });

  return (
    <CbtExamsClient
      exams={rows}
      banks={banks}
      schools={schools}
      classrooms={classrooms}
    />
  );
}
