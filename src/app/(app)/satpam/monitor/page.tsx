import { requirePageAccess } from "@/lib/session";
import { loadGuestLogData } from "@/lib/guest-loader";
import { SatpamClient } from "@/components/phase1/satpam-client";

export const dynamic = "force-dynamic";

export default async function SatpamMonitorPage() {
  await requirePageAccess("/satpam/monitor");
  const { schools, items } = await loadGuestLogData();
  return <SatpamClient mode="monitor" items={items} schools={schools} />;
}
