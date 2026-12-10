import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getEofficeData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { EofficeFormatClient } from "@/components/phase5/eoffice-format-client";

export const dynamic = "force-dynamic";

export default async function EofficeFormatPage() {
  const user = await requireUser();
  if (!canAccess(user, "/e-office/settings/format")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getEofficeData(user, activeScope);

  return (
    <EofficeFormatClient schools={data.schools} formatSettings={data.formatSettings} />
  );
}
