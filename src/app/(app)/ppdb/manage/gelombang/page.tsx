import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getPpdbAdminData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { PpdbWavesClient } from "@/components/phase6/ppdb-waves-client";

export const dynamic = "force-dynamic";

export default async function PpdbGelombangPage() {
  const user = await requireUser();
  if (!canAccess(user, "/ppdb/manage/gelombang")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getPpdbAdminData(user, activeScope);

  return <PpdbWavesClient schools={data.schools} waves={data.waves} />;
}
