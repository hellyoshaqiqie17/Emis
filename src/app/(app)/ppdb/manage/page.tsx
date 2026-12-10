import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getPpdbAdminData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { PpdbDashboardClient } from "@/components/phase6/ppdb-dashboard-client";

export const dynamic = "force-dynamic";

export default async function PpdbManagePage() {
  const user = await requireUser();
  if (!canAccess(user, "/ppdb/manage")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getPpdbAdminData(user, activeScope);

  return (
    <PpdbDashboardClient
      schools={data.schools}
      waves={data.waves}
      applicants={data.applicants}
    />
  );
}
