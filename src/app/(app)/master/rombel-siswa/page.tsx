import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getScopedRoster } from "@/lib/phase3-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { EnrollmentsClient } from "@/components/phase3/enrollments-client";

export const dynamic = "force-dynamic";

export default async function RombelSiswaPage() {
  const user = await requireUser();
  if (!canAccess(user, "/master/rombel-siswa")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const { schools, classrooms, studentRows } = await getScopedRoster(
    user,
    activeScope,
  );

  return (
    <EnrollmentsClient
      schools={schools}
      classrooms={classrooms}
      students={studentRows}
    />
  );
}
