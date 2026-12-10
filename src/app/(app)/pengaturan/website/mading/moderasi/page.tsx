import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getCmsAdminData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { CmsMadingClient } from "@/components/phase6/cms-mading-client";

export const dynamic = "force-dynamic";

export default async function WebsiteMadingModerasiPage() {
  const user = await requireUser();
  if (!canAccess(user, "/pengaturan/website/mading/moderasi")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getCmsAdminData(user, activeScope);

  return (
    <CmsMadingClient schools={data.schools} submissions={data.madingSubmissions} />
  );
}
