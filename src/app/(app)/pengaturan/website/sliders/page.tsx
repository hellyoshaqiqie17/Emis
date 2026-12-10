import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getCmsAdminData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { CmsSlidersClient } from "@/components/phase6/cms-sliders-client";

export const dynamic = "force-dynamic";

export default async function WebsiteSlidersPage() {
  const user = await requireUser();
  if (!canAccess(user, "/pengaturan/website/sliders")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getCmsAdminData(user, activeScope);

  return <CmsSlidersClient schools={data.schools} sliders={data.sliders} />;
}
