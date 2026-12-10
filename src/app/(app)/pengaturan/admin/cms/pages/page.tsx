import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getCmsAdminData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { CmsPagesClient } from "@/components/phase6/cms-pages-client";

export const dynamic = "force-dynamic";

export default async function AdminCmsPagesPage() {
  const user = await requireUser();
  if (!canAccess(user, "/pengaturan/admin/cms/pages")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getCmsAdminData(user, activeScope);

  return <CmsPagesClient pages={data.pages} />;
}
