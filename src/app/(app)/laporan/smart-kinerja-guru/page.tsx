import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools, getScopedTeachers } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

export default async function SmartKinerjaGuruPage() {
  const user = await requirePageAccess("/laporan/smart-kinerja-guru");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, teachers, journals, assignments] = await Promise.all([
    getScopedSchools(user, activeScope),
    getScopedTeachers(user, activeScope),
    schoolId
      ? db.select().from(schema.teachingJournals).where(eq(schema.teachingJournals.schoolId, schoolId))
      : global
        ? db.select().from(schema.teachingJournals)
        : Promise.resolve([]),
    schoolId
      ? db.select().from(schema.teachingAssignments).where(eq(schema.teachingAssignments.schoolId, schoolId))
      : global
        ? db.select().from(schema.teachingAssignments)
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));

  const rows = teachers.map((t) => {
    const mineJ = journals.filter((j) => j.teacherId === t.id);
    const doneJ = mineJ.filter((j) => j.status === "SELESAI");
    const totalMinutes = doneJ.reduce((acc, j) => {
      if (!j.checkOutAt) return acc;
      return acc + Math.max(0, Math.round((j.checkOutAt.getTime() - j.checkInAt.getTime()) / 60000));
    }, 0);
    const targetJp = assignments
      .filter((a) => a.teacherId === t.id)
      .reduce((acc, a) => acc + a.weeklyHours, 0);

    return {
      id: t.id,
      name: t.name,
      schoolName: t.schoolId ? (schoolMap.get(t.schoolId) ?? "—") : "Global",
      targetJp,
      sessionCount: mineJ.length,
      doneCount: doneJ.length,
      totalMinutes,
    };
  });

  const totalSessionsDone = rows.reduce((a, r) => a + r.doneCount, 0);
  const totalMinsAll = rows.reduce((a, r) => a + r.totalMinutes, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="LAPORAN AKADEMIK · ANALISIS KINERJA"
        title="Smart Analisis Kinerja Pendidik"
        description="Analisis beban kerja mingguan, realisasi sesi jurnal mengajar, dan durasi produktivitas guru."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="gap-1 py-4 ag-card-shadow">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Pendidik
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 font-mono text-2xl font-semibold">
            {rows.length} Guru
          </CardContent>
        </Card>
        <Card className="gap-1 py-4 ag-card-shadow">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Sesi KBM Selesai
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 font-mono text-2xl font-semibold">
            {totalSessionsDone} Sesi
          </CardContent>
        </Card>
        <Card className="gap-1 py-4 ag-card-shadow">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Produktivitas Waktu Mengajar
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 font-mono text-2xl font-semibold">
            {totalMinsAll} Menit
          </CardContent>
        </Card>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Identitas Guru</TableHead>
              <TableHead className="text-xs">Lembaga / Unit</TableHead>
              <TableHead className="text-xs">Beban Terjadwal</TableHead>
              <TableHead className="text-xs">Realisasi Jurnal</TableHead>
              <TableHead className="text-xs">Durasi Mengajar</TableHead>
              <TableHead className="text-xs">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, idx) => (
              <TableRow key={r.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {idx + 1}
                </TableCell>
                <TableCell className="text-xs font-medium">{r.name}</TableCell>
                <TableCell className="text-xs">{r.schoolName}</TableCell>
                <TableCell className="font-mono text-xs">
                  {r.targetJp} JP / Minggu
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {r.sessionCount} Sesi ({r.doneCount} selesai)
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {r.totalMinutes} Menit
                </TableCell>
                <TableCell>
                  <Badge variant={r.targetJp > 0 ? "default" : "outline"} className="text-[10px]">
                    {r.targetJp > 0 ? "Aktif Mengajar" : "Belum Ditugaskan"}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada data pendidik.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
