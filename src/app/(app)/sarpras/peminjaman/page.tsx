import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getAssetsData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { AssetsLoansClient } from "@/components/phase5/assets-loans-client";

export const dynamic = "force-dynamic";

export default async function SarprasPeminjamanPage() {
  const user = await requireUser();
  if (!canAccess(user, "/sarpras/peminjaman")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getAssetsData(user, activeScope);

  return (
    <AssetsLoansClient
      schools={data.schools}
      assets={data.assets}
      loans={data.loans}
    />
  );
}
