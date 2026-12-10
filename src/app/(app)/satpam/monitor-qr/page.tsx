import { requirePageAccess } from "@/lib/session";
import { loadGuestLogData } from "@/lib/guest-loader";
import { SatpamClient } from "@/components/phase1/satpam-client";

export const dynamic = "force-dynamic";

export default async function SatpamMonitorQrPage() {
  await requirePageAccess("/satpam/monitor-qr");
  const { schools, items } = await loadGuestLogData();
  return <SatpamClient mode="qr" items={items} schools={schools} />;
}
