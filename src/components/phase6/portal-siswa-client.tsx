"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  EyeOff,
  GraduationCap,
  Loader2,
  PiggyBank,
  Play,
  QrCode,
  Send,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { submitMadingAction } from "@/actions/cms";
import { submitLmsAssignmentAction } from "@/actions/portals";
import type {
  Classroom,
  LibraryBook,
  LibraryLoan,
  LmsMaterial,
  LmsSubmission,
  MadingSubmission,
  SavingsTransaction,
  StudentBill,
  Subject,
} from "@/db/schema";
import { formatIdr, formatShortDate } from "@/lib/format";
import { DAY_NAME } from "@/lib/phase1-constants";
import { MADING_CATEGORIES } from "@/lib/phase6-helpers";
import type {
  StudentPortalExamRow,
  StudentPortalScheduleRow,
  StudentPortalSummary,
} from "@/lib/phase6-queries";
import { PageHeader } from "@/components/page-header";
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

type AttendanceRow = {
  id: number;
  date: string;
  status: string;
  source: string;
  notes: string | null;
};

type AnnouncementRow = {
  id: number;
  category: string;
  title: string;
  summary: string;
  publishedDate: string;
};

type RosterOption = {
  profileId: number;
  userId: number;
  schoolId: number;
  classroomId: number | null;
  nis: string;
  name: string;
};

const ATTENDANCE_BADGE: Record<string, string> = {
  HADIR: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  TERLAMBAT: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  IZIN: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  SAKIT: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  ALPA: "bg-destructive/15 text-destructive",
};

const EXAM_STATUS_BADGE: Record<string, string> = {
  BERLANGSUNG: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  TERJADWAL: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  SELESAI: "bg-muted text-muted-foreground",
};

