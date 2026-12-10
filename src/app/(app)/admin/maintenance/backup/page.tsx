import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getMaintenanceDiagnostics } from "@/lib/phase7-queries";
import { requireUser } from "@/lib/session";
import { MaintenanceToolClient } from "@/components/phase7/maintenance-tool-client";

export const dynamic = "force-dynamic";

export default async function BackupDbPage() {
  const user = await requireUser();
  if (!canAccess(user, "/admin/maintenance/backup")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const diag = await getMaintenanceDiagnostics("BACKUP");

  return <MaintenanceToolClient taskType="BACKUP" {...diag} />;
}
