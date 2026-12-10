import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getCmsAdminData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { CmsProgramsClient } from "@/components/phase6/cms-programs-client";

export const dynamic = "force-dynamic";

export default async function WebsiteProgramsPage() {
  const user = await requireUser();
  if (!canAccess(user, "/pengaturan/website/programs")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getCmsAdminData(user, activeScope);

  return <CmsProgramsClient schools={data.schools} programs={data.programs} />;
}
