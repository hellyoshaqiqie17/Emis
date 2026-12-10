import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getLibraryData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { LibrarySettingsClient } from "@/components/phase5/library-settings-client";

export const dynamic = "force-dynamic";

export default async function PerpustakaanPengaturanPage() {
  const user = await requireUser();
  if (!canAccess(user, "/perpustakaan/pengaturan")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getLibraryData(user, activeScope);

  return <LibrarySettingsClient schools={data.schools} settings={data.settings} />;
}
