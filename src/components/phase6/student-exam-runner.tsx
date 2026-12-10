"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  FileText,
  Flag,
  KeyRound,
  LayoutGrid,
  Loader2,
  Send,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import {
  reportStudentTabSwitchAction,
  saveStudentAnswerAction,
  startStudentExamAction,
  submitStudentExamAction,
} from "@/actions/student-cbt";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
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
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export type StudentExamQuestion = {
  id: number;
  questionType: "PG" | "ESSAY";
  prompt: string;
  optionA: string | null;
  optionB: string | null;
  optionC: string | null;
  optionD: string | null;
  weight: number;
  sortOrder: number;
};

type ExamMeta = {
  id: number;
  title: string;
  examType: string;
  subjectName: string;
  bankTitle: string;
  durationMinutes: number;
  passingScore: number;
  startAt: string;
  endAt: string;
  status: string;
  showResultsToStudents: boolean;
  questionCount: number;
};

type AttemptMeta = {
  id: number;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  cheatCount: number;
  answersJson: Record<string, string>;
  score: number | null;
  resultVisible: boolean;
};

function formatClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function StudentExamRunner({
  student,
  exam,
  attempt,
  questions,
  initialRemainingSeconds,
}: {
  student: { name: string; nis: string; classroomName: string };
  exam: ExamMeta;
  attempt: AttemptMeta | null;
  questions: StudentExamQuestion[];
  initialRemainingSeconds: number;
}) {
  const router = useRouter();
  const [tokenInput, setTokenInput] = React.useState("");
  const [isStarting, startStartTransition] = React.useTransition();

  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [answers, setAnswers] = React.useState<Record<string, string>>(
    attempt?.answersJson ?? {},
  );
  const [flagged, setFlagged] = React.useState<Record<number, boolean>>({});
  const [saveState, setSaveState] = React.useState<"idle" | "saving" | "saved" | "error">("idle");
  const [cheatCount, setCheatCount] = React.useState(attempt?.cheatCount ?? 0);
  const [remainingSec, setRemainingSec] = React.useState(initialRemainingSeconds);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [localFinished, setLocalFinished] = React.useState<{
    showResult: boolean;
    score: number | null;
    passingScore: number | null;
    hasEssay: boolean;
  } | null>(null);

  const answersRef = React.useRef(answers);
  React.useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const lastPersistedRef = React.useRef<Record<string, string>>(
    attempt?.answersJson ?? {},
  );
  const essayTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTabAlertRef = React.useRef(0);
  const autoSubmittedRef = React.useRef(false);

  React.useEffect(() => {
    const initialAnswers = attempt?.answersJson ?? {};
    setAnswers(initialAnswers);
    answersRef.current = initialAnswers;
    lastPersistedRef.current = initialAnswers;
    setCheatCount(attempt?.cheatCount ?? 0);
    setRemainingSec(initialRemainingSeconds);
    setSaveState("idle");
    autoSubmittedRef.current = false;
  }, [attempt?.id, attempt?.status, attempt?.answersJson, attempt?.cheatCount, initialRemainingSeconds]);

  React.useEffect(() => {
    setSaveState((prev) => (prev === "saving" ? prev : "idle"));
  }, [currentIndex]);

  const isActiveSession =
    attempt !== null &&
    attempt.status === "MENGERJAKAN" &&
    localFinished === null &&
    exam.status === "BERLANGSUNG";

  const handleFinalSubmit = React.useCallback(
    async (isAuto = false) => {
      if (!attempt || isSubmitting) return;
      setIsSubmitting(true);
      setConfirmOpen(false);
      try {
        const res = await submitStudentExamAction({
          attemptId: attempt.id,
          answersSnapshot: answersRef.current,
        });
        if (!res.ok) {
          toast.error(res.message);
          setIsSubmitting(false);
          return;
        }
        toast.success(isAuto ? "Waktu habis. Ujian dikumpulkan otomatis." : res.message);
        setLocalFinished({
          showResult: Boolean(res.showResult),
          score: res.score ?? null,
          passingScore: res.passingScore ?? null,
          hasEssay: Boolean(res.hasEssay),
        });
        router.refresh();
      } catch {
        toast.error("Gagal mengumpulkan ujian. Periksa koneksi Anda lalu coba lagi.");
        setIsSubmitting(false);
      }
    },
    [attempt, isSubmitting, router],
  );

  // Live countdown timer
  React.useEffect(() => {
    if (!isActiveSession) return;
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void handleFinalSubmit(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isActiveSession, handleFinalSubmit]);

  // Anti-cheat tab switch detection
  React.useEffect(() => {
    if (!isActiveSession || !attempt) return;
    const onVisibility = () => {
      if (!document.hidden) return;
      const now = Date.now();
      if (now - lastTabAlertRef.current < 4000) return;
      lastTabAlertRef.current = now;
      void reportStudentTabSwitchAction({
        attemptId: attempt.id,
        reason: "Berpindah tab/aplikasi saat ujian",
      }).then((res) => {
        if (res.ok && typeof res.cheatCount === "number") {
          setCheatCount(res.cheatCount);
        }
      });
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [isActiveSession, attempt]);

  React.useEffect(() => {
    return () => {
      if (essayTimerRef.current) clearTimeout(essayTimerRef.current);
    };
  }, []);

  const persistAnswer = React.useCallback(
    async (questionId: number, value: string) => {
      if (!attempt) return;
      setSaveState("saving");
      const res = await saveStudentAnswerAction({
        attemptId: attempt.id,
        questionId,
        answer: value,
      });
      if (res.ok) {
        lastPersistedRef.current = {
          ...lastPersistedRef.current,
          [String(questionId)]: value,
        };
        setSaveState("saved");
        return;
      }
      setSaveState("error");
      if (res.expired && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void handleFinalSubmit(true);
        return;
      }
      toast.error(res.message);
    },
    [attempt, handleFinalSubmit],
  );

  const onSelectPgOption = (questionId: number, optionKey: "A" | "B" | "C" | "D") => {
    setAnswers((prev) => ({ ...prev, [String(questionId)]: optionKey }));
    void persistAnswer(questionId, optionKey);
  };

  const onChangeEssay = (questionId: number, text: string) => {
    setAnswers((prev) => ({ ...prev, [String(questionId)]: text }));
    if (essayTimerRef.current) clearTimeout(essayTimerRef.current);
    setSaveState("saving");
    essayTimerRef.current = setTimeout(() => {
      void persistAnswer(questionId, text);
    }, 700);
  };

  const onStartExam = (e: React.FormEvent) => {
    e.preventDefault();
    startStartTransition(async () => {
      const res = await startStudentExamAction({
        examId: exam.id,
        token: tokenInput,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      router.refresh();
    });
  };

  // ==================== STATE C: SELESAI ====================
  if (localFinished || attempt?.status === "SELESAI") {
    const showResult = localFinished
      ? localFinished.showResult
      : Boolean(attempt?.resultVisible);
    const finalScore = localFinished ? localFinished.score : (attempt?.score ?? null);
    const kkm = localFinished?.passingScore ?? exam.passingScore;
    const passed = finalScore !== null ? finalScore >= kkm : false;

    return (
      <div className="mx-auto max-w-2xl space-y-5 py-2 sm:py-4">
        <div className="flex items-center justify-between gap-2">
          <Button asChild variant="ghost" size="sm" className="h-9 px-2 text-xs">
            <Link href="/area-siswa/belajar">
              <ArrowLeft className="mr-1.5 size-4" aria-hidden="true" />
              Portal Siswa
            </Link>
          </Button>
          <Badge variant="outline" className="font-mono text-xs">
            NIS {student.nis}
          </Badge>
        </div>

        <Card className="overflow-hidden border-border/80">
          <CardHeader className="border-b border-border/60 bg-muted/30">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="size-5" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wider">
                Ujian Telah Dikumpulkan
              </span>
            </div>
            <CardTitle className="pt-1 font-display text-xl">{exam.title}</CardTitle>
            <CardDescription className="text-xs">
              {exam.subjectName} ({exam.examType}) | Peserta: {student.name} ({student.classroomName})
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5 pt-6">
            {showResult && finalScore !== null ? (
              <div className="rounded-xl border border-border bg-muted/20 p-5 text-center">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Nilai Akhir Ujian
                </p>
                <p className="mt-2 font-display text-5xl font-bold tabular-nums text-foreground">
                  {finalScore}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <Badge
                    variant="secondary"
                    className={
                      passed
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                    }
                  >
                    {passed ? "TUNTAS KKM" : "PERLU REMEDIAL"}
                  </Badge>
                  <Badge variant="outline" className="font-mono text-xs">
                    KKM {kkm}
                  </Badge>
                </div>
                {localFinished?.hasEssay && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Paket ini memiliki soal uraian. Nilai akhir dapat disesuaikan oleh guru setelah koreksi uraian selesai.
                  </p>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center">
                <EyeOff className="size-8 text-muted-foreground" aria-hidden="true" />
                <h3 className="mt-3 text-sm font-semibold text-foreground">
                  Nilai Belum Dirilis
                </h3>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
                  Seluruh jawaban Anda sudah tersimpan aman di server sekolah. Nilai akan muncul otomatis di Portal Siswa setelah Admin atau Guru mengizinkan perilisan hasil ujian.
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button asChild className="h-11 w-full sm:w-auto">
                <Link href="/area-siswa/belajar">Kembali ke Portal Siswa</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ==================== STATE A: GERBANG TOKEN ====================
  if (!attempt) {
    const canStart = exam.status === "BERLANGSUNG" && exam.questionCount > 0;

    return (
      <div className="mx-auto max-w-xl space-y-5 py-2 sm:py-4">
        <Button asChild variant="ghost" size="sm" className="h-9 px-2 text-xs">
          <Link href="/area-siswa/belajar">
            <ArrowLeft className="mr-1.5 size-4" aria-hidden="true" />
            Kembali ke Portal Siswa
          </Link>
        </Button>

        <Card className="border-border/80">
          <CardHeader className="space-y-2 border-b border-border/60 bg-muted/20">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{exam.examType}</Badge>
              <Badge
                variant="outline"
                className={
                  exam.status === "BERLANGSUNG"
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : ""
                }
              >
                {exam.status}
              </Badge>
            </div>
            <CardTitle className="font-display text-xl leading-snug">
              {exam.title}
            </CardTitle>
            <CardDescription className="text-xs">
              {exam.subjectName} | Paket: {exam.bankTitle}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5 pt-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
                <p className="text-[11px] text-muted-foreground">Durasi</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums">
                  {exam.durationMinutes} Menit
                </p>
              </div>
              <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
                <p className="text-[11px] text-muted-foreground">Jumlah Soal</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums">
                  {exam.questionCount} Butir
                </p>
              </div>
              <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
                <p className="text-[11px] text-muted-foreground">KKM</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums">
                  {exam.passingScore}
                </p>
              </div>
              <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
                <p className="text-[11px] text-muted-foreground">Peserta</p>
                <p className="mt-0.5 truncate text-xs font-semibold">
                  {student.nis}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3.5 text-xs leading-relaxed text-muted-foreground">
              <p className="font-semibold text-foreground">Tata Tertib Ujian CBT</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                <li>Jawaban tersimpan otomatis ke server setiap kali dipilih.</li>
                <li>Jangan berpindah tab atau menutup layar selama ujian berlangsung; aktivitas berpindah tab tercatat di ruang pengawas.</li>
                <li>Ujian akan dikumpulkan otomatis apabila waktu hitung mundur mencapai 00:00.</li>
              </ul>
            </div>

            {canStart ? (
              <form onSubmit={onStartExam} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="cbt-token" className="text-xs font-medium">
                    Masukkan Token Ujian dari Pengawas / Guru
                  </Label>
                  <div className="relative">
                    <KeyRound
                      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      id="cbt-token"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
                      placeholder="Contoh: ABC123"
                      autoComplete="off"
                      required
                      maxLength={24}
                      className="h-11 pl-9 font-mono text-base uppercase tracking-widest"
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  disabled={isStarting || tokenInput.trim().length < 2}
                  className="h-11 w-full text-sm font-medium"
                >
                  {isStarting && <Loader2 className="mr-2 size-4 animate-spin" />}
                  Verifikasi Token &amp; Mulai Ujian
                </Button>
              </form>
            ) : (
              <div className="rounded-lg border border-border bg-muted/30 p-4 text-center text-xs text-muted-foreground">
                {exam.questionCount === 0
                  ? "Soal untuk ujian ini belum tersedia. Hubungi guru pengampu."
                  : exam.status === "TERJADWAL"
                    ? `Ujian masih terjadwal (${exam.startAt}). Tunggu hingga pengawas membuka sesi ujian.`
                    : "Sesi ujian ini telah ditutup oleh pengawas."}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // ==================== STATE B: SEDANG MENGERJAKAN ====================
  if (exam.status !== "BERLANGSUNG") {
    return (
      <div className="mx-auto max-w-lg py-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sesi Ujian Telah Ditutup</CardTitle>
            <CardDescription className="text-xs">
              Pengawas telah menutup sesi {exam.title}. Klik tombol di bawah untuk mengakhiri dan menyimpan jawaban terakhir Anda.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleFinalSubmit(false)}
              className="h-11 flex-1"
            >
              {isSubmitting && <Loader2 className="mr-2 size-4 animate-spin" />}
              Kumpulkan Jawaban Sekarang
            </Button>
            <Button asChild variant="outline" className="h-11">
              <Link href="/area-siswa/belajar">Kembali</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="mx-auto max-w-lg py-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daftar Soal Kosong</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <p>Belum ada butir soal aktif pada paket ujian ini.</p>
            <Button asChild variant="outline" size="sm">
              <Link href="/area-siswa/belajar">Kembali ke Portal Siswa</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const safeIdx = Math.min(currentIndex, questions.length - 1);
  const currentQ = questions[safeIdx];
  const currentAnswer = answers[String(currentQ.id)] ?? "";
  const answeredCount = questions.filter((q) => {
    const v = answers[String(q.id)];
    return typeof v === "string" && v.trim().length > 0;
  }).length;
  const unansweredCount = questions.length - answeredCount;
  const isCriticalTime = remainingSec <= 60;
  const isWarningTime = remainingSec <= 300 && !isCriticalTime;

  const rawPgOptions: Array<{ key: "A" | "B" | "C" | "D"; text: string | null }> = [
    { key: "A", text: currentQ.optionA },
    { key: "B", text: currentQ.optionB },
    { key: "C", text: currentQ.optionC },
    { key: "D", text: currentQ.optionD },
  ];
  const pgOptions = rawPgOptions.filter((o) => Boolean(o.text && o.text.trim().length > 0));

  const renderPaletteButtons = (closeAfter = false) => (
    <div className="grid grid-cols-5 gap-2">
      {questions.map((q, idx) => {
        const isCurrent = idx === safeIdx;
        const isAnswered = Boolean(answers[String(q.id)]?.trim());
        const isFlagged = Boolean(flagged[q.id]);
        return (
          <button
            key={q.id}
            type="button"
            onClick={() => {
              setCurrentIndex(idx);
              if (closeAfter) setPaletteOpen(false);
            }}
            className={cn(
              "flex h-10 w-full items-center justify-center rounded-lg border text-xs font-semibold tabular-nums transition-colors",
              isCurrent
                ? "border-primary bg-primary text-primary-foreground shadow-xs"
                : isFlagged
                  ? "border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                  : isAnswered
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                    : "border-border bg-background text-muted-foreground hover:bg-muted",
            )}
            aria-label={`Soal nomor ${idx + 1}`}
          >
            {idx + 1}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-4 pb-8">
      {/* Sticky Exam Status Bar */}
      <div className="sticky top-14 md:top-[72px] z-20 -mx-4 border-b border-border/80 bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-sm font-semibold text-foreground sm:text-base">
              {exam.title}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {exam.subjectName} | {student.name} ({student.nis})
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div
              className={cn(
                "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold tabular-nums sm:text-sm",
                isCriticalTime
                  ? "border-destructive/50 bg-destructive/10 text-destructive"
                  : isWarningTime
                    ? "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    : "border-border bg-muted/40 text-foreground",
              )}
              aria-live="polite"
            >
              <Clock className="size-3.5 shrink-0" aria-hidden="true" />
              {formatClock(remainingSec)}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPaletteOpen(true)}
              className="h-9 gap-1.5 px-2.5 text-xs lg:hidden"
            >
              <LayoutGrid className="size-3.5" aria-hidden="true" />
              <span>
                {answeredCount}/{questions.length}
              </span>
            </Button>
          </div>
        </div>
      </div>

      {cheatCount > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>
            Peringatan pengawasan: tercatat {cheatCount}x berpindah tab/layar. Tetap fokus pada halaman ujian.
          </span>
        </div>
      )}

      {/* Main Split: Question Area + Desktop Palette */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_272px]">
        <Card className="min-w-0 border-border/80">
          <CardHeader className="border-b border-border/60 pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge className="font-mono text-xs">
                  Soal {safeIdx + 1} / {questions.length}
                </Badge>
                <Badge variant="outline" className="text-[11px]">
                  {currentQ.questionType === "PG" ? "Pilihan Ganda" : "Uraian"}
                </Badge>
                <span className="text-[11px] text-muted-foreground">
                  Bobot {currentQ.weight}
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                {saveState === "saving" && (
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                    Menyimpan...
                  </span>
                )}
                {saveState === "saved" && (
                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <Check className="size-3" aria-hidden="true" />
                    Tersimpan
                  </span>
                )}
                {saveState === "error" && (
                  <span className="flex items-center gap-1 text-destructive">
                    <ShieldAlert className="size-3" aria-hidden="true" />
                    Gagal simpan
                  </span>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-5 pt-5">
            <div className="whitespace-pre-line text-sm leading-relaxed text-foreground sm:text-base">
              {currentQ.prompt}
            </div>

            {currentQ.questionType === "PG" ? (
              <div className="space-y-2.5" role="radiogroup" aria-label={`Pilihan soal ${safeIdx + 1}`}>
                {pgOptions.map((opt) => {
                  const selected = currentAnswer.toUpperCase() === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onSelectPgOption(currentQ.id, opt.key)}
                      className={cn(
                        "flex min-h-[52px] w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-all",
                        selected
                          ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary"
                          : "border-border bg-card text-foreground hover:border-primary/40 hover:bg-muted/40",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold",
                          selected
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {opt.key}
                      </span>
                      <span className="flex-1 whitespace-pre-line text-sm leading-relaxed">
                        {opt.text}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor={`essay-${currentQ.id}`} className="flex items-center gap-1.5 text-xs">
                  <FileText className="size-3.5" aria-hidden="true" />
                  Jawaban Uraian Anda
                </Label>
                <Textarea
                  id={`essay-${currentQ.id}`}
                  rows={6}
                  value={currentAnswer}
                  onChange={(e) => onChangeEssay(currentQ.id, e.target.value)}
                  onBlur={() => {
                    if (essayTimerRef.current) {
                      clearTimeout(essayTimerRef.current);
                      essayTimerRef.current = null;
                    }
                    if (
                      currentAnswer.trim() &&
                      (lastPersistedRef.current[String(currentQ.id)] ?? "") !== currentAnswer
                    ) {
                      void persistAnswer(currentQ.id, currentAnswer);
                    }
                  }}
                  placeholder="Tulis jawaban uraian Anda secara jelas dan ringkas di sini..."
                  className="text-sm leading-relaxed"
                />
              </div>
            )}

            {/* Question Navigation Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4">
              <Button
                type="button"
                variant="outline"
                disabled={safeIdx === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="h-10 gap-1.5 text-xs sm:text-sm"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
                Sebelumnya
              </Button>

              <Button
                type="button"
                variant={flagged[currentQ.id] ? "secondary" : "ghost"}
                onClick={() =>
                  setFlagged((prev) => ({
                    ...prev,
                    [currentQ.id]: !prev[currentQ.id],
                  }))
                }
                className="h-10 gap-1.5 text-xs"
              >
                <Flag className="size-3.5" aria-hidden="true" />
                {flagged[currentQ.id] ? "Ditandai Ragu" : "Tandai Ragu"}
              </Button>

              {safeIdx < questions.length - 1 ? (
                <Button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))
                  }
                  className="h-10 gap-1.5 text-xs sm:text-sm"
                >
                  Berikutnya
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  disabled={isSubmitting}
                  className="h-10 gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700 sm:text-sm"
                >
                  <Send className="size-3.5" aria-hidden="true" />
                  Kumpulkan Ujian
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Desktop Sidebar Palette */}
        <Card className="hidden h-fit min-w-0 border-border/80 lg:block">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Navigasi Soal</CardTitle>
            <CardDescription className="text-xs">
              Terjawab {answeredCount} dari {questions.length} soal
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {renderPaletteButtons(false)}

            <div className="grid grid-cols-2 gap-2 border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-emerald-500/60" />
                Dijawab
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-amber-500/60" />
                Ragu-ragu
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-primary" />
                Aktif
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm border border-border bg-background" />
                Kosong
              </div>
            </div>

            <Button
              type="button"
              onClick={() => setConfirmOpen(true)}
              disabled={isSubmitting}
              className="h-10 w-full gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
            >
              <Send className="size-3.5" aria-hidden="true" />
              Selesai &amp; Kumpulkan
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Mobile Question Palette Modal */}
      <Dialog open={paletteOpen} onOpenChange={setPaletteOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">Daftar Nomor Soal</DialogTitle>
            <DialogDescription className="text-xs">
              Terjawab {answeredCount} dari {questions.length} soal. Ketuk nomor untuk berpindah.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[55vh] overflow-y-auto py-1">
            {renderPaletteButtons(true)}
          </div>
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                setPaletteOpen(false);
                setConfirmOpen(true);
              }}
              className="h-10 w-full gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
            >
              <Send className="size-3.5" aria-hidden="true" />
              Selesai &amp; Kumpulkan Ujian
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Final Submit Confirmation Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">Kumpulkan Ujian Sekarang?</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Anda telah menjawab <strong>{answeredCount}</strong> dari{" "}
              <strong>{questions.length}</strong> soal.
              {unansweredCount > 0
                ? ` Masih ada ${unansweredCount} soal yang belum diisi.`
                : " Seluruh soal sudah terisi."}{" "}
              Setelah dikumpulkan, jawaban tidak dapat diubah lagi.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={isSubmitting}
              className="h-10 text-xs"
            >
              Periksa Kembali
            </Button>
            <Button
              type="button"
              onClick={() => void handleFinalSubmit(false)}
              disabled={isSubmitting}
              className="h-10 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
            >
              {isSubmitting && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Ya, Kumpulkan Sekarang
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
