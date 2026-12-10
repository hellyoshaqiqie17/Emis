import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getAssetsData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { AssetsReportClient } from "@/components/phase5/assets-report-client";

export const dynamic = "force-dynamic";

export default async function SarprasLaporanPage() {
  const user = await requireUser();
  if (!canAccess(user, "/sarpras/laporan")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getAssetsData(user, activeScope);

  return (
    <AssetsReportClient
      schools={data.schools}
      categories={data.categories}
      assets={data.assets}
      loans={data.loans}
    />
  );
}
