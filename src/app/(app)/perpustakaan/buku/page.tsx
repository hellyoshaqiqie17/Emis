import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getLibraryData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { LibraryBooksClient } from "@/components/phase5/library-books-client";

export const dynamic = "force-dynamic";

export default async function PerpustakaanBukuPage() {
  const user = await requireUser();
  if (!canAccess(user, "/perpustakaan/buku")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getLibraryData(user, activeScope);

  return (
    <LibraryBooksClient
      schools={data.schools}
      categories={data.categories}
      racks={data.racks}
      books={data.books}
    />
  );
}
