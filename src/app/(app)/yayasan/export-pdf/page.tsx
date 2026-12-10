import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { todayIsoDate } from "@/lib/phase1-constants";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { getFoundationInfo } from "@/lib/site-data";
import { PageHeader } from "@/components/page-header";
import { PrintReportButton } from "@/components/phase1/print-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function YayasanExportPdfPage() {
  const user = await requirePageAccess("/yayasan/export-pdf");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);
  const today = todayIsoDate();

  const [foundation, schools, classrooms, students, staffs, atts] =
    await Promise.all([
      getFoundationInfo(),
      getScopedSchools(user, activeScope),
      schoolId
        ? db.select().from(schema.classrooms).where(eq(schema.classrooms.schoolId, schoolId))
        : global
          ? db.select().from(schema.classrooms)
          : Promise.resolve([]),
      schoolId
        ? db.select().from(schema.studentProfiles).where(eq(schema.studentProfiles.schoolId, schoolId))
        : global
          ? db.select().from(schema.studentProfiles)
          : Promise.resolve([]),
      schoolId
        ? db.select().from(schema.staffProfiles).where(eq(schema.staffProfiles.schoolId, schoolId))
        : global
          ? db.select().from(schema.staffProfiles)
          : Promise.resolve([]),
      db
        .select()
        .from(schema.attendances)
        .where(eq(schema.attendances.date, today))
        .orderBy(asc(schema.attendances.id)),
    ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="EKSEKUTIF YAYASAN · LAPORAN RINGKAS"
        title="Export Laporan Pimpinan Yayasan"
        description={`Dokumen rekapitulasi siswa, rombel, PTK, dan presensi harian per ${today}.`}
        actions={<PrintReportButton />}
      />

      <div className="rounded-2xl border border-border/80 bg-card p-6 sm:p-8 ag-card-shadow">
        <div className="border-b border-border pb-4">
          <h2 className="font-display text-lg font-semibold">
            {foundation.name}
          </h2>
          <p className="text-xs text-muted-foreground">
            {foundation.address ?? "—"} · Ketua: {foundation.chairmanName ?? "—"}
          </p>
        </div>

        <div className="mt-6">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="text-xs">Unit Lembaga</TableHead>
                <TableHead className="text-xs">Jenjang</TableHead>
                <TableHead className="text-center text-xs">Rombel</TableHead>
                <TableHead className="text-center text-xs">Siswa L</TableHead>
                <TableHead className="text-center text-xs">Siswa P</TableHead>
                <TableHead className="text-center text-xs">Total Siswa</TableHead>
                <TableHead className="text-center text-xs">PTK</TableHead>
                <TableHead className="text-center text-xs">Hadir Hari Ini</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schools.map((s) => {
                const sClasses = classrooms.filter((c) => c.schoolId === s.id);
                const sStudents = students.filter((st) => st.schoolId === s.id);
                const sStaff = staffs.filter((st) => st.schoolId === s.id);
                const sAtt = atts.filter(
                  (a) =>
                    a.schoolId === s.id &&
                    (a.status === "HADIR" || a.status === "TERLAMBAT"),
                );
                const lCount = sStudents.filter((st) => st.gender === "L").length;
                const pCount = sStudents.filter((st) => st.gender === "P").length;

                return (
                  <TableRow key={s.id}>
                    <TableCell className="text-xs font-medium">{s.name}</TableCell>
                    <TableCell className="font-mono text-xs">{s.level}</TableCell>
                    <TableCell className="text-center font-mono text-xs">{sClasses.length}</TableCell>
                    <TableCell className="text-center font-mono text-xs">{lCount}</TableCell>
                    <TableCell className="text-center font-mono text-xs">{pCount}</TableCell>
                    <TableCell className="text-center font-mono text-xs font-semibold">{sStudents.length}</TableCell>
                    <TableCell className="text-center font-mono text-xs">{sStaff.length}</TableCell>
                    <TableCell className="text-center font-mono text-xs">{sAtt.length}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
