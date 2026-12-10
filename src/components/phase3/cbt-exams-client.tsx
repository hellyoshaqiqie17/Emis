"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Play, Plus, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createCbtExamAction,
  deleteCbtExamAction,
  toggleExamResultVisibilityAction,
  updateCbtExamStatusAction,
} from "@/actions/assessment";
import type {
  CbtExam,
  CbtQuestionBank,
  Classroom,
  School,
} from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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

export type ExamRow = CbtExam & {
  schoolName: string;
  bankTitle: string;
  bankCode: string;
  classroomName: string;
  attemptCount: number;
};

const STATUS_STYLE: Record<string, string> = {
  BERLANGSUNG:
    "bg-[#E6F7F0] text-[#065F46] dark:bg-[#052E16] dark:text-[#34D399]",
  TERJADWAL: "bg-[#F0F9FF] text-[#0369A1] dark:bg-[#0C4A6E] dark:text-[#7DD3FC]",
  SELESAI: "bg-muted text-muted-foreground",
  DRAFT: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
};

export function CbtExamsClient({
  exams,
  banks,
  schools,
  classrooms,
}: {
  exams: ExamRow[];
  banks: Pick<CbtQuestionBank, "id" | "schoolId" | "title" | "code">[];
  schools: Pick<School, "id" | "name" | "level">[];
  classrooms: Pick<Classroom, "id" | "schoolId" | "name">[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();

  const [schoolId, setSchoolId] = React.useState(schools[0] ? String(schools[0].id) : "");
  const schoolBanks = React.useMemo(
    () => banks.filter((b) => String(b.schoolId) === schoolId),
    [banks, schoolId],
  );
  const schoolClasses = React.useMemo(
    () => classrooms.filter((c) => String(c.schoolId) === schoolId),
    [classrooms, schoolId],
  );

  const [bankId, setBankId] = React.useState(schoolBanks[0] ? String(schoolBanks[0].id) : "");
  const [classroomId, setClassroomId] = React.useState("ALL");
  const [title, setTitle] = React.useState("");
  const [examType, setExamType] = React.useState<"HARIAN" | "UTS" | "UAS" | "TRYOUT" | "SELEKSI">("UTS");
  const [token, setToken] = React.useState("");
  const [durationMinutes, setDurationMinutes] = React.useState("60");
  const [passingScore, setPassingScore] = React.useState("75");
  const [startAt, setStartAt] = React.useState("2026-12-01 07:30");
  const [endAt, setEndAt] = React.useState("2026-12-01 10:00");
  const [showResultsToStudents, setShowResultsToStudents] = React.useState(false);

  React.useEffect(() => {
    setBankId(schoolBanks[0] ? String(schoolBanks[0].id) : "");
    setClassroomId("ALL");
  }, [schoolBanks, schoolId]);

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createCbtExamAction({
        schoolId: Number(schoolId),
        bankId: Number(bankId),
        classroomId: classroomId === "ALL" ? null : Number(classroomId),
        title,
        examType,
        token: token.trim() || undefined,
        durationMinutes: Number(durationMinutes) || 60,
        passingScore: Number(passingScore) || 75,
        startAt,
        endAt,
        showResultsToStudents,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setOpen(false);
      setTitle("");
      setToken("");
      setShowResultsToStudents(false);
      router.refresh();
    });
  };

  const onToggleResults = (id: number, nextShow: boolean) => {
    startTransition(async () => {
      const res = await toggleExamResultVisibilityAction(id, nextShow);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onStatusChange = (
    id: number,
    status: "DRAFT" | "TERJADWAL" | "BERLANGSUNG" | "SELESAI",
  ) => {
    startTransition(async () => {
      const res = await updateCbtExamStatusAction(id, status);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteCbtExamAction(id);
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
        title="Manajemen Ujian Massal"
        description="Atur jadwal pelaksanaan ujian CBT, target rombel kelas, durasi, KKM, serta token akses peserta."
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => setOpen(true)}
            className="h-9 gap-1.5 rounded-lg text-xs"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Setup Ujian Baru
          </Button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="w-12 text-xs">No</TableHead>
                <TableHead className="text-xs">Informasi Ujian &amp; Soal</TableHead>
                <TableHead className="text-xs">Target Kelas</TableHead>
                <TableHead className="text-xs">Rentang Akses &amp; Durasi</TableHead>
                <TableHead className="text-xs">Token / KKM</TableHead>
                <TableHead className="text-xs">Status &amp; Nilai Siswa</TableHead>
                <TableHead className="text-right text-xs">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {exams.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    Belum ada jadwal ujian CBT yang dibuat.
                  </TableCell>
                </TableRow>
              ) : (
                exams.map((row, idx) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {idx + 1}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-foreground">{row.title}</div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {row.bankCode} - {row.bankTitle} ({row.attemptCount} peserta)
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div>{row.classroomName}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {row.schoolName}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-muted-foreground">
                      <div>{row.startAt}</div>
                      <div>s.d. {row.endAt} ({row.durationMinutes} mnt)</div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      <Badge variant="outline" className="font-mono">
                        {row.token}
                      </Badge>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        KKM {row.passingScore}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <Badge
                          variant="secondary"
                          className={STATUS_STYLE[row.status] ?? ""}
                        >
                          {row.status}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground">
                          {row.showResultsToStudents
                            ? "Nilai: Tampil di Siswa"
                            : "Nilai: Disembunyikan"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                        <Button
                          type="button"
                          variant={row.showResultsToStudents ? "secondary" : "outline"}
                          size="sm"
                          disabled={isPending}
                          onClick={() =>
                            onToggleResults(row.id, !row.showResultsToStudents)
                          }
                          title={
                            row.showResultsToStudents
                              ? "Sembunyikan nilai dari Portal Siswa"
                              : "Tampilkan nilai ke Portal Siswa"
                          }
                          className="h-8 gap-1 px-2 text-xs"
                        >
                          {row.showResultsToStudents ? (
                            <>
                              <Eye className="size-3" aria-hidden="true" />
                              Rilis ON
                            </>
                          ) : (
                            <>
                              <EyeOff className="size-3" aria-hidden="true" />
                              Rilis OFF
                            </>
                          )}
                        </Button>
                        {row.status !== "BERLANGSUNG" && row.status !== "SELESAI" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPending}
                            onClick={() => onStatusChange(row.id, "BERLANGSUNG")}
                            className="h-8 gap-1 px-2 text-xs"
                          >
                            <Play className="size-3" aria-hidden="true" />
                            Mulai
                          </Button>
                        )}
                        {row.status === "BERLANGSUNG" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isPending}
                            onClick={() => onStatusChange(row.id, "SELESAI")}
                            className="h-8 gap-1 px-2 text-xs"
                          >
                            <Square className="size-3" aria-hidden="true" />
                            Tutup
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={isPending}
                          onClick={() => onDelete(row.id)}
                          aria-label="Hapus jadwal ujian"
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-base">
              Setup Ujian Baru
            </DialogTitle>
            <DialogDescription className="text-xs">
              Kosongkan kolom token untuk membuat token akses acak secara otomatis.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onCreate} className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Unit Lembaga</Label>
                <Select value={schoolId} onValueChange={setSchoolId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Pilih unit" />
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
                <Label className="text-xs">Jenis Ujian</Label>
                <Select
                  value={examType}
                  onValueChange={(v) =>
                    setExamType(v as "HARIAN" | "UTS" | "UAS" | "TRYOUT" | "SELEKSI")
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="HARIAN">Ulangan Harian</SelectItem>
                    <SelectItem value="UTS">Penilaian Tengah Semester (UTS)</SelectItem>
                    <SelectItem value="UAS">Penilaian Akhir Semester (UAS)</SelectItem>
                    <SelectItem value="TRYOUT">Tryout</SelectItem>
                    <SelectItem value="SELEKSI">Ujian Seleksi</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Paket Bank Soal</Label>
              <Select value={bankId} onValueChange={setBankId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Pilih bank soal" />
                </SelectTrigger>
                <SelectContent>
                  {schoolBanks.map((b) => (
                    <SelectItem key={b.id} value={String(b.id)}>
                      {b.code} - {b.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Judul Sesi Ujian</Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="UTS Semester Ganjil"
                  required
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Target Kelas</Label>
                <Select value={classroomId} onValueChange={setClassroomId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Semua Kelas (Lintas Rombel)</SelectItem>
                    {schoolClasses.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Durasi (Menit)</Label>
                <Input
                  type="number"
                  min={5}
                  max={360}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">KKM Lulus</Label>
                <Input
                  type="number"
                  min={10}
                  max={100}
                  value={passingScore}
                  onChange={(e) => setPassingScore(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Token (Opsional)</Label>
                <Input
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Otomatis"
                  maxLength={12}
                  className="h-9 font-mono text-xs uppercase"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Waktu Mulai</Label>
                <Input
                  value={startAt}
                  onChange={(e) => setStartAt(e.target.value)}
                  placeholder="2026-12-01 07:30"
                  required
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Waktu Selesai</Label>
                <Input
                  value={endAt}
                  onChange={(e) => setEndAt(e.target.value)}
                  placeholder="2026-12-01 10:00"
                  required
                  className="h-9 font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-lg border border-border/70 bg-muted/20 p-3">
              <Checkbox
                id="show-results-checkbox"
                checked={showResultsToStudents}
                onCheckedChange={(checked) =>
                  setShowResultsToStudents(checked === true)
                }
                className="mt-0.5"
              />
              <Label
                htmlFor="show-results-checkbox"
                className="cursor-pointer text-xs leading-relaxed font-normal text-muted-foreground"
              >
                <span className="block font-medium text-foreground">
                  Tampilkan hasil nilai ke Portal Siswa setelah selesai
                </span>
                Jika tidak dicentang, siswa hanya melihat status selesai sampai Admin/Guru merilis nilai.
              </Label>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" size="sm" disabled={isPending || !bankId}>
                {isPending && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                Simpan Jadwal
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
