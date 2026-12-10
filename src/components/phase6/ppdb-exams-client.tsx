"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createPpdbSelectionExamAction,
  deletePpdbSelectionExamAction,
} from "@/actions/ppdb";
import type { CbtExam, PpdbSelectionExam, PpdbWave, School } from "@/db/schema";
import { formatShortDate } from "@/lib/format";
import { todayIsoDate } from "@/lib/phase1-constants";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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

export function PpdbExamsClient({
  schools,
  waves,
  cbtExams,
  selectionExams,
}: {
  schools: School[];
  waves: PpdbWave[];
  cbtExams: CbtExam[];
  selectionExams: PpdbSelectionExam[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [waveId, setWaveId] = React.useState("NONE");
  const [cbtExamId, setCbtExamId] = React.useState("NONE");
  const [title, setTitle] = React.useState("");
  const [examDate, setExamDate] = React.useState(todayIsoDate());
  const [startTime, setStartTime] = React.useState("08:30");
  const [durationMinutes, setDurationMinutes] = React.useState("90");
  const [passingScore, setPassingScore] = React.useState("72");
  const [roomName, setRoomName] = React.useState("Lab Komputer 1");

  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);
  const cbtMap = React.useMemo(() => new Map(cbtExams.map((e) => [e.id, e.title])), [cbtExams]);

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createPpdbSelectionExamAction({
        schoolId: Number(schoolId),
        waveId: waveId !== "NONE" ? Number(waveId) : null,
        cbtExamId: cbtExamId !== "NONE" ? Number(cbtExamId) : null,
        title,
        examDate,
        startTime,
        durationMinutes: Number(durationMinutes) || 60,
        passingScore: Number(passingScore) || 70,
        roomName,
        status: "TERJADWAL",
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setTitle("");
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admisi & PPDB"
        title="Ujian Seleksi (CBT)"
        description="Jadwalkan sesi tes seleksi masuk calon peserta didik baru dan hubungkan dengan paket CBT unit."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tambah Jadwal Seleksi PPDB</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onCreate} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Select
              value={schoolId}
              onValueChange={(v) => {
                setSchoolId(v);
                setWaveId("NONE");
                setCbtExamId("NONE");
              }}
            >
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
            <Input
              placeholder="Judul Sesi Ujian Seleksi"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="sm:col-span-2"
              required
            />
            <Select value={cbtExamId} onValueChange={setCbtExamId}>
              <SelectTrigger>
                <SelectValue placeholder="Tautkan Sesi CBT" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Tes Offline / Tanpa Link CBT</SelectItem>
                {cbtExams
                  .filter((c) => c.schoolId === Number(schoolId))
                  .map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.title}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>

            <Input
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              required
            />
            <Input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
            />
            <Input
              placeholder="Ruang / Lab"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
            />
            <div className="flex gap-2">
              <Input
                type="number"
                min={10}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                title="Durasi (menit)"
              />
              <Input
                type="number"
                min={1}
                max={100}
                value={passingScore}
                onChange={(e) => setPassingScore(e.target.value)}
                title="Ambang Batas Nilai"
              />
              <Button type="submit" disabled={isPending}>
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              </Button>
            </div>
            <Select value={waveId} onValueChange={setWaveId}>
              <SelectTrigger className="sm:col-span-2">
                <SelectValue placeholder="Pilih Gelombang" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Semua Gelombang</SelectItem>
                {waves
                  .filter((w) => w.schoolId === Number(schoolId))
                  .map((w) => (
                    <SelectItem key={w.id} value={String(w.id)}>
                      {w.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Judul Ujian &amp; Unit</TableHead>
                  <TableHead>Jadwal &amp; Ruang</TableHead>
                  <TableHead>Tautan CBT</TableHead>
                  <TableHead className="text-right">Durasi / Passing</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Hapus</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {selectionExams.map((ex) => (
                  <TableRow key={ex.id}>
                    <TableCell>
                      <div className="font-medium">{ex.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {schoolMap.get(ex.schoolId) ?? "-"}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div>
                        {formatShortDate(ex.examDate)} pukul {ex.startTime}
                      </div>
                      <div className="text-muted-foreground">{ex.roomName ?? "Lab Utama"}</div>
                    </TableCell>
                    <TableCell className="text-xs">
                      {ex.cbtExamId ? cbtMap.get(ex.cbtExamId) ?? `CBT #${ex.cbtExamId}` : "Mandiri / Offline"}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {ex.durationMinutes} mnt / {ex.passingScore}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{ex.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-destructive"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            const r = await deletePpdbSelectionExamAction(ex.id);
                            if (r.ok) toast.success(r.message);
                            else toast.error(r.message);
                            router.refresh();
                          })
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
