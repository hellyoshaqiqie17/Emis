import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getEofficeData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { EofficeTemplatesClient } from "@/components/phase5/eoffice-templates-client";

export const dynamic = "force-dynamic";

export default async function EofficeTemplatePage() {
  const user = await requireUser();
  if (!canAccess(user, "/e-office/template")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getEofficeData(user, activeScope);

  return (
    <EofficeTemplatesClient
      schools={data.schools}
      categories={data.categories}
      templates={data.templates}
    />
  );
}
