import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getPpdbAdminData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { PpdbZonasiClient } from "@/components/phase6/ppdb-zonasi-client";

export const dynamic = "force-dynamic";

export default async function PpdbRankingZonasiPage() {
  const user = await requireUser();
  if (!canAccess(user, "/ppdb/manage/ranking-zonasi")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getPpdbAdminData(user, activeScope);

  return (
    <PpdbZonasiClient
      schools={data.schools}
      waves={data.waves}
      settings={data.settings}
      applicants={data.applicants}
    />
  );
}
