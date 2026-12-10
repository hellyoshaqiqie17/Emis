import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getLibraryData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { LibraryEbooksClient } from "@/components/phase5/library-ebooks-client";

export const dynamic = "force-dynamic";

export default async function PerpustakaanEbookUploadPage() {
  const user = await requireUser();
  if (!canAccess(user, "/perpustakaan/ebook/upload")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getLibraryData(user, activeScope);

  return (
    <LibraryEbooksClient
      mode="upload"
      schools={data.schools}
      categories={data.categories}
      ebooks={data.ebooks}
    />
  );
}