const BILL_STATUS_BADGE: Record<string, string> = {
  LUNAS: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  SEBAGIAN: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  BELUM_LUNAS: "bg-destructive/10 text-destructive",
};

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function PortalSiswaClient({
  isStudentSelf,
  studentsList,
  student,
  classroom,
  subjects,
  schedules,
  materials,
  submissions,
  cbtExams,
  bills,
  savingsTransactions,
  attendances,
  libraryLoans,
  libraryBooks,
  madingList,
  announcements,
}: {
  isStudentSelf: boolean;
  studentsList: RosterOption[];
  student: StudentPortalSummary | null;
  classroom: Classroom | null;
  subjects: Subject[];
  schedules: StudentPortalScheduleRow[];
  materials: LmsMaterial[];
  submissions: LmsSubmission[];
  cbtExams: StudentPortalExamRow[];
  bills: StudentBill[];
  savingsTransactions: SavingsTransaction[];
  attendances: AttendanceRow[];
  libraryLoans: LibraryLoan[];
  libraryBooks: LibraryBook[];
  madingList: MadingSubmission[];
  announcements: AnnouncementRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();

  const [submitMat, setSubmitMat] = React.useState<LmsMaterial | null>(null);
  const [answerText, setAnswerText] = React.useState("");

  const [madingCat, setMadingCat] = React.useState<string>(MADING_CATEGORIES[0]);
  const [madingTitle, setMadingTitle] = React.useState("");
  const [madingContent, setMadingContent] = React.useState("");

  const subjMap = React.useMemo(
    () => new Map(subjects.map((s) => [s.id, s.name])),
    [subjects],
  );
  const bookMap = React.useMemo(
    () => new Map(libraryBooks.map((b) => [b.id, b.title])),
    [libraryBooks],
  );
  const subByMaterial = React.useMemo(
    () => new Map(submissions.map((s) => [s.materialId, s])),
    [submissions],
  );

  if (!student) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Pintasan Portal"
          title="Portal Siswa"
          description="Belum ada profil peserta didik yang ditautkan ke akun ini."
        />
      </div>
    );
  }

  const activeExams = cbtExams.filter(
    (ex) => ex.status === "BERLANGSUNG" && ex.attempt?.status !== "SELESAI",
  );
  const completedExams = cbtExams.filter((ex) => ex.attempt?.status === "SELESAI");
  const unpaidTotal = bills
    .filter((b) => b.status !== "LUNAS")
    .reduce((s, b) => s + Math.max(0, b.amount - b.paidAmount), 0);
  const presentCount = attendances.filter(
    (a) => a.status === "HADIR" || a.status === "TERLAMBAT",
  ).length;
  const izinSakitCount = attendances.filter(
    (a) => a.status === "IZIN" || a.status === "SAKIT",
  ).length;
  const alpaCount = attendances.filter((a) => a.status === "ALPA").length;

  const onSubmitTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitMat) return;
    startTransition(async () => {
      const res = await submitLmsAssignmentAction({
        materialId: submitMat.id,
        studentProfileId: student.profileId,
        answerText,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setSubmitMat(null);
        setAnswerText("");
        router.refresh();
      }
    });
  };

  const onSubmitMading = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await submitMadingAction({
        schoolId: student.schoolId,
        classroomLabel: classroom?.name ?? "Siswa",
        category: madingCat as (typeof MADING_CATEGORIES)[number],
        title: madingTitle,
        content: madingContent,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setMadingTitle("");
        setMadingContent("");
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-5 pb-6">
      <PageHeader
        eyebrow="Portal Khusus Siswa"
        title={`Halo, ${student.name}`}
        description={`${student.schoolName}${classroom ? ` | Kelas ${classroom.name}` : ""} | NIS ${student.nis}`}
        actions={
          studentsList.length > 0 && (
            <Select
              value={String(student.profileId)}
              onValueChange={(v) => router.push(`/area-siswa/belajar?studentId=${v}`)}
            >
              <SelectTrigger className="h-9 w-full sm:w-64">
                <SelectValue placeholder="Pilih siswa (View As)" />
              </SelectTrigger>
              <SelectContent>
                {studentsList.map((st) => (
                  <SelectItem key={st.profileId} value={String(st.profileId)}>
                    {st.name} ({st.nis})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )
        }
      />

      {/* Student Identity Summary Strip */}
      <Card className="border-border/80 bg-gradient-to-br from-card via-card to-muted/30">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 font-display text-base font-bold text-primary">
              {getInitials(student.name)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate font-display text-base font-semibold text-foreground">
                  {student.name}
                </p>
                <Badge
                  variant="secondary"
                  className="bg-emerald-500/15 text-[11px] text-emerald-700 dark:text-emerald-300"
                >
                  {student.status}
                </Badge>
                {!isStudentSelf && (
                  <Badge variant="outline" className="text-[11px]">
                    Mode Preview Admin
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                NIS <span className="font-mono text-foreground">{student.nis}</span>
                {student.nisn ? (
                  <>
                    {" "}| NISN <span className="font-mono text-foreground">{student.nisn}</span>
                  </>
                ) : null}
                {" "}| Wali: <span className="text-foreground">{student.guardianName}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <div className="flex items-center gap-1.5 rounded-lg border border-border/70 bg-background/80 px-3 py-1.5 text-xs">
              <GraduationCap className="size-3.5 text-primary" aria-hidden="true" />
              <span className="font-medium">{classroom?.name ?? "Belum masuk kelas"}</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-border/70 bg-background/80 px-3 py-1.5 text-xs">
              <PiggyBank className="size-3.5 text-emerald-600" aria-hidden="true" />
              <span className="font-medium tabular-nums">
                {formatIdr(student.savingsBalance)}
              </span>
            </div>
            <Button
              asChild
              size="sm"
              className="min-h-10 w-full gap-1.5 sm:w-auto"
            >
              <Link href="/area-siswa/absensi-qr">
                <QrCode className="size-4" aria-hidden="true" />
                QR Presensi Saya
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Active CBT Callout Strip */}
      {activeExams.length > 0 && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                <ClipboardCheck className="size-4 shrink-0" aria-hidden="true" />
                <span>{activeExams.length} Ujian CBT Sedang Berlangsung</span>
              </div>
              <p className="mt-0.5 truncate text-sm font-medium text-foreground">
                {activeExams[0].title} ({activeExams[0].subjectName} | {activeExams[0].durationMinutes} menit)
              </p>
            </div>
            {isStudentSelf ? (
              <Button
                asChild
                size="sm"
                className="h-10 shrink-0 gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
              >
                <Link href={`/area-siswa/ujian/${activeExams[0].id}`}>
                  <Play className="size-3.5" aria-hidden="true" />
                  {activeExams[0].attempt?.status === "MENGERJAKAN"
                    ? "Lanjutkan Ujian"
                    : "Masuk Ruang Ujian"}
                </Link>
              </Button>
            ) : (
              <Badge variant="outline" className="w-fit text-[11px]">
                Siswa dapat mengerjakan dari akun NIS
              </Badge>
            )}
          </div>
        </div>
      )}

      {/* 4 Responsive KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="min-w-0">
          <CardHeader className="p-3.5 pb-1.5 sm:p-4 sm:pb-2">
            <CardTitle className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
              <span className="truncate">Ujian CBT</span>
              <ClipboardCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-4 sm:pt-0">
            <p className="text-xl font-semibold tabular-nums sm:text-2xl">
              {cbtExams.length}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {activeExams.length} aktif | {completedExams.length} selesai
            </p>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="p-3.5 pb-1.5 sm:p-4 sm:pb-2">
            <CardTitle className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
              <span className="truncate">Materi &amp; Tugas</span>
              <BookOpen className="size-4 shrink-0 text-primary" aria-hidden="true" />
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-4 sm:pt-0">
            <p className="text-xl font-semibold tabular-nums sm:text-2xl">
              {materials.length}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {submissions.length} tugas dikumpulkan
            </p>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="p-3.5 pb-1.5 sm:p-4 sm:pb-2">
            <CardTitle className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
              <span className="truncate">Presensi</span>
              <CheckCircle2 className="size-4 shrink-0 text-emerald-500" aria-hidden="true" />
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-4 sm:pt-0">
            <p className="text-xl font-semibold tabular-nums sm:text-2xl">
              {presentCount}/{attendances.length}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {alpaCount} alpa | {izinSakitCount} izin/sakit
            </p>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="p-3.5 pb-1.5 sm:p-4 sm:pb-2">
            <CardTitle className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
              <span className="truncate">Sisa Tagihan</span>
              <Wallet className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3.5 pt-0 sm:p-4 sm:pt-0">
            <p className="truncate text-lg font-semibold tabular-nums sm:text-2xl">
              {formatIdr(unpaidTotal)}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {bills.filter((b) => b.status !== "LUNAS").length} tagihan berjalan
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content Tabs (Horizontally scrollable on mobile) */}
      <Tabs defaultValue="ujian" className="space-y-4">
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <TabsList className="inline-flex h-auto w-max min-w-full justify-start gap-1 p-1 sm:w-auto sm:min-w-0">
            <TabsTrigger value="ujian" className="h-9 px-3 text-xs">
              Ujian CBT ({cbtExams.length})
            </TabsTrigger>
            <TabsTrigger value="lms" className="h-9 px-3 text-xs">
              Materi &amp; Tugas ({materials.length})
            </TabsTrigger>
            <TabsTrigger value="jadwal" className="h-9 px-3 text-xs">
              Jadwal &amp; Info
            </TabsTrigger>
            <TabsTrigger value="presensi" className="h-9 px-3 text-xs">
              Presensi ({attendances.length})
            </TabsTrigger>
            <TabsTrigger value="keuangan" className="h-9 px-3 text-xs">
              Keuangan ({bills.length})
            </TabsTrigger>
            <TabsTrigger value="perpus" className="h-9 px-3 text-xs">
              Perpus &amp; Mading
            </TabsTrigger>
          </TabsList>
        </div>

        {/* ==================== TAB 1: UJIAN CBT & HASIL ==================== */}
        <TabsContent value="ujian" className="space-y-4">
          {cbtExams.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Belum ada jadwal ujian CBT untuk kelas Anda saat ini.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {cbtExams.map((ex) => {
                const attempt = ex.attempt;
                const isDone = attempt?.status === "SELESAI";
                const isInProgress = attempt?.status === "MENGERJAKAN";
                const passed =
                  attempt?.resultVisible && attempt.score !== null
                    ? attempt.score >= ex.passingScore
                    : false;

                return (
                  <Card
                    key={ex.id}
                    className="flex min-w-0 flex-col justify-between border-border/80"
                  >
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className="text-[11px]">
                            {ex.examType}
                          </Badge>
                          <Badge
                            variant="secondary"
                            className={EXAM_STATUS_BADGE[ex.status] ?? ""}
                          >
                            {ex.status}
                          </Badge>
                        </div>
                        <span className="flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                          <Clock className="size-3" aria-hidden="true" />
                          {ex.durationMinutes} mnt
                        </span>
                      </div>

                      <CardTitle className="pt-1.5 text-base leading-snug">
                        {ex.title}
                      </CardTitle>
                      <CardDescription className="text-xs">
                        {ex.subjectName} | {ex.questionCount} soal | KKM {ex.passingScore}
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="space-y-3.5">
                      <div className="rounded-lg border border-border/60 bg-muted/25 px-3 py-2 font-mono text-[11px] text-muted-foreground">
                        Jadwal: {ex.startAt} s.d. {ex.endAt}
                      </div>

                      {isDone ? (
                        attempt.resultVisible && attempt.score !== null ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3.5 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <Award
                                className="size-5 text-emerald-600 dark:text-emerald-400"
                                aria-hidden="true"
                              />
                              <div>
                                <p className="text-[11px] text-muted-foreground">
                                  Nilai Akhir
                                </p>
                                <p className="font-display text-lg font-bold tabular-nums text-foreground">
                                  {attempt.score}
                                </p>
                              </div>
                            </div>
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
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 px-3 py-2.5 text-xs text-muted-foreground">
                            <EyeOff className="size-4 shrink-0" aria-hidden="true" />
                            <span>
                              Selesai dikerjakan. Nilai belum dirilis oleh Admin/Guru.
                            </span>
                          </div>
                        )
                      ) : ex.status === "BERLANGSUNG" ? (
                        isStudentSelf ? (
                          <Button
                            asChild
                            className="h-10 w-full gap-1.5 text-xs font-medium"
                          >
                            <Link href={`/area-siswa/ujian/${ex.id}`}>
                              <Play className="size-3.5" aria-hidden="true" />
                              {isInProgress
                                ? "Lanjutkan Pengerjaan Ujian"
                                : "Kerjakan Ujian (Masukkan Token)"}
                              <ArrowRight className="ml-auto size-3.5" aria-hidden="true" />
                            </Link>
                          </Button>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Status: Siap dikerjakan siswa dengan token ujian.
                          </p>
                        )
                      ) : ex.status === "TERJADWAL" ? (
                        <p className="text-xs text-muted-foreground">
                          Menunggu pengawas membuka sesi ujian sesuai jadwal.
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          Sesi ujian telah ditutup dan belum tercatat pengerjaan.
                        </p>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* ==================== TAB 2: MATERI & TUGAS ==================== */}
        <TabsContent value="lms">
          {materials.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Belum ada materi atau tugas yang diterbitkan guru untuk kelas ini.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {materials.map((m) => {
                const mySub = subByMaterial.get(m.id);
                return (
                  <Card key={m.id} className="flex min-w-0 flex-col justify-between">
                    <CardHeader className="pb-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge
                          variant={m.materialType === "TUGAS" ? "default" : "secondary"}
                        >
                          {m.materialType}
                        </Badge>
                        {mySub && (
                          <Badge variant="outline">
                            {mySub.status}{" "}
                            {mySub.score !== null ? `(${mySub.score})` : ""}
                          </Badge>
                        )}
                      </div>
                      <CardTitle className="pt-1 text-base leading-snug">
                        {m.title}
                      </CardTitle>
                      <CardDescription className="text-xs">
                        {subjMap.get(m.subjectId) ?? "Pelajaran"}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {m.contentSummary}
                      </p>
                      {mySub?.feedback && (
                        <div className="rounded bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                          Catatan guru: {mySub.feedback}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                        {m.resourceUrl ? (
                          /^https?:\/\//i.test(m.resourceUrl.trim()) ? (
                            <Button size="sm" variant="outline" asChild className="h-9 text-xs">
                              <a
                                href={m.resourceUrl.trim()}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <ExternalLink className="mr-1 size-3.5" aria-hidden="true" />
                                Buka Materi
                              </a>
                            </Button>
                          ) : (
                            <Badge variant="outline" className="text-[11px] text-muted-foreground">
                              Tautan tidak valid
                            </Badge>
                          )
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {m.dueDate ? `Tenggat: ${m.dueDate}` : ""}
                          </span>
                        )}
                        {m.materialType === "TUGAS" &&
                          (!isStudentSelf ? (
                            <Badge variant="outline" className="text-[11px] text-muted-foreground">
                              Mode Preview (Hanya Lihat)
                            </Badge>
                          ) : mySub?.status === "DINILAI" ? (
                            <Badge variant="secondary" className="text-[11px]">
                              Sudah Dinilai (Terkunci)
                            </Badge>
                          ) : (
                            <Button
                              size="sm"
                              className="h-9 text-xs"
                              onClick={() => {
                                setSubmitMat(m);
                                setAnswerText(mySub?.answerText ?? "");
                              }}
                            >
                              {mySub ? "Ubah Jawaban" : "Kumpulkan Tugas"}
                            </Button>
                          ))}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* ==================== TAB 3: JADWAL & PENGUMUMAN ==================== */}
        <TabsContent value="jadwal">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <Card className="min-w-0 lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Calendar className="size-4 text-primary" aria-hidden="true" />
                  Jadwal Pelajaran {classroom ? `Kelas ${classroom.name}` : ""}
                </CardTitle>
                <CardDescription className="text-xs">
                  Sinkron otomatis dari jadwal aktif sekolah.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Hari</TableHead>
                        <TableHead className="text-xs">Jam</TableHead>
                        <TableHead className="text-xs">Mata Pelajaran</TableHead>
                        <TableHead className="text-xs">Guru</TableHead>
                        <TableHead className="text-xs">Ruang</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {schedules.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={5}
                            className="py-8 text-center text-sm text-muted-foreground"
                          >
                            Belum ada jadwal kelas tercatat.
                          </TableCell>
                        </TableRow>
                      ) : (
                        schedules.map((sc) => (
                          <TableRow key={sc.id}>
                            <TableCell className="text-xs font-medium">
                              {DAY_NAME[sc.dayOfWeek] ?? `Hari ${sc.dayOfWeek}`}
                            </TableCell>
                            <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                              {sc.startTime && sc.endTime
                                ? `${sc.startTime} - ${sc.endTime}`
                                : "-"}
                            </TableCell>
                            <TableCell className="text-xs font-medium">
                              {sc.subjectName}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {sc.teacherName ?? "-"}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {sc.roomName ?? "-"}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Bell className="size-4 text-primary" aria-hidden="true" />
                  Pengumuman &amp; Agenda
                </CardTitle>
                <CardDescription className="text-xs">
                  Informasi terbaru dari sekolah &amp; yayasan.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {announcements.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    Belum ada pengumuman terbaru.
                  </p>
                ) : (
                  announcements.map((post) => (
                    <div
                      key={post.id}
                      className="rounded-lg border border-border/70 bg-muted/20 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline" className="text-[10px]">
                          {post.category}
                        </Badge>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {formatShortDate(post.publishedDate)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-semibold leading-snug text-foreground">
                        {post.title}
                      </p>
                      <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-muted-foreground">
                        {post.summary}
                      </p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ==================== TAB 4: PRESENSI ==================== */}
        <TabsContent value="presensi">
          <Card className="min-w-0">
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Riwayat Kehadiran Siswa</CardTitle>
                <CardDescription className="text-xs">
                  Menampilkan hingga 30 catatan presensi terbaru dari sistem absensi sekolah.
                </CardDescription>
              </div>
              <Button asChild size="sm" className="min-h-10 w-full gap-1.5 sm:w-auto">
                <Link href="/area-siswa/absensi-qr">
                  <QrCode className="size-4" aria-hidden="true" />
                  Kartu QR Presensi Saya
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary" className={ATTENDANCE_BADGE.HADIR}>
                  Hadir/Terlambat: {presentCount}
                </Badge>
                <Badge variant="secondary" className={ATTENDANCE_BADGE.IZIN}>
                  Izin/Sakit: {izinSakitCount}
                </Badge>
                <Badge variant="secondary" className={ATTENDANCE_BADGE.ALPA}>
                  Alpa: {alpaCount}
                </Badge>
              </div>
              <div className="overflow-x-auto rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Tanggal</TableHead>
                      <TableHead className="text-xs">Status</TableHead>
                      <TableHead className="text-xs">Sumber</TableHead>
                      <TableHead className="text-xs">Keterangan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attendances.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={4}
                          className="py-8 text-center text-sm text-muted-foreground"
                        >
                          Belum ada data presensi tercatat.
                        </TableCell>
                      </TableRow>
                    ) : (
                      attendances.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell className="whitespace-nowrap font-mono text-xs">
                            {formatShortDate(a.date)}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="secondary"
                              className={ATTENDANCE_BADGE[a.status] ?? ""}
                            >
                              {a.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {a.source === "QR_DYNAMIC"
                              ? "QR Dinamis"
                              : a.source === "KIOSK_RFID"
                                ? "Kiosk RFID"
                                : a.source}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {a.notes ?? "-"}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ==================== TAB 5: KEUANGAN & TABUNGAN ==================== */}
        <TabsContent value="keuangan">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="text-base">Tagihan SPP &amp; Administrasi</CardTitle>
                <CardDescription className="text-xs">
                  Total sisa tagihan aktif: {formatIdr(unpaidTotal)}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Tagihan</TableHead>
                        <TableHead className="text-xs">Jatuh Tempo</TableHead>
                        <TableHead className="text-right text-xs">Nominal</TableHead>
                        <TableHead className="text-xs">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {bills.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={4}
                            className="py-8 text-center text-sm text-muted-foreground"
                          >
                            Tidak ada tagihan administrasi tercatat.
                          </TableCell>
                        </TableRow>
                      ) : (
                        bills.map((b) => (
                          <TableRow key={b.id}>
                            <TableCell className="text-xs">
                              <div className="font-medium">{b.title}</div>
                              <div className="text-[11px] text-muted-foreground">
                                Periode {b.periodLabel}
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                              {formatShortDate(b.dueDate)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right font-mono text-xs">
                              <div>{formatIdr(b.amount)}</div>
                              {b.paidAmount > 0 && b.paidAmount < b.amount && (
                                <div className="text-[10px] text-emerald-600">
                                  Terbayar {formatIdr(b.paidAmount)}
                                </div>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="secondary"
                                className={BILL_STATUS_BADGE[b.status] ?? ""}
                              >
                                {b.status}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="flex items-center justify-between text-base">
                  <span>Tabungan Siswa</span>
                  <span className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400">
                    {formatIdr(student.savingsBalance)}
                  </span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Mutasi setoran dan penarikan saldo tabungan terbaru.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Jenis</TableHead>
                        <TableHead className="text-right text-xs">Nominal</TableHead>
                        <TableHead className="text-right text-xs">Saldo</TableHead>
                        <TableHead className="text-xs">Catatan</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {savingsTransactions.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={4}
                            className="py-8 text-center text-sm text-muted-foreground"
                          >
                            Belum ada mutasi tabungan.
                          </TableCell>
                        </TableRow>
                      ) : (
                        savingsTransactions.map((tx) => (
                          <TableRow key={tx.id}>
                            <TableCell>
                              <Badge
                                variant="secondary"
                                className={
                                  tx.type === "SETOR"
                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                                }
                              >
                                {tx.type}
                              </Badge>
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right font-mono text-xs">
                              {tx.type === "SETOR" ? "+" : "-"}
                              {formatIdr(tx.amount)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right font-mono text-xs text-muted-foreground">
                              {formatIdr(tx.balanceAfter)}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {tx.notes ?? "-"}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ==================== TAB 6: PERPUS & MADING ==================== */}
        <TabsContent value="perpus" className="space-y-5">
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle className="text-base">
                Riwayat Peminjaman Perpustakaan ({libraryLoans.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Judul Buku</TableHead>
                      <TableHead className="text-xs">Jatuh Tempo</TableHead>
                      <TableHead className="text-xs">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {libraryLoans.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={3}
                          className="py-6 text-center text-sm text-muted-foreground"
                        >
                          Belum ada catatan peminjaman buku.
                        </TableCell>
                      </TableRow>
                    ) : (
                      libraryLoans.map((l) => (
                        <TableRow key={l.id}>
                          <TableCell className="text-xs font-medium">
                            {bookMap.get(l.bookId) ?? `Buku #${l.bookId}`}
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-mono text-xs">
                            {formatShortDate(l.dueDate)}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={l.status === "KEMBALI" ? "default" : "secondary"}
                            >
                              {l.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="text-base">Kirim Karya ke Mading</CardTitle>
                <CardDescription className="text-xs">
                  Tulisan akan ditinjau oleh admin sebelum terbit.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!isStudentSelf ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
                    Mode Preview (Hanya Lihat): Pengiriman karya mading hanya dapat dilakukan menggunakan akun siswa langsung.
                  </p>
                ) : (
                <form onSubmit={onSubmitMading} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Kategori</Label>
                    <Select value={madingCat} onValueChange={setMadingCat}>
                      <SelectTrigger className="h-10">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {MADING_CATEGORIES.map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Judul Karya</Label>
                    <Input
                      value={madingTitle}
                      onChange={(e) => setMadingTitle(e.target.value)}
                      required
                      className="h-10"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Isi Tulisan</Label>
                    <Textarea
                      rows={4}
                      value={madingContent}
                      onChange={(e) => setMadingContent(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" disabled={isPending} className="h-10 w-full">
                    {isPending ? (
                      <Loader2 className="mr-1.5 size-4 animate-spin" />
                    ) : (
                      <Send className="mr-1.5 size-4" />
                    )}
                    Kirim untuk Moderasi
                  </Button>
                </form>
                )}
              </CardContent>
            </Card>

            <div className="min-w-0 space-y-4 lg:col-span-2">
              {madingList.length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    Belum ada karya mading digital yang diterbitkan.
                  </CardContent>
                </Card>
              ) : (
                madingList.map((m) => (
                  <Card key={m.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline">{m.category}</Badge>
                        <Badge
                          variant={m.status === "APPROVED" ? "default" : "secondary"}
                        >
                          {m.status}
                        </Badge>
                      </div>
                      <CardTitle className="text-base">{m.title}</CardTitle>
                      <CardDescription className="text-xs">
                        Oleh {m.authorName} ({m.classroomLabel ?? "Siswa"})
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                        {m.content}
                      </p>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Task Submission Modal */}
      <Dialog open={Boolean(submitMat)} onOpenChange={(o) => !o && setSubmitMat(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{submitMat?.title}</DialogTitle>
            <DialogDescription>
              Kumpulkan ringkasan jawaban tugas secara daring.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmitTask} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Jawaban / Catatan Pengumpulan</Label>
              <Textarea
                rows={5}
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSubmitMat(null)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
                Kirim Jawaban
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
