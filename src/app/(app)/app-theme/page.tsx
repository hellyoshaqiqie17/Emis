import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getAppThemeSetting } from "@/lib/phase7-queries";
import { requireUser } from "@/lib/session";
import { AppThemeClient } from "@/components/phase7/app-theme-client";

export const dynamic = "force-dynamic";

export default async function AppThemePage() {
  const user = await requireUser();
  if (!canAccess(user, "/app-theme")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const setting = await getAppThemeSetting();

  return <AppThemeClient setting={setting} />;
}
