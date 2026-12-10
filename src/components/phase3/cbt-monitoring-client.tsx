"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import {
  createCbtAttemptAction,
  finishAttemptAction,
  flagAttemptCheatAction,
  resetAttemptAction,
} from "@/actions/assessment";
import type { CbtExam } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type MonitoringRow = {
  id: number;
  examId: number;
  examTitle: string;
  bankTitle: string;
  studentName: string;
  participantType: string;
  startedAt: string;
  finishedAt: string | null;
  status: string;
  cheatCount: number;
  cheatLog: string | null;
  score: number;
};

export function CbtMonitoringClient({
  attempts,
  exams,
  students,
}: {
  attempts: MonitoringRow[];
  exams: Pick<CbtExam, "id" | "title" | "status" | "schoolId">[];
  students: Array<{ id: number; name: string; role: string; schoolId: number | null }>;
}) {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [autoRefresh, setAutoRefresh] = React.useState(true);
  const [startOpen, setStartOpen] = React.useState(false);
  const [examId, setExamId] = React.useState(exams[0] ? String(exams[0].id) : "");
  const [studentUserId, setStudentUserId] = React.useState(
    students[0] ? String(students[0].id) : "",
  );
  const [isPending, startTransition] = React.useTransition();

  React.useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      router.refresh();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, router]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return attempts;
    return attempts.filter(
      (a) =>
        a.studentName.toLowerCase().includes(q) ||
        a.examTitle.toLowerCase().includes(q),
    );
  }, [attempts, search]);

  const onStartSession = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const selectedStudent = students.find((s) => String(s.id) === studentUserId);
      const res = await createCbtAttemptAction({
        examId: Number(examId),
        studentUserId: Number(studentUserId),
        participantType:
          selectedStudent?.role === "CALON_SISWA" ? "CALON_SISWA" : "SISWA",
      });
      if (res.ok) {
        toast.success(res.message);
        setStartOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const runAction = (fn: () => Promise<{ ok: boolean; message: string }>) => {
    startTransition(async () => {
      const res = await fn();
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
        eyebrow="Asesmen & Evaluasi"
        title="Monitoring Ujian Live"
        description="Pantau peserta ujian aktif, catatan pelanggaran fokus, atau selesaikan dan reset sesi peserta."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setStartOpen(true)}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Mulai Sesi Peserta
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.refresh()}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Refresh Manual
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input
          placeholder="Cari nama peserta atau ujian..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-9 max-w-xs text-xs"
        />
        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <Switch checked={autoRefresh} onCheckedChange={setAutoRefresh} />
          <span>Auto-refresh tiap 30 detik</span>
        </label>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="w-12 text-xs">No</TableHead>
                <TableHead className="text-xs">Nama Peserta</TableHead>
                <TableHead className="text-xs">Tipe Peserta</TableHead>
                <TableHead className="text-xs">Ujian (Paket Soal)</TableHead>
                <TableHead className="text-xs">Waktu Mulai</TableHead>
                <TableHead className="text-xs">Status &amp; Pengawasan</TableHead>
                <TableHead className="text-right text-xs">Tindakan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    Belum ada peserta yang tercatat mengikuti sesi ujian.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((row, idx) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {idx + 1}
                    </TableCell>
                    <TableCell className="font-medium text-foreground">
                      {row.studentName}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {row.participantType}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium">{row.examTitle}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {row.bankTitle}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {row.startedAt}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant="secondary"
                          className={
                            row.status === "MENGERJAKAN"
                              ? "bg-[#F0F9FF] text-[#0369A1] dark:bg-[#0C4A6E] dark:text-[#7DD3FC]"
                              : "bg-[#E6F7F0] text-[#065F46] dark:bg-[#052E16] dark:text-[#34D399]"
                          }
                        >
                          {row.status}
                        </Badge>
                        {row.cheatCount > 0 && (
                          <Badge
                            variant="destructive"
                            className="font-mono text-[10px]"
                            title={row.cheatLog ?? undefined}
                          >
                            {row.cheatCount}x Peringatan
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {row.status === "MENGERJAKAN" && (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isPending}
                              onClick={() => runAction(() => flagAttemptCheatAction(row.id))}
                              className="h-8 gap-1 px-2 text-xs"
                            >
                              <AlertTriangle className="size-3" aria-hidden="true" />
                              Catat
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isPending}
                              onClick={() => runAction(() => finishAttemptAction(row.id))}
                              className="h-8 gap-1 px-2 text-xs"
                            >
                              <CheckCircle2 className="size-3" aria-hidden="true" />
                              Selesaikan
                            </Button>
                          </>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={isPending}
                          onClick={() => runAction(() => resetAttemptAction(row.id))}
                          aria-label="Reset sesi peserta"
                          className="text-destructive hover:text-destructive"
                        >
                          <RotateCcw className="size-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog open={startOpen} onOpenChange={setStartOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-base">
              Mulai Sesi Peserta CBT
            </DialogTitle>
            <DialogDescription className="text-xs">
              Daftarkan peserta aktif ke sesi ujian untuk simulasi pengawasan atau ujian susulan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onStartSession} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label className="text-xs">Pilih Ujian</Label>
              <Select value={examId} onValueChange={setExamId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Pilih ujian" />
                </SelectTrigger>
                <SelectContent>
                  {exams.map((ex) => (
                    <SelectItem key={ex.id} value={String(ex.id)}>
                      {ex.title} ({ex.status})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Pilih Peserta (Siswa / Calon Siswa)</Label>
              <Select value={studentUserId} onValueChange={setStudentUserId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Pilih peserta" />
                </SelectTrigger>
                <SelectContent>
                  {students.map((st) => (
                    <SelectItem key={st.id} value={String(st.id)}>
                      {st.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setStartOpen(false)}>
                Batal
              </Button>
              <Button type="submit" size="sm" disabled={isPending || !examId || !studentUserId}>
                {isPending && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                Buka Sesi
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
