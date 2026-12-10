"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { BookOpenCheck, Loader2, Plus, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createCbtQuestionAction,
  createQuestionBankAction,
  deleteCbtQuestionAction,
  deleteQuestionBankAction,
  toggleQuestionBankAction,
} from "@/actions/assessment";
import type { CbtQuestion, CbtQuestionBank, School, Subject } from "@/db/schema";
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
import { Textarea } from "@/components/ui/textarea";

export type BankRow = CbtQuestionBank & {
  schoolName: string;
  subjectName: string;
  teacherName: string;
  questionCount: number;
};

export function CbtBanksClient({
  banks,
  questions,
  schools,
  subjects,
}: {
  banks: BankRow[];
  questions: CbtQuestion[];
  schools: Pick<School, "id" | "name" | "level">[];
  subjects: Pick<Subject, "id" | "name" | "schoolId">[];
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [activeBank, setActiveBank] = React.useState<BankRow | null>(null);
  const [search, setSearch] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const [schoolId, setSchoolId] = React.useState(schools[0] ? String(schools[0].id) : "");
  const availableSubjects = React.useMemo(
    () => subjects.filter((s) => String(s.schoolId) === schoolId),
    [subjects, schoolId],
  );
  const [subjectId, setSubjectId] = React.useState(
    availableSubjects[0] ? String(availableSubjects[0].id) : "",
  );
  const [code, setCode] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [gradeLevel, setGradeLevel] = React.useState("10");
  const [description, setDescription] = React.useState("");

  // Question editor form state
  const [qType, setQType] = React.useState<"PG" | "ESSAY">("PG");
  const [prompt, setPrompt] = React.useState("");
  const [optionA, setOptionA] = React.useState("");
  const [optionB, setOptionB] = React.useState("");
  const [optionC, setOptionC] = React.useState("");
  const [optionD, setOptionD] = React.useState("");
  const [correctAnswer, setCorrectAnswer] = React.useState<"A" | "B" | "C" | "D">("A");
  const [weight, setWeight] = React.useState("10");

  React.useEffect(() => {
    const first = availableSubjects[0];
    setSubjectId(first ? String(first.id) : "");
  }, [availableSubjects]);

  const filteredBanks = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return banks;
    return banks.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.subjectName.toLowerCase().includes(q),
    );
  }, [banks, search]);

  const activeQuestions = React.useMemo(
    () => (activeBank ? questions.filter((q) => q.bankId === activeBank.id) : []),
    [questions, activeBank],
  );

  const onCreateBank = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createQuestionBankAction({
        schoolId: Number(schoolId),
        subjectId: Number(subjectId),
        code,
        title,
        gradeLevel,
        description,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setCreateOpen(false);
      setCode("");
      setTitle("");
      setDescription("");
      router.refresh();
    });
  };

  const onAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBank) return;
    startTransition(async () => {
      const res = await createCbtQuestionAction({
        bankId: activeBank.id,
        questionType: qType,
        prompt,
        optionA,
        optionB,
        optionC,
        optionD,
        correctAnswer: qType === "ESSAY" ? "ESSAY" : correctAnswer,
        weight: Number(weight) || 10,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setPrompt("");
      setOptionA("");
      setOptionB("");
      setOptionC("");
      setOptionD("");
      router.refresh();
    });
  };

  const onToggle = (id: number) => {
    startTransition(async () => {
      const res = await toggleQuestionBankAction(id);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onDeleteBank = (id: number) => {
    startTransition(async () => {
      const res = await deleteQuestionBankAction(id);
      if (res.ok) {
        toast.success(res.message);
        if (activeBank?.id === id) setActiveBank(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onDeleteQuestion = (id: number) => {
    startTransition(async () => {
      const res = await deleteCbtQuestionAction(id);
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
        title="Pantau Bank Soal"
        description="Kelola paket bank soal per mata pelajaran, jenjang kelas, serta butir soal ujian CBT."
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => setCreateOpen(true)}
            className="h-9 gap-1.5 rounded-lg text-xs"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Buat Bank Soal
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input
          placeholder="Cari kode paket, judul, atau mapel..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-9 max-w-xs text-xs"
        />
        <span className="text-xs text-muted-foreground">
          {filteredBanks.length} paket soal tersedia
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="w-12 text-xs">No</TableHead>
                <TableHead className="text-xs">Informasi Paket Soal</TableHead>
                <TableHead className="text-xs">Mata Pelajaran</TableHead>
                <TableHead className="text-xs">Guru Pembuat</TableHead>
                <TableHead className="text-xs">Status</TableHead>
                <TableHead className="text-right text-xs">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredBanks.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    Belum ada paket bank soal yang tercatat.
                  </TableCell>
                </TableRow>
              ) : (
                filteredBanks.map((row, idx) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {idx + 1}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-foreground">{row.title}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                        <span className="font-mono">{row.code}</span>
                        <span>Tingkat {row.gradeLevel}</span>
                        <span>{row.schoolName}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {row.questionCount} butir soal
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">{row.subjectName}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {row.teacherName}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={
                          row.isActive
                            ? "bg-[#E6F7F0] text-[#065F46] dark:bg-[#052E16] dark:text-[#34D399]"
                            : "bg-muted text-muted-foreground"
                        }
                      >
                        {row.isActive ? "AKTIF" : "NONAKTIF"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setActiveBank(row)}
                          className="h-8 gap-1 px-2.5 text-xs"
                        >
                          <BookOpenCheck className="size-3.5" aria-hidden="true" />
                          Kelola Soal
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={isPending}
                          onClick={() => onToggle(row.id)}
                          aria-label={row.isActive ? "Nonaktifkan" : "Aktifkan"}
                        >
                          <Power className="size-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={isPending}
                          onClick={() => onDeleteBank(row.id)}
                          aria-label="Hapus bank soal"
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

      {/* Create Bank Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-base">
              Buat Paket Bank Soal
            </DialogTitle>
            <DialogDescription className="text-xs">
              Paket soal akan tersedia untuk dijadwalkan menjadi sesi ujian CBT.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onCreateBank} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label className="text-xs">Unit Lembaga</Label>
              <Select value={schoolId} onValueChange={setSchoolId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Pilih lembaga" />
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
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Mata Pelajaran</Label>
                <Select value={subjectId} onValueChange={setSubjectId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Pilih mapel" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableSubjects.map((sub) => (
                      <SelectItem key={sub.id} value={String(sub.id)}>
                        {sub.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Tingkat Kelas</Label>
                <Input
                  value={gradeLevel}
                  onChange={(e) => setGradeLevel(e.target.value)}
                  placeholder="Contoh: 10 atau 7"
                  required
                  className="h-9 text-xs"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Kode Paket</Label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="MTK-UTS-10"
                  required
                  className="h-9 font-mono text-xs uppercase"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">Judul Paket Soal</Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Evaluasi Tengah Semester"
                  required
                  className="h-9 text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Keterangan (Opsional)</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="text-xs"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCreateOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" size="sm" disabled={isPending || !subjectId}>
                {isPending && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                Simpan Paket
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Question Editor Dialog */}
      <Dialog
        open={Boolean(activeBank)}
        onOpenChange={(open) => {
          if (!open) setActiveBank(null);
        }}
      >
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-base">
              Kelola Butir Soal: {activeBank?.title}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {activeBank?.code} ({activeBank?.subjectName}) · Total {activeQuestions.length} butir soal
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={onAddQuestion}
            className="space-y-3 rounded-xl border border-border/80 bg-muted/30 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                Tambah Butir Soal Baru
              </span>
              <div className="flex items-center gap-2">
                <Select value={qType} onValueChange={(v) => setQType(v as "PG" | "ESSAY")}>
                  <SelectTrigger className="h-8 w-36 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PG">Pilihan Ganda</SelectItem>
                    <SelectItem value="ESSAY">Uraian / Essay</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  className="h-8 w-20 text-xs"
                  aria-label="Bobot nilai"
                />
              </div>
            </div>

            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Tuliskan pertanyaan soal..."
              rows={2}
              required
              className="bg-card text-xs"
            />

            {qType === "PG" && (
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  value={optionA}
                  onChange={(e) => setOptionA(e.target.value)}
                  placeholder="Pilihan A"
                  required
                  className="h-8 bg-card text-xs"
                />
                <Input
                  value={optionB}
                  onChange={(e) => setOptionB(e.target.value)}
                  placeholder="Pilihan B"
                  required
                  className="h-8 bg-card text-xs"
                />
                <Input
                  value={optionC}
                  onChange={(e) => setOptionC(e.target.value)}
                  placeholder="Pilihan C (opsional)"
                  className="h-8 bg-card text-xs"
                />
                <Input
                  value={optionD}
                  onChange={(e) => setOptionD(e.target.value)}
                  placeholder="Pilihan D (opsional)"
                  className="h-8 bg-card text-xs"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              {qType === "PG" ? (
                <div className="flex items-center gap-2">
                  <Label className="text-xs">Kunci Jawaban:</Label>
                  <Select
                    value={correctAnswer}
                    onValueChange={(v) => setCorrectAnswer(v as "A" | "B" | "C" | "D")}
                  >
                    <SelectTrigger className="h-8 w-20 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="A">A</SelectItem>
                      <SelectItem value="B">B</SelectItem>
                      <SelectItem value="C">C</SelectItem>
                      <SelectItem value="D">D</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <span className="text-[11px] text-muted-foreground">
                  Penilaian manual pada rekap hasil ujian.
                </span>
              )}
              <Button type="submit" size="sm" disabled={isPending} className="h-8 gap-1 text-xs">
                {isPending && <Loader2 className="size-3.5 animate-spin" />}
                <Plus className="size-3.5" aria-hidden="true" />
                Tambah Soal
              </Button>
            </div>
          </form>

          <div className="space-y-2">
            {activeQuestions.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Belum ada butir soal pada paket ini.
              </p>
            ) : (
              activeQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-border/70 bg-card p-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        #{idx + 1} · {q.questionType}
                      </Badge>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        Bobot {q.weight} | Kunci: {q.correctAnswer}
                      </span>
                    </div>
                    <p className="font-medium text-foreground">{q.prompt}</p>
                    {q.questionType === "PG" && (
                      <div className="grid gap-x-4 text-[11px] text-muted-foreground sm:grid-cols-2">
                        <span>A. {q.optionA}</span>
                        <span>B. {q.optionB}</span>
                        {q.optionC && <span>C. {q.optionC}</span>}
                        {q.optionD && <span>D. {q.optionD}</span>}
                      </div>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={isPending}
                    onClick={() => onDeleteQuestion(q.id)}
                    aria-label="Hapus butir soal"
                    className="shrink-0 text-destructive hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
