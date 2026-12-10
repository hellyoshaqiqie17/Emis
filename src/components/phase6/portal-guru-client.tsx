"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, CalendarClock, CheckSquare, ClipboardList, ExternalLink, Loader2, Plus, QrCode, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createLmsMaterialAction,
  deleteLmsMaterialAction,
  gradeLmsSubmissionAction,
} from "@/actions/portals";
import type {
  CbtExam,
  Classroom,
  LmsMaterial,
  LmsSubmission,
  Schedule,
  School,
  Subject,
} from "@/db/schema";
import { formatDateTime } from "@/lib/format";
import { DAY_NAME } from "@/lib/phase1-constants";
import { LMS_MATERIAL_TYPES, type LmsMaterialType } from "@/lib/phase6-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

type StudentRow = {
  profileId: number;
  name: string;
  nis: string;
  classroomId: number | null;
};

export function PortalGuruClient({
  schools,
  subjects,
  classrooms,
  schedules,
  materials,
  submissions,
  students,
  exams,
}: {
  schools: School[];
  subjects: Subject[];
  classrooms: Classroom[];
  schedules: Schedule[];
  materials: LmsMaterial[];
  submissions: LmsSubmission[];
  students: StudentRow[];
  exams: CbtExam[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [openCreate, setOpenCreate] = React.useState(false);

  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [subjectId, setSubjectId] = React.useState(String(subjects[0]?.id ?? ""));
  const [classroomId, setClassroomId] = React.useState("NONE");
  const [materialType, setMaterialType] = React.useState<LmsMaterialType>("MODUL");
  const [title, setTitle] = React.useState("");
  const [contentSummary, setContentSummary] = React.useState("");
  const [resourceUrl, setResourceUrl] = React.useState("");
  const [dueDate, setDueDate] = React.useState("");

  const [grading, setGrading] = React.useState<LmsSubmission | null>(null);
  const [score, setScore] = React.useState("85");
  const [feedback, setFeedback] = React.useState("");

  const subjMap = React.useMemo(() => new Map(subjects.map((s) => [s.id, s.name])), [subjects]);
  const classMap = React.useMemo(() => new Map(classrooms.map((c) => [c.id, c.name])), [classrooms]);
  const studentMap = React.useMemo(
    () => new Map(students.map((s) => [s.profileId, s])),
    [students],
  );
  const matMap = React.useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createLmsMaterialAction({
        schoolId: Number(schoolId),
        subjectId: Number(subjectId),
        classroomId: classroomId !== "NONE" ? Number(classroomId) : null,
        materialType,
        title,
        contentSummary,
        resourceUrl,
        dueDate,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setOpenCreate(false);
        setTitle("");
        setContentSummary("");
        setResourceUrl("");
        setDueDate("");
        router.refresh();
      }
    });
  };

  const onGrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!grading) return;
    startTransition(async () => {
      const res = await gradeLmsSubmissionAction({
        submissionId: grading.id,
        score: Number(score) || 0,
        feedback,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setGrading(null);
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pintasan Portal"
        title="Portal Pengajar"
        description="Kelola bahan ajar LMS, penugasan terstruktur kelas, koreksi jawaban siswa, serta pantau jadwal mengajar."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" asChild className="min-h-10">
              <Link href="/akademik/absensi/qr">
                <QrCode className="mr-1.5 h-4 w-4" />
                Absensi Siswa (QR / RFID / Manual)
              </Link>
            </Button>
            <Button onClick={() => setOpenCreate(true)} className="min-h-10">
              <Plus className="mr-1.5 h-4 w-4" />
              Publikasikan Materi / Tugas
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Jadwal Mengajar
              <CalendarClock className="h-4 w-4 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{schedules.length} sesi</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Materi &amp; Tugas Terbit
              <BookOpen className="h-4 w-4 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{materials.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Tugas Masuk Siswa
              <CheckSquare className="h-4 w-4 text-emerald-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{submissions.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Sesi CBT Terdaftar
              <ClipboardList className="h-4 w-4 text-muted-foreground" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{exams.length}</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="materi" className="space-y-4">
        <TabsList>
          <TabsTrigger value="materi">Materi &amp; Tugas ({materials.length})</TabsTrigger>
          <TabsTrigger value="submissions">Koreksi Tugas ({submissions.length})</TabsTrigger>
          <TabsTrigger value="jadwal">Jadwal Mengajar ({schedules.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="materi">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {materials.map((m) => (
              <Card key={m.id} className="flex flex-col justify-between">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={m.materialType === "TUGAS" ? "default" : "secondary"}>
                      {m.materialType}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {m.classroomId ? classMap.get(m.classroomId) ?? "Semua Rombel" : "Semua Rombel"}
                    </span>
                  </div>
                  <CardTitle className="pt-1 text-base leading-snug">{m.title}</CardTitle>
                  <CardDescription className="text-xs">
                    {subjMap.get(m.subjectId) ?? "Mata Pelajaran"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {m.contentSummary}
                  </p>
                  <div className="flex items-center justify-between pt-2 text-xs">
                    <div className="flex items-center gap-2">
                      {m.resourceUrl && (
                        <a
                          href={m.resourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Tautan
                        </a>
                      )}
                      {m.dueDate && (
                        <span className="text-muted-foreground">Batas: {m.dueDate}</span>
                      )}
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-destructive"
                      disabled={isPending}
                      onClick={() =>
                        startTransition(async () => {
                          const r = await deleteLmsMaterialAction(m.id);
                          if (r.ok) toast.success(r.message);
                          else toast.error(r.message);
                          router.refresh();
                        })
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="submissions">
          <Card>
            <CardContent className="pt-6">
              <div className="overflow-x-auto rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Siswa</TableHead>
                      <TableHead>Tugas &amp; Ringkasan Jawaban</TableHead>
                      <TableHead>Dikumpulkan</TableHead>
                      <TableHead>Status / Nilai</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {submissions.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                          Belum ada pengumpulan tugas dari peserta didik.
                        </TableCell>
                      </TableRow>
                    ) : (
                      submissions.map((sub) => {
                        const stu = studentMap.get(sub.studentProfileId);
                        const mat = matMap.get(sub.materialId);
                        return (
                          <TableRow key={sub.id}>
                            <TableCell>
                              <div className="font-medium">{stu?.name ?? `Siswa #${sub.studentProfileId}`}</div>
                              <div className="text-xs text-muted-foreground">{stu?.nis ?? "-"}</div>
                            </TableCell>
                            <TableCell className="max-w-md text-xs">
                              <div className="font-medium">{mat?.title ?? `Materi #${sub.materialId}`}</div>
                              <p className="line-clamp-2 text-muted-foreground">{sub.answerText}</p>
                            </TableCell>
                            <TableCell className="text-xs">
                              {formatDateTime(new Date(sub.submittedAt))}
                            </TableCell>
                            <TableCell>
                              <Badge variant={sub.status === "DINILAI" ? "default" : "secondary"}>
                                {sub.status} {sub.score !== null ? `(${sub.score})` : ""}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setGrading(sub);
                                  setScore(String(sub.score ?? 85));
                                  setFeedback(sub.feedback ?? "");
                                }}
                              >
                                Beri Nilai
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="jadwal">
          <Card>
            <CardContent className="pt-6">
              <div className="overflow-x-auto rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Hari</TableHead>
                      <TableHead>Kelas / Rombel</TableHead>
                      <TableHead>Mata Pelajaran</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {schedules.map((sc) => (
                      <TableRow key={sc.id}>
                        <TableCell className="font-medium">
                          {DAY_NAME[sc.dayOfWeek] ?? `Hari ${sc.dayOfWeek}`}
                        </TableCell>
                        <TableCell>{classMap.get(sc.classroomId) ?? "-"}</TableCell>
                        <TableCell>{subjMap.get(sc.subjectId) ?? "-"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Publikasikan Materi atau Tugas</DialogTitle>
            <DialogDescription>
              Materi langsung tersedia bagi peserta didik pada kelas dan mata pelajaran terpilih.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onCreate} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Unit Sekolah</Label>
                <Select value={schoolId} onValueChange={setSchoolId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {schools.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Jenis Konten</Label>
                <Select
                  value={materialType}
                  onValueChange={(v) => setMaterialType(v as LmsMaterialType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LMS_MATERIAL_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Mata Pelajaran</Label>
                <Select value={subjectId} onValueChange={setSubjectId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {subjects
                      .filter((s) => s.schoolId === Number(schoolId))
                      .map((s) => (
                        <SelectItem key={s.id} value={String(s.id)}>
                          {s.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Rombel Sasaran</Label>
                <Select value={classroomId} onValueChange={setClassroomId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Semua Rombel Unit</SelectItem>
                    {classrooms
                      .filter((c) => c.schoolId === Number(schoolId))
                      .map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Judul Materi / Tugas</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>

            <div className="space-y-1.5">
              <Label>Ringkasan / Instruksi Belajar</Label>
              <Textarea
                rows={3}
                value={contentSummary}
                onChange={(e) => setContentSummary(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Tautan Referensi (Opsional)</Label>
                <Input
                  value={resourceUrl}
                  onChange={(e) => setResourceUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>Batas Pengumpulan (Khusus Tugas)</Label>
                <Input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Terbitkan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(grading)} onOpenChange={(o) => !o && setGrading(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Penilaian Tugas Siswa</DialogTitle>
          </DialogHeader>
          <form onSubmit={onGrade} className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
              {grading?.answerText}
            </div>
            <div className="space-y-1.5">
              <Label>Nilai (0 - 100)</Label>
              <Input
                type="number"
                min={0}
                max={100}
                value={score}
                onChange={(e) => setScore(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Umpan Balik Guru</Label>
              <Textarea
                rows={3}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setGrading(null)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                Simpan Nilai
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
