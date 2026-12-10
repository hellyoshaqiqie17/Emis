import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools, getScopedTeachers } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function RekapJurnalPage() {
  const user = await requirePageAccess("/laporan/rekap-jurnal");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, teachers, classrooms, subjects, journals] = await Promise.all([
    getScopedSchools(user, activeScope),
    getScopedTeachers(user, activeScope),
    schoolId
      ? db.select().from(schema.classrooms).where(eq(schema.classrooms.schoolId, schoolId))
      : global
        ? db.select().from(schema.classrooms)
        : Promise.resolve([]),
    schoolId
      ? db.select().from(schema.subjects).where(eq(schema.subjects.schoolId, schoolId))
      : global
        ? db.select().from(schema.subjects)
        : Promise.resolve([]),
    schoolId
      ? db
          .select()
          .from(schema.teachingJournals)
          .where(eq(schema.teachingJournals.schoolId, schoolId))
          .orderBy(desc(schema.teachingJournals.date), desc(schema.teachingJournals.checkInAt))
      : global
        ? db
            .select()
            .from(schema.teachingJournals)
            .orderBy(desc(schema.teachingJournals.date), desc(schema.teachingJournals.checkInAt))
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t.name]));
  const classMap = new Map(classrooms.map((c) => [c.id, c.name]));
  const subMap = new Map(subjects.map((s) => [s.id, s.name]));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="LAPORAN AKADEMIK · JURNAL MENGAJAR"
        title="Rekap Jurnal Harian Guru"
        description="Riwayat pencatatan materi pembelajaran dan realisasi jam mengajar per kelas."
      />

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Tanggal</TableHead>
              <TableHead className="text-xs">Guru &amp; Kelas</TableHead>
              <TableHead className="text-xs">Mata Pelajaran</TableHead>
              <TableHead className="text-xs">Materi Pembelajaran</TableHead>
              <TableHead className="text-xs">Durasi</TableHead>
              <TableHead className="text-xs">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {journals.map((j, idx) => {
              const dur = j.checkOutAt
                ? Math.max(0, Math.round((j.checkOutAt.getTime() - j.checkInAt.getTime()) / 60000))
                : null;
              return (
                <TableRow key={j.id}>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {idx + 1}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{j.date}</TableCell>
                  <TableCell>
                    <div className="text-xs font-medium">
                      {teacherMap.get(j.teacherId) ?? "Guru"}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {classMap.get(j.classroomId) ?? "—"} ·{" "}
                      {schoolMap.get(j.schoolId) ?? "—"}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">
                    {subMap.get(j.subjectId) ?? "—"}
                  </TableCell>
                  <TableCell>
                    <div className="text-xs font-medium">{j.topic}</div>
                    {j.notes && (
                      <div className="text-[11px] text-muted-foreground">
                        {j.notes}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {dur !== null ? `${dur} mnt` : "Live"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={j.status === "SELESAI" ? "outline" : "default"} className="font-mono text-[10px]">
                      {j.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              );
            })}
            {journals.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada catatan jurnal harian.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
