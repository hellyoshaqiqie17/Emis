import { requirePageAccess } from "@/lib/session";
import { loadKbmMonitorData } from "@/lib/kbm-loader";
import { KbmMonitorClient } from "@/components/phase1/kbm-monitor-client";

export const dynamic = "force-dynamic";

export default async function AkademikMonitoringPage() {
  await requirePageAccess("/akademik/monitoring");
  const data = await loadKbmMonitorData();
  return (
    <KbmMonitorClient
      eyebrow="JADWAL & PRESENSI · MONITORING KBM"
      title="Pantau KBM Hari Ini"
      journals={data.rows}
      todayScheduledCount={data.todayScheduledCount}
      schools={data.schools}
      teachers={data.teachers}
      classrooms={data.classrooms}
      subjects={data.subjects}
    />
  );
}
