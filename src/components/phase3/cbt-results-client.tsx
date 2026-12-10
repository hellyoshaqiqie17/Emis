"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Pencil, Printer } from "lucide-react";
import { toast } from "sonner";
import {
  toggleExamResultVisibilityAction,
  updateAttemptScoreAction,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type ResultRow = {
  id: number;
  examId: number;
  examTitle: string;
  bankTitle: string;
  passingScore: number;
  studentName: string;
  participantType: string;
  finishedAt: string | null;
  status: string;
  score: number;
};

export function CbtResultsClient({
  results,
  exams,
}: {
  results: ResultRow[];
  exams: Pick<CbtExam, "id" | "title" | "showResultsToStudents">[];
}) {
  const router = useRouter();
  const [selectedExam, setSelectedExam] = React.useState("ALL");
  const [search, setSearch] = React.useState("");
  const [editing, setEditing] = React.useState<ResultRow | null>(null);
  const [scoreInput, setScoreInput] = React.useState("0");
  const [isPending, startTransition] = React.useTransition();

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return results.filter((r) => {
      if (selectedExam !== "ALL" && String(r.examId) !== selectedExam) return false;
      if (q && !r.studentName.toLowerCase().includes(q) && !r.examTitle.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [results, selectedExam, search]);

  const stats = React.useMemo(() => {
    const total = filtered.length;
    const avg = total > 0 ? Math.round((filtered.reduce((s, r) => s + r.score, 0) / total) * 10) / 10 : 0;
    const passed = filtered.filter((r) => r.score >= r.passingScore).length;
    return { total, avg, passed };
  }, [filtered]);

  const onSaveScore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    startTransition(async () => {
      const res = await updateAttemptScoreAction(editing.id, Number(scoreInput));
      if (res.ok) {
        toast.success(res.message);
        setEditing(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onToggleVisibility = (examId: number, nextShow: boolean) => {
    startTransition(async () => {
      const res = await toggleExamResultVisibilityAction(examId, nextShow);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const visibleControlExams = React.useMemo(
    () =>
      selectedExam === "ALL"
        ? exams
        : exams.filter((ex) => String(ex.id) === selectedExam),
    [exams, selectedExam],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Asesmen & Evaluasi"
        title="Hasil & Nilai Ujian CBT"
        description="Rekapitulasi nilai akhir ujian komputer peserta, ketuntasan KKM, dan penyesuaian nilai uraian."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-9 gap-1.5 rounded-lg text-xs print:hidden"
          >
            <Printer className="size-3.5" aria-hidden="true" />
            Cetak Rekap Resmi
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border/80 bg-card p-4 kobra-card">
          <div className="text-xs text-muted-foreground">Total Peserta Selesai</div>
          <div className="mt-1 font-display text-2xl font-semibold tabular-nums">
            {stats.total}
          </div>
        </div>
        <div className="rounded-xl border border-border/80 bg-card p-4 kobra-card">
          <div className="text-xs text-muted-foreground">Rata-rata Nilai</div>
          <div className="mt-1 font-display text-2xl font-semibold tabular-nums">
            {stats.avg}
          </div>
        </div>
        <div className="rounded-xl border border-border/80 bg-card p-4 kobra-card">
          <div className="text-xs text-muted-foreground">Lulus KKM</div>
          <div className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#047857] dark:text-[#34D399]">
            {stats.passed}/{stats.total}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Select value={selectedExam} onValueChange={setSelectedExam}>
          <SelectTrigger className="h-9 w-64 text-xs">
            <SelectValue placeholder="Filter ujian" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Sesi Ujian</SelectItem>
            {exams.map((ex) => (
              <SelectItem key={ex.id} value={String(ex.id)}>
                {ex.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          placeholder="Cari nama peserta..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-9 max-w-xs text-xs"
        />
      </div>

      {visibleControlExams.length > 0 && (
        <div className="rounded-xl border border-border/80 bg-card p-4 print:hidden">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-foreground">
                Kontrol Tampilan Nilai di Portal Siswa
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Tentukan apakah siswa dapat melihat skor akhir &amp; ketuntasan KKM untuk setiap sesi ujian.
              </p>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {visibleControlExams.map((ex) => (
              <div
                key={ex.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/20 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-foreground">
                    {ex.title}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {ex.showResultsToStudents
                      ? "Tampil di Portal Siswa"
                      : "Disembunyikan dari Siswa"}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={ex.showResultsToStudents ? "secondary" : "outline"}
                  disabled={isPending}
                  onClick={() =>
                    onToggleVisibility(ex.id, !ex.showResultsToStudents)
                  }
                  className="h-8 shrink-0 gap-1 px-2.5 text-xs"
                >
                  {ex.showResultsToStudents ? (
                    <>
                      <Eye className="size-3.5" aria-hidden="true" />
                      Tampil
                    </>
                  ) : (
                    <>
                      <EyeOff className="size-3.5" aria-hidden="true" />
                      Sembunyi
                    </>
                  )}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="w-12 text-xs">No</TableHead>
                <TableHead className="text-xs">Nama Peserta</TableHead>
                <TableHead className="text-xs">Tipe Peserta</TableHead>
                <TableHead className="text-xs">Ujian (Paket Soal)</TableHead>
                <TableHead className="text-xs">Waktu Selesai</TableHead>
                <TableHead className="text-xs">Skor Akhir</TableHead>
                <TableHead className="text-right text-xs print:hidden">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    Belum ada nilai hasil ujian yang tersedia.
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((row, idx) => {
                  const passed = row.score >= row.passingScore;
                  return (
                    <TableRow key={row.id}>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="font-medium">{row.studentName}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {row.participantType}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{row.examTitle}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {row.bankTitle} (KKM {row.passingScore})
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {row.finishedAt ?? "-"}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-display text-sm font-semibold tabular-nums">
                            {row.score}
                          </span>
                          <Badge
                            variant="secondary"
                            className={
                              passed
                                ? "bg-[#E6F7F0] text-[#065F46] dark:bg-[#052E16] dark:text-[#34D399]"
                                : "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                            }
                          >
                            {passed ? "TUNTAS" : "REMEDIAL"}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className="text-right print:hidden">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditing(row);
                            setScoreInput(String(row.score));
                          }}
                          className="h-8 gap-1 px-2 text-xs"
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          Koreksi
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-base">
              Revisi Nilai Peserta
            </DialogTitle>
            <DialogDescription className="text-xs">
              {editing?.studentName} ({editing?.examTitle})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSaveScore} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Skor Akhir (0 sampai 100)</Label>
              <Input
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={scoreInput}
                onChange={(e) => setScoreInput(e.target.value)}
                required
                className="h-9 font-mono text-sm"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setEditing(null)}>
                Batal
              </Button>
              <Button type="submit" size="sm" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                Simpan Nilai
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
