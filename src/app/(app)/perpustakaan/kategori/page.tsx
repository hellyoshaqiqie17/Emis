import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getLibraryData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { LibraryTaxonomyClient } from "@/components/phase5/library-taxonomy-client";

export const dynamic = "force-dynamic";

export default async function PerpustakaanKategoriPage() {
  const user = await requireUser();
  if (!canAccess(user, "/perpustakaan/kategori")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getLibraryData(user, activeScope);

  return (
    <LibraryTaxonomyClient
      schools={data.schools}
      categories={data.categories}
      racks={data.racks}
    />
  );
}
