"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Play, Radio } from "lucide-react";
import { toast } from "sonner";
import {
  finishTeachingJournalAction,
  startTeachingJournalAction,
} from "@/actions/attendance-ops";
import type { Classroom, School, Subject } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";

export type JournalRow = {
  id: number;
  teacherName: string;
  schoolName: string;
  classroomName: string;
  subjectName: string;
  topic: string;
  notes: string | null;
  timeIn: string;
  timeOut: string | null;
  status: "BERLANGSUNG" | "SELESAI" | "INVAL";
};

export function KbmMonitorClient({
  title,
  eyebrow,
  journals,
  todayScheduledCount,
  schools,
  teachers,
  classrooms,
  subjects,
}: {
  title: string;
  eyebrow: string;
  journals: JournalRow[];
  todayScheduledCount: number;
  schools: Pick<School, "id" | "name">[];
  teachers: Array<{ id: number; name: string; schoolId: number | null }>;
  classrooms: Pick<Classroom, "id" | "name" | "schoolId">[];
  subjects: Pick<Subject, "id" | "name" | "schoolId">[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [schoolId, setSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [teacherId, setTeacherId] = React.useState("");
  const [classroomId, setClassroomId] = React.useState("");
  const [subjectId, setSubjectId] = React.useState("");
  const [topic, setTopic] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const liveCount = journals.filter((j) => j.status === "BERLANGSUNG").length;
  const doneCount = journals.filter((j) => j.status === "SELESAI").length;
  const pendingCount = Math.max(0, todayScheduledCount - liveCount - doneCount);

  const unitTeachers = teachers.filter((t) => String(t.schoolId) === schoolId);
  const unitClasses = classrooms.filter((c) => String(c.schoolId) === schoolId);
  const unitSubjects = subjects.filter((s) => String(s.schoolId) === schoolId);

  const onStart = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await startTeachingJournalAction({
        schoolId,
        scheduleId: null,
        teacherId,
        classroomId,
        subjectId,
        topic,
        notes,
      });
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        setTopic("");
        setNotes("");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onFinish = (id: number) => {
    startTransition(async () => {
      const res = await finishTeachingJournalAction(id);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description="Pantauan real-time aktivitas belajar mengajar dan jurnal harian guru di seluruh kelas."
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => setOpen(true)}
            className="h-9 gap-1.5 rounded-lg text-xs"
          >
            <Play className="size-3.5" aria-hidden="true" />
            Mulai Sesi KBM &amp; Jurnal
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="gap-1 py-4 ag-card-shadow">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Sesi Jadwal Hari Ini
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 font-mono text-2xl font-semibold">
            {todayScheduledCount}
          </CardContent>
        </Card>
        <Card className="gap-1 py-4 ag-card-shadow">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <Radio className="size-3.5 animate-pulse" aria-hidden="true" />
              Sedang Live
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 font-mono text-2xl font-semibold">
            {liveCount}
          </CardContent>
        </Card>
        <Card className="gap-1 py-4 ag-card-shadow">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Belum Mulai / Hadir
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 font-mono text-2xl font-semibold">
            {pendingCount}
          </CardContent>
        </Card>
        <Card className="gap-1 py-4 ag-card-shadow">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Sesi Selesai
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 font-mono text-2xl font-semibold">
            {doneCount}
          </CardContent>
        </Card>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="text-xs">Nama Guru &amp; Lembaga</TableHead>
              <TableHead className="text-xs">Mata Pelajaran &amp; Kelas</TableHead>
              <TableHead className="text-xs">Materi / Jurnal</TableHead>
              <TableHead className="text-xs">Waktu</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {journals.map((j) => (
              <TableRow key={j.id}>
                <TableCell>
                  <div className="text-xs font-medium">{j.teacherName}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {j.schoolName}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="text-xs">{j.subjectName}</div>
                  <Badge variant="secondary" className="mt-0.5 font-mono text-[10px]">
                    {j.classroomName}
                  </Badge>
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
                  {j.timeIn} {j.timeOut ? `– ${j.timeOut}` : "– Aktif"}
                </TableCell>
                <TableCell>
                  <Badge
                    variant={j.status === "BERLANGSUNG" ? "default" : "outline"}
                    className="font-mono text-[10px]"
                  >
                    {j.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  {j.status === "BERLANGSUNG" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => onFinish(j.id)}
                      className="h-7 gap-1 text-xs"
                    >
                      <CheckCircle2 className="size-3.5" aria-hidden="true" />
                      Selesai
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {journals.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada sesi KBM aktif atau jurnal hari ini.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Mulai Sesi KBM &amp; Jurnal Mengajar</DialogTitle>
            <DialogDescription className="text-xs">
              Mencatat kehadiran guru di kelas serta materi pembelajaran hari ini.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onStart} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="kj-sch" className="text-xs">Lembaga *</Label>
                <Select
                  value={schoolId}
                  onValueChange={(v) => {
                    setSchoolId(v);
                    setTeacherId("");
                    setClassroomId("");
                    setSubjectId("");
                  }}
                >
                  <SelectTrigger id="kj-sch"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {schools.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="kj-tea" className="text-xs">Guru Pengajar *</Label>
                <Select value={teacherId} onValueChange={setTeacherId}>
                  <SelectTrigger id="kj-tea"><SelectValue placeholder="-- Pilih Guru --" /></SelectTrigger>
                  <SelectContent>
                    {unitTeachers.map((t) => (
                      <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="kj-cls" className="text-xs">Kelas *</Label>
                <Select value={classroomId} onValueChange={setClassroomId}>
                  <SelectTrigger id="kj-cls"><SelectValue placeholder="-- Pilih Kelas --" /></SelectTrigger>
                  <SelectContent>
                    {unitClasses.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="kj-sub" className="text-xs">Mata Pelajaran *</Label>
                <Select value={subjectId} onValueChange={setSubjectId}>
                  <SelectTrigger id="kj-sub"><SelectValue placeholder="-- Pilih Mapel --" /></SelectTrigger>
                  <SelectContent>
                    {unitSubjects.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kj-top" className="text-xs">Materi / Pokok Bahasan *</Label>
              <Input id="kj-top" required value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Contoh: Persamaan Kuadrat & Diskriminan" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kj-not" className="text-xs">Catatan KBM (Opsional)</Label>
              <Textarea id="kj-not" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                Mulai Sesi KBM
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
