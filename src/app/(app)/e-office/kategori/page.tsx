import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getEofficeData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { EofficeCategoriesClient } from "@/components/phase5/eoffice-categories-client";

export const dynamic = "force-dynamic";

export default async function EofficeKategoriPage() {
  const user = await requireUser();
  if (!canAccess(user, "/e-office/kategori")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getEofficeData(user, activeScope);

  return <EofficeCategoriesClient schools={data.schools} categories={data.categories} />;
}
