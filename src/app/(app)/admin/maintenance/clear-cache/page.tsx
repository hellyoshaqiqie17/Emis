import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getMaintenanceDiagnostics } from "@/lib/phase7-queries";
import { requireUser } from "@/lib/session";
import { MaintenanceToolClient } from "@/components/phase7/maintenance-tool-client";

export const dynamic = "force-dynamic";

export default async function ClearCachePage() {
  const user = await requireUser();
  if (!canAccess(user, "/admin/maintenance/clear-cache")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const diag = await getMaintenanceDiagnostics("CLEAR_CACHE");

  return <MaintenanceToolClient taskType="CLEAR_CACHE" {...diag} />;
}
