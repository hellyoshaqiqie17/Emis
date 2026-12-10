import { requirePageAccess } from "@/lib/session";
import { loadGuestLogData } from "@/lib/guest-loader";
import { SatpamClient } from "@/components/phase1/satpam-client";

export const dynamic = "force-dynamic";

export default async function PimpinanTamuPage() {
  await requirePageAccess("/pimpinan/tamu");
  const { schools, items } = await loadGuestLogData();
  return <SatpamClient mode="pimpinan" items={items} schools={schools} />;
}
