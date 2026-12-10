import { requirePageAccess } from "@/lib/session";
import { loadGlobalAttendanceData } from "@/lib/attendance-report-loader";
import { AttendanceReportClient } from "@/components/phase1/attendance-report-client";

export const dynamic = "force-dynamic";

export default async function LaporanAbsensiPage() {
  await requirePageAccess("/laporan/absensi");
  const { todayIso, schools, classrooms, academicYearNames, items } =
    await loadGlobalAttendanceData();
  return (
    <AttendanceReportClient
      eyebrow="LAPORAN AKADEMIK · REKAP BULANAN, SEMESTER & TAHUNAN"
      title="Rekap Presensi Terpadu"
      items={items}
      schools={schools}
      classrooms={classrooms}
      academicYearNames={academicYearNames}
      todayIso={todayIso}
    />
  );
}
