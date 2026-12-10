import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getAssetsData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { AssetsCategoryClient } from "@/components/phase5/assets-category-client";

export const dynamic = "force-dynamic";

export default async function SarprasKategoriPage() {
  const user = await requireUser();
  if (!canAccess(user, "/sarpras/kategori")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getAssetsData(user, activeScope);

  return (
    <AssetsCategoryClient
      schools={data.schools}
      categories={data.categories}
      assets={data.assets}
    />
  );
}
