import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getTranslationDictionary } from "@/lib/phase7-queries";
import { requireUser } from "@/lib/session";
import { TranslationsClient } from "@/components/phase7/translations-client";

export const dynamic = "force-dynamic";

export default async function CustomTranslationsPage() {
  const user = await requireUser();
  if (!canAccess(user, "/translations")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const { rows } = await getTranslationDictionary();

  return <TranslationsClient rows={rows} />;
}
