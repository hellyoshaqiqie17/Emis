import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getAssetsData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { AssetsInventoryClient } from "@/components/phase5/assets-inventory-client";

export const dynamic = "force-dynamic";

export default async function SarprasInventarisPage() {
  const user = await requireUser();
  if (!canAccess(user, "/sarpras/inventaris")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getAssetsData(user, activeScope);

  return (
    <AssetsInventoryClient
      schools={data.schools}
      categories={data.categories}
      assets={data.assets}
    />
  );
}
