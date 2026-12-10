import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getTeacherPortalData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { PortalGuruClient } from "@/components/phase6/portal-guru-client";

export const dynamic = "force-dynamic";

export default async function PortalGuruLmsPage() {
  const user = await requireUser();
  if (!canAccess(user, "/guru/lms")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getTeacherPortalData(user, activeScope);

  return (
    <PortalGuruClient
      schools={data.schools}
      subjects={data.subjects}
      classrooms={data.classrooms}
      schedules={data.schedules}
      materials={data.materials}
      submissions={data.submissions}
      students={data.studentRows}
      exams={data.exams}
    />
  );
}
