import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getPpdbAdminData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { PpdbSettingsClient } from "@/components/phase6/ppdb-settings-client";

export const dynamic = "force-dynamic";

export default async function SpmbPengaturanPage() {
  const user = await requireUser();
  if (!canAccess(user, "/spmb/pengaturan")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getPpdbAdminData(user, activeScope);

  return <PpdbSettingsClient schools={data.schools} settings={data.settings} />;
}
