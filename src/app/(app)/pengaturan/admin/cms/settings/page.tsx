import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getCmsAdminData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { CmsIdentityClient } from "@/components/phase6/cms-identity-client";

export const dynamic = "force-dynamic";

export default async function AdminCmsSettingsPage() {
  const user = await requireUser();
  if (!canAccess(user, "/pengaturan/admin/cms/settings")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getCmsAdminData(user, activeScope);

  return <CmsIdentityClient foundation={data.foundation} />;
}
