import { requirePageAccess } from "@/lib/session";
import { loadGlobalAttendanceData } from "@/lib/attendance-report-loader";
import { AttendanceReportClient } from "@/components/phase1/attendance-report-client";

export const dynamic = "force-dynamic";

export default async function LaporanGuruPage() {
  await requirePageAccess("/laporan/guru");
  const { todayIso, schools, classrooms, academicYearNames, items } =
    await loadGlobalAttendanceData();
  return (
    <AttendanceReportClient
      eyebrow="HUMAN RESOURCES (HRD) · KEHADIRAN PTK"
      title="Rekap Kehadiran PTK"
      items={items}
      schools={schools}
      classrooms={classrooms}
      academicYearNames={academicYearNames}
      todayIso={todayIso}
      defaultCategory="GURU"
    />
  );
}
