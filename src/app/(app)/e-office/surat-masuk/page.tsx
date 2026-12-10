import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getEofficeData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { EofficeLettersClient } from "@/components/phase5/eoffice-letters-client";

export const dynamic = "force-dynamic";

export default async function EofficeSuratMasukPage() {
  const user = await requireUser();
  if (!canAccess(user, "/e-office/surat-masuk")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getEofficeData(user, activeScope);

  return (
    <EofficeLettersClient
      mode="IN"
      schools={data.schools}
      categories={data.categories}
      templates={data.templates}
      letters={data.letters}
      formatSettings={data.formatSettings}
    />
  );
}
