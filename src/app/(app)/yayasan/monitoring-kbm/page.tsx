import { requirePageAccess } from "@/lib/session";
import { loadKbmMonitorData } from "@/lib/kbm-loader";
import { KbmMonitorClient } from "@/components/phase1/kbm-monitor-client";

export const dynamic = "force-dynamic";

export default async function YayasanLiveKbmPage() {
  await requirePageAccess("/yayasan/monitoring-kbm");
  const data = await loadKbmMonitorData();
  return (
    <KbmMonitorClient
      eyebrow="EKSEKUTIF YAYASAN · LIVE KBM"
      title="Live Monitoring KBM Yayasan"
      journals={data.rows}
      todayScheduledCount={data.todayScheduledCount}
      schools={data.schools}
      teachers={data.teachers}
      classrooms={data.classrooms}
      subjects={data.subjects}
    />
  );
}
