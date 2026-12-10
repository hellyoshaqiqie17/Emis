import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getPpdbAdminData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { PpdbVerifikasiClient } from "@/components/phase6/ppdb-verifikasi-client";

export const dynamic = "force-dynamic";

export default async function PpdbVerifikasiPage() {
  const user = await requireUser();
  if (!canAccess(user, "/ppdb/manage/verifikasi")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getPpdbAdminData(user, activeScope);

  return <PpdbVerifikasiClient schools={data.schools} applicants={data.applicants} />;
}
