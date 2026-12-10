import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getLibraryData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { LibraryCirculationClient } from "@/components/phase5/library-circulation-client";

export const dynamic = "force-dynamic";

export default async function PerpustakaanSirkulasiPage() {
  const user = await requireUser();
  if (!canAccess(user, "/perpustakaan/sirkulasi")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getLibraryData(user, activeScope);

  return (
    <LibraryCirculationClient
      schools={data.schools}
      books={data.books}
      loans={data.loans}
      settings={data.settings}
      borrowers={data.borrowerCandidates}
    />
  );
}
