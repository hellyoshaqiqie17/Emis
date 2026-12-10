import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getScopedCbtBase } from "@/lib/phase3-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import {
  CbtBanksClient,
  type BankRow,
} from "@/components/phase3/cbt-banks-client";

export const dynamic = "force-dynamic";

export default async function CbtBankSoalPage() {
  const user = await requireUser();
  if (!canAccess(user, "/admin/cbt/bank-soal")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const { schools, subjects, banks, questions, users } = await getScopedCbtBase(
    user,
    activeScope,
  );

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s.name]));
  const userMap = new Map(users.map((u) => [u.id, u.name]));
  const qCountMap = new Map<number, number>();
  for (const q of questions) {
    qCountMap.set(q.bankId, (qCountMap.get(q.bankId) ?? 0) + 1);
  }

  const rows: BankRow[] = banks.map((b) => ({
    ...b,
    schoolName: schoolMap.get(b.schoolId) ?? "-",
    subjectName: subjectMap.get(b.subjectId) ?? "-",
    teacherName: b.teacherId ? (userMap.get(b.teacherId) ?? "Admin") : "Admin",
    questionCount: qCountMap.get(b.id) ?? 0,
  }));

  return (
    <CbtBanksClient
      banks={rows}
      questions={questions}
      schools={schools}
      subjects={subjects}
    />
  );
}
