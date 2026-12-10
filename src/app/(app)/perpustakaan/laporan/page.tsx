import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getLibraryData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { LibraryReportClient } from "@/components/phase5/library-report-client";

export const dynamic = "force-dynamic";

export default async function PerpustakaanLaporanPage() {
  const user = await requireUser();
  if (!canAccess(user, "/perpustakaan/laporan")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getLibraryData(user, activeScope);

  return (
    <LibraryReportClient
      schools={data.schools}
      books={data.books}
      loans={data.loans}
      settings={data.settings}
    />
  );
}
