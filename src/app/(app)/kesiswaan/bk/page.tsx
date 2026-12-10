import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getBkData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { BkDashboardClient } from "@/components/phase5/bk-dashboard-client";

export const dynamic = "force-dynamic";

export default async function KesiswaanBkPage() {
  const user = await requireUser();
  if (!canAccess(user, "/kesiswaan/bk")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getBkData(user, activeScope);

  return (
    <BkDashboardClient
      schools={data.schools}
      classrooms={data.classrooms}
      students={data.studentRows}
      rules={data.rules}
      cases={data.cases}
    />
  );
}
