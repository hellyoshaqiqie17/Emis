import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getStudentPortalData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { PortalSiswaClient } from "@/components/phase6/portal-siswa-client";

export const dynamic = "force-dynamic";

export default async function PortalSiswaBelajarPage({
  searchParams,
}: {
  searchParams: Promise<{ studentId?: string }>;
}) {
  const user = await requireUser();
  if (!canAccess(user, "/area-siswa/belajar")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const sp = await searchParams;
  const previewStudentId = sp.studentId ? Number(sp.studentId) : undefined;
  const activeScope = await getActiveSchoolScope(user);
  const data = await getStudentPortalData(user, activeScope, previewStudentId);

  return (
    <PortalSiswaClient
      isStudentSelf={data.isStudentSelf}
      studentsList={data.studentsList}
      student={data.student}
      classroom={data.classroom}
      subjects={data.subjects}
      schedules={data.schedules}
      materials={data.materials}
      submissions={data.submissions}
      cbtExams={data.cbtExams}
      bills={data.bills}
      savingsTransactions={data.savingsTransactions}
      attendances={data.attendances}
      libraryLoans={data.libraryLoans}
      libraryBooks={data.libraryBooks}
      madingList={data.madingList}
      announcements={data.announcements}
    />
  );
}
