"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  BarChart3,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  StopCircle,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  createQrSessionAction,
  rotateQrSessionSecretAction,
  updateQrSessionStatusAction,
} from "@/actions/qr-attendance";
import { formatShortDate } from "@/lib/format";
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
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { KioskClient, type RecentScan } from "@/components/phase1/kiosk-client";
import {
  ManualAttendanceClient,
  type AttendanceRow,
  type AttendanceUserOption,
} from "@/components/phase1/manual-attendance-client";
import { TeacherQrScannerPanel } from "@/components/phase1/teacher-qr-scanner-panel";

export type QrSessionListItem = {
  id: number;
  schoolId: number;
  schoolName: string;
  classroomId: number | null;
  classroomName: string | null;
  creatorName: string;
  date: string;
  sessionCode: string;
  title: string;
  mode: string;
  rotationSeconds: number;
  lateAfterTime: string | null;
  enforceSchedule: boolean;
  preventMultiAccountDevice: boolean;
  requireGps: boolean;
  status: string;
};

type SchoolOption = {
  id: number;
  name: string;
  openTime: string;
};

type ClassroomOption = {
  id: number;
  schoolId: number;
  name: string;
  gradeLevel: string;
};

type SignedWindow = {
  slot: number;
  token: string;
  pin: string;
  validFromMs: number;
  expiresAtMs: number;
};

type ScanFeedRow = {
  id: number;
  userName: string;
  userRole: string;
  nis: string | null;
  classroomName: string | null;
  scanType: string;
  attendanceStatus: string;
  resultCode: string;
  distanceMeters: number | null;
  message: string | null;
  scannedAtIso: string;
  timeWib: string;
};

type LiveTokenPayload = {
  ok: boolean;
  message?: string;
  serverNowMs: number;
  isToday: boolean;
  session: {
    id: number;
    schoolId: number;
    schoolName: string;
    classroomId: number | null;
    classroomName: string | null;
    date: string;
    sessionCode: string;
    title: string;
    mode: string;
    rotationSeconds: number;
    lateAfterTime: string | null;
    enforceSchedule: boolean;
    preventMultiAccountDevice: boolean;
    requireGps: boolean;
    status: string;
  };
  rotating: {
    serverNowMs: number;
    rotationSeconds: number;
    current: SignedWindow;
    next: SignedWindow;
  } | null;
  stats: {
    totalOk: number;
    hadir: number;
    terlambat: number;
    pulang: number;
    rejected: number;
  };
  recentScans: ScanFeedRow[];
};

const MODE_LABEL: Record<string, string> = {
  AUTO: "Otomatis (Masuk / Pulang)",
  MASUK: "Khusus Masuk",
  PULANG: "Khusus Pulang",
};

const RESULT_LABEL: Record<string, string> = {
  OK: "Berhasil",
  EXPIRED_QR: "QR Kedaluwarsa",
  INVALID_SIG: "Token Tidak Valid",
  WRONG_DATE: "Beda Tanggal",
  WRONG_CLASS: "Beda Kelas",
  SHARED_DEVICE: "Perangkat Terkunci",
  OUT_OF_RADIUS: "Luar Radius GPS",
  DUPLICATE: "Duplikat",
};

export function QrAttendanceControlClient({
  todayIso,
  schools,
  classrooms,
  initialSessions,
  recentRfidScans = [],
  quickRfids = [],
  manualItems = [],
  manualUsers = [],
}: {
  todayIso: string;
  schools: SchoolOption[];
  classrooms: ClassroomOption[];
  initialSessions: QrSessionListItem[];
  recentRfidScans?: RecentScan[];
  quickRfids?: Array<{ name: string; rfid: string; role: string }>;
  manualItems?: AttendanceRow[];
  manualUsers?: AttendanceUserOption[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [workspaceTab, setWorkspaceTab] = React.useState<
    "scan-student" | "projector" | "rfid" | "manual"
  >("scan-student");

  const defaultSelectedId = React.useMemo(() => {
    const activeToday = initialSessions.find(
      (s) => s.date === todayIso && s.status === "ACTIVE",
    );
    const anyToday = initialSessions.find((s) => s.date === todayIso);
    return activeToday?.id ?? anyToday?.id ?? initialSessions[0]?.id ?? null;
  }, [initialSessions, todayIso]);

  const [selectedSessionId, setSelectedSessionId] = React.useState<number | null>(
    defaultSelectedId,
  );
  const [liveData, setLiveData] = React.useState<LiveTokenPayload | null>(null);
  const [loadingLive, setLoadingLive] = React.useState(false);
  const [clockOffsetMs, setClockOffsetMs] = React.useState(0);
  const [tickNowMs, setTickNowMs] = React.useState(() => Date.now());
  const [qrDataUrl, setQrDataUrl] = React.useState<string>("");
  const [showPin, setShowPin] = React.useState(false);
  const [fullscreen, setFullscreen] = React.useState(false);

  // Create session dialog state
  const [openCreate, setOpenCreate] = React.useState(false);
  const [formSchoolId, setFormSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [formClassroomId, setFormClassroomId] = React.useState("ALL");
  const [formMode, setFormMode] = React.useState<"AUTO" | "MASUK" | "PULANG">("AUTO");
  const [formTitle, setFormTitle] = React.useState("");
  const [formLateAfter, setFormLateAfter] = React.useState("");
  const [formEnforceSchedule, setFormEnforceSchedule] = React.useState(false);
  const [formPreventSharedDevice, setFormPreventSharedDevice] = React.useState(true);
  const [formRequireGps, setFormRequireGps] = React.useState(false);

  const filteredClassrooms = React.useMemo(
    () => classrooms.filter((c) => String(c.schoolId) === formSchoolId),
    [classrooms, formSchoolId],
  );

  // Keep selected session synced if initialSessions updates after create
  React.useEffect(() => {
    if (
      selectedSessionId !== null &&
      initialSessions.some((s) => s.id === selectedSessionId)
    ) {
      return;
    }
    setSelectedSessionId(defaultSelectedId);
  }, [defaultSelectedId, initialSessions, selectedSessionId]);

  const lastFetchedSlotRef = React.useRef<number | null>(null);

  const fetchSessionLive = React.useCallback(async (sessionId: number, silent = false) => {
    if (!silent) setLoadingLive(true);
    try {
      const res = await fetch(`/api/qr-attendance/token?sessionId=${sessionId}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as LiveTokenPayload;
      if (!res.ok || !json.ok) {
        if (!silent) toast.error(json.message ?? "Gagal memuat sesi QR.");
        return;
      }
      setClockOffsetMs(json.serverNowMs - Date.now());
      setLiveData(json);
      lastFetchedSlotRef.current = json.rotating?.current.slot ?? null;
    } catch {
      if (!silent) toast.error("Gagal menghubungi server untuk menyegarkan token QR.");
    } finally {
      if (!silent) setLoadingLive(false);
    }
  }, []);

  // Load initial live data when selected session changes + poll every 5s when Projector tab is open
  React.useEffect(() => {
    if (workspaceTab !== "projector" || !selectedSessionId) {
      if (!selectedSessionId) {
        setLiveData(null);
        setQrDataUrl("");
      }
      return;
    }
    let cancelled = false;
    void fetchSessionLive(selectedSessionId, false);
    const poll = window.setInterval(() => {
      if (!cancelled) {
        void fetchSessionLive(selectedSessionId, true);
      }
    }, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(poll);
    };
  }, [workspaceTab, selectedSessionId, fetchSessionLive]);

  // Smooth 200ms server-synced clock ticker for exact 10s countdown & instant slot handoff
  React.useEffect(() => {
    const t = window.setInterval(() => {
      setTickNowMs(Date.now());
    }, 200);
    return () => window.clearInterval(t);
  }, []);

  // Close fullscreen on Escape
  React.useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const syncedNowMs = tickNowMs + clockOffsetMs;

  const activeWindow: SignedWindow | null = React.useMemo(() => {
    if (!liveData?.rotating) return null;
    const { current, next } = liveData.rotating;
    if (syncedNowMs >= next.validFromMs && syncedNowMs < next.expiresAtMs) {
      return next;
    }
    if (syncedNowMs < current.expiresAtMs) {
      return current;
    }
    // If client just crossed next.expiresAtMs while polling catches up, show next transiently
    return next;
  }, [liveData, syncedNowMs]);

  // Trigger an immediate refresh when we transition into `next` so we always stay 1 slot ahead
  React.useEffect(() => {
    if (!selectedSessionId || !activeWindow || !liveData?.rotating) return;
    if (
      activeWindow.slot !== lastFetchedSlotRef.current &&
      liveData.session.status === "ACTIVE"
    ) {
      lastFetchedSlotRef.current = activeWindow.slot;
      void fetchSessionLive(selectedSessionId, true);
    }
  }, [activeWindow, fetchSessionLive, liveData, selectedSessionId]);

  const rotationSeconds = liveData?.session.rotationSeconds ?? 10;
  const remainingMs = activeWindow
    ? Math.max(0, activeWindow.expiresAtMs - syncedNowMs)
    : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progressPct = Math.max(
    0,
    Math.min(100, (remainingMs / (rotationSeconds * 1000)) * 100),
  );

  // Render local high-contrast QR SVG/PNG DataURL whenever token rotates
  const activeToken = activeWindow?.token ?? "";
  React.useEffect(() => {
    let active = true;
    if (!activeToken) {
      setQrDataUrl("");
      return;
    }
    void QRCode.toDataURL(activeToken, {
      width: 420,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#09090b",
        light: "#ffffff",
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [activeToken]);

  const onCreateSession = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createQrSessionAction({
        schoolId: Number(formSchoolId),
        classroomId: formClassroomId === "ALL" ? null : Number(formClassroomId),
        mode: formMode,
        title: formTitle,
        lateAfterTime: formLateAfter,
        enforceSchedule: formEnforceSchedule,
        preventMultiAccountDevice: formPreventSharedDevice,
        requireGps: formRequireGps,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setOpenCreate(false);
      setFormTitle("");
      if (res.data?.sessionId) {
        setSelectedSessionId(res.data.sessionId);
      }
      router.refresh();
    });
  };

  const onRotateSecret = () => {
    if (!selectedSessionId) return;
    startTransition(async () => {
      const res = await rotateQrSessionSecretAction(selectedSessionId);
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      await fetchSessionLive(selectedSessionId, true);
      router.refresh();
    });
  };

  const onChangeStatus = (nextStatus: "ACTIVE" | "PAUSED" | "CLOSED") => {
    if (!selectedSessionId) return;
    startTransition(async () => {
      const res = await updateQrSessionStatusAction(selectedSessionId, nextStatus);
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      await fetchSessionLive(selectedSessionId, true);
      router.refresh();
    });
  };

  const activeSession = liveData?.session ?? null;
  const stats = liveData?.stats ?? {
    totalOk: 0,
    hadir: 0,
    terlambat: 0,
    pulang: 0,
    rejected: 0,
  };
  const recentScans = liveData?.recentScans ?? [];

  const todaySessions = initialSessions.filter((s) => s.date === todayIso);
  const pastSessions = initialSessions.filter((s) => s.date !== todayIso);

  const liveClockWib = React.useMemo(
    () =>
      new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(new Date(syncedNowMs)),
    [syncedNowMs],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="MANAJEMEN KBM · ABSENSI TERPADU"
        title="Absensi Siswa"
        description="Satu halaman terpadu untuk Scan QR Siswa, QR dari Guru (10 detik), Tap Kartu RFID USB, dan Input Manual."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild className="min-h-10">
              <Link href="/laporan/absensi">
                <BarChart3 className="mr-1.5 size-4" />
                Rekap Bulanan / Semester
              </Link>
            </Button>
            {workspaceTab === "projector" && (
              <Button
                size="sm"
                className="min-h-10"
                onClick={() => setOpenCreate(true)}
                disabled={schools.length === 0}
              >
                <Plus className="mr-1.5 size-4" />
                Generate QR Hari Ini
              </Button>
            )}
          </div>
        }
      />

      <Tabs
        value={workspaceTab}
        onValueChange={(v) =>
          setWorkspaceTab(v as "scan-student" | "projector" | "rfid" | "manual")
        }
      >
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 p-1 sm:grid-cols-4">
          <TabsTrigger value="scan-student" className="min-h-10 gap-1.5 text-xs sm:text-sm">
            <Camera className="size-4 shrink-0" />
            <span className="truncate">Scan QR Siswa</span>
          </TabsTrigger>
          <TabsTrigger value="projector" className="min-h-10 gap-1.5 text-xs sm:text-sm">
            <QrCode className="size-4 shrink-0" />
            <span className="truncate">QR dari Guru</span>
          </TabsTrigger>
          <TabsTrigger value="rfid" className="min-h-10 gap-1.5 text-xs sm:text-sm">
            <CreditCard className="size-4 shrink-0" />
            <span className="truncate">Tap Kartu RFID</span>
          </TabsTrigger>
          <TabsTrigger value="manual" className="min-h-10 gap-1.5 text-xs sm:text-sm">
            <ClipboardList className="size-4 shrink-0" />
            <span className="truncate">Input Manual</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="scan-student" className="mt-5">
          <TeacherQrScannerPanel
            todayIso={todayIso}
            schools={schools}
            classrooms={classrooms}
            active={workspaceTab === "scan-student"}
          />
        </TabsContent>

        <TabsContent value="rfid" className="mt-5">
          <KioskClient
            recentScans={recentRfidScans}
            quickRfids={quickRfids}
            embedded
            active={workspaceTab === "rfid"}
          />
        </TabsContent>

        <TabsContent value="manual" className="mt-5">
          <ManualAttendanceClient
            items={manualItems}
            users={manualUsers}
            embedded
          />
        </TabsContent>

        <TabsContent value="projector" className="mt-5 space-y-6">

      {/* Fullscreen Projector Presentation Overlay */}
      {fullscreen && activeSession && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mode Proyektor QR Absensi"
          className="fixed inset-0 z-50 flex flex-col items-center justify-between overflow-y-auto bg-background p-6 sm:p-10"
        >
          <div className="flex w-full max-w-4xl items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                SMART EMIS · PRESENSI QR DINAMIS
              </p>
              <h2 className="truncate text-xl font-bold sm:text-2xl">
                {activeSession.title}
              </h2>
              <p className="text-sm text-muted-foreground">
                {activeSession.schoolName} ·{" "}
                {activeSession.classroomName
                  ? `Kelas ${activeSession.classroomName}`
                  : "Semua Kelas"}{" "}
                · {formatShortDate(activeSession.date)}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 shrink-0"
              onClick={() => setFullscreen(false)}
            >
              <Minimize2 className="mr-1.5 size-4" />
              Keluar Layar Penuh
            </Button>
          </div>

          <div className="my-6 flex flex-col items-center gap-5">
            {activeSession.status === "ACTIVE" && liveData?.isToday && qrDataUrl ? (
              <>
                <div className="rounded-2xl border-2 border-border bg-white p-5 shadow-lg">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrDataUrl}
                    alt="QR Code Presensi Dinamis"
                    className="aspect-square w-[min(76vw,380px)] select-none"
                    draggable={false}
                  />
                </div>
                <div className="w-full max-w-sm space-y-2 text-center">
                  <div className="flex items-center justify-between text-sm font-medium">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Clock className="size-4 text-primary" />
                      {liveClockWib} WIB
                    </span>
                    <span className="font-mono text-base font-bold text-primary">
                      Ganti dalam {remainingSec} dtk
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-200 ease-linear"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  {showPin && activeWindow && (
                    <div className="pt-2">
                      <p className="text-xs text-muted-foreground">
                        Kode Cadangan 10 Detik:
                      </p>
                      <p className="font-mono text-3xl font-bold tracking-[0.28em]">
                        {activeWindow.pin}
                      </p>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-border p-10 text-center">
                <p className="text-base font-semibold">
                  Sesi QR saat ini tidak aktif ({activeSession.status}).
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
            <Badge variant="secondary" className="px-3 py-1.5 text-sm">
              <CheckCircle2 className="mr-1.5 size-4 text-emerald-600" />
              Hadir: {stats.hadir}
            </Badge>
            <Badge variant="secondary" className="px-3 py-1.5 text-sm">
              <Clock className="mr-1.5 size-4 text-amber-600" />
              Terlambat: {stats.terlambat}
            </Badge>
            <Badge variant="secondary" className="px-3 py-1.5 text-sm">
              <Users className="mr-1.5 size-4 text-sky-600" />
              Pulang: {stats.pulang}
            </Badge>
            <span className="text-xs text-muted-foreground">
              Scan dari HP Siswa di menu Portal Siswa → Scan QR Absensi
            </span>
          </div>
        </div>
      )}

      {/* Main Responsive Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,410px)_minmax(0,1fr)]">
        {/* LEFT COLUMN: Active Rotating QR Stage */}
        <Card className="min-w-0">
          <CardHeader className="space-y-1 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <QrCode className="size-4 text-primary" />
                Layar QR Aktif
              </CardTitle>
              {activeSession && (
                <Badge
                  variant={
                    activeSession.status === "ACTIVE" && liveData?.isToday
                      ? "default"
                      : "secondary"
                  }
                  className={
                    activeSession.status === "ACTIVE" && liveData?.isToday
                      ? "bg-emerald-600 text-white hover:bg-emerald-600"
                      : ""
                  }
                >
                  {activeSession.status === "ACTIVE" && !liveData?.isToday
                    ? "KEDALUWARSA (HARI LALU)"
                    : activeSession.status}
                </Badge>
              )}
            </div>
            <CardDescription className="text-xs">
              {activeSession
                ? `${activeSession.schoolName} · ${
                    activeSession.classroomName
                      ? `Kelas ${activeSession.classroomName}`
                      : "Semua Siswa Lembaga"
                  } · ${formatShortDate(activeSession.date)}`
                : `Belum ada sesi QR terpilih untuk hari ini (${formatShortDate(todayIso)}).`}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {!selectedSessionId ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border px-5 py-10 text-center">
                <QrCode className="mb-3 size-10 text-muted-foreground/60" />
                <p className="text-sm font-medium">
                  Belum Ada Sesi QR Absensi Hari Ini
                </p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  Klik tombol di bawah untuk membuat kunci QR harian unik yang otomatis berganti tiap 10 detik.
                </p>
                <Button
                  className="mt-4 min-h-11"
                  onClick={() => setOpenCreate(true)}
                  disabled={schools.length === 0}
                >
                  <Plus className="mr-1.5 size-4" />
                  Generate QR Hari Ini
                </Button>
              </div>
            ) : loadingLive && !liveData ? (
              <div className="flex h-72 items-center justify-center">
                <Loader2 className="size-7 animate-spin text-muted-foreground" />
              </div>
            ) : activeSession ? (
              <>
                <div className="flex flex-col items-center">
                  {activeSession.status === "ACTIVE" && liveData?.isToday && qrDataUrl ? (
                    <div className="rounded-2xl border border-border bg-white p-4 shadow-sm">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={qrDataUrl}
                        alt="QR Code Presensi Dinamis"
                        className="aspect-square w-[min(72vw,280px)] select-none"
                        draggable={false}
                      />
                    </div>
                  ) : (
                    <div className="flex aspect-square w-[min(72vw,280px)] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/40 p-6 text-center">
                      <ShieldAlert className="mb-2 size-8 text-amber-500" />
                      <p className="text-sm font-semibold">
                        {!liveData?.isToday
                          ? "Sesi Tanggal Sebelumnya"
                          : activeSession.status === "PAUSED"
                            ? "Sesi Sedang Dijeda"
                            : "Sesi Sudah Ditutup"}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {!liveData?.isToday
                          ? "Setiap hari membutuhkan sesi QR baru. Klik Generate QR Hari Ini."
                          : activeSession.status === "PAUSED"
                            ? "Aktifkan kembali agar siswa bisa melakukan scan."
                            : "Buat sesi baru jika ingin membuka absensi lagi."}
                      </p>
                    </div>
                  )}
                </div>

                {/* 10-Second Rotation Countdown Bar */}
                {activeSession.status === "ACTIVE" && liveData?.isToday && (
                  <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
                        <Clock className="size-3.5 text-primary" />
                        {liveClockWib} WIB
                      </span>
                      <span className="font-mono text-sm font-bold text-primary">
                        Rotasi: {remainingSec} dtk
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-[width] duration-200 ease-linear"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground">
                      <span className="font-mono">{activeSession.sessionCode}</span>
                      <span>Anti-Screenshot Aktif</span>
                    </div>
                  </div>
                )}

                {/* Optional 6-Digit Rotating Backup PIN */}
                {activeSession.status === "ACTIVE" && liveData?.isToday && activeWindow && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-xs font-medium">Kode 6-Digit Cadangan (10 dtk)</p>
                      {showPin ? (
                        <p className="font-mono text-lg font-bold tracking-[0.22em] text-primary">
                          {activeWindow.pin}
                        </p>
                      ) : (
                        <p className="text-[11px] text-muted-foreground">
                          Untuk siswa yang kamera HP-nya terkendala
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-10 shrink-0"
                      onClick={() => setShowPin((v) => !v)}
                    >
                      {showPin ? (
                        <>
                          <EyeOff className="mr-1.5 size-4" />
                          Sembunyikan
                        </>
                      ) : (
                        <>
                          <Eye className="mr-1.5 size-4" />
                          Tampilkan
                        </>
                      )}
                    </Button>
                  </div>
                )}

                {/* Security Policy Badges */}
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <Badge variant="outline">
                    {MODE_LABEL[activeSession.mode] ?? activeSession.mode}
                  </Badge>
                  {activeSession.lateAfterTime && (
                    <Badge variant="outline">
                      Terlambat &gt; {activeSession.lateAfterTime} WIB
                    </Badge>
                  )}
                  {activeSession.preventMultiAccountDevice && (
                    <Badge variant="outline" className="gap-1">
                      <Smartphone className="size-3" />
                      1 HP = 1 Siswa
                    </Badge>
                  )}
                  {activeSession.requireGps && (
                    <Badge variant="outline" className="gap-1">
                      <MapPin className="size-3" />
                      Validasi GPS
                    </Badge>
                  )}
                </div>

                {/* Action Controls */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Button
                    type="button"
                    variant="default"
                    className="col-span-2 min-h-11"
                    disabled={activeSession.status !== "ACTIVE" || !liveData?.isToday}
                    onClick={() => setFullscreen(true)}
                  >
                    <Maximize2 className="mr-1.5 size-4" />
                    Mode Proyektor / Layar Penuh
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-10"
                    disabled={isPending || !liveData?.isToday || activeSession.status === "CLOSED"}
                    onClick={onRotateSecret}
                  >
                    <KeyRound className="mr-1.5 size-4" />
                    Putar Secret
                  </Button>

                  {activeSession.status === "ACTIVE" ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-10"
                      disabled={isPending}
                      onClick={() => onChangeStatus("PAUSED")}
                    >
                      <Pause className="mr-1.5 size-4" />
                      Jeda Sesi
                    </Button>
                  ) : activeSession.status === "PAUSED" && liveData?.isToday ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-10"
                      disabled={isPending}
                      onClick={() => onChangeStatus("ACTIVE")}
                    >
                      <Play className="mr-1.5 size-4" />
                      Aktifkan
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-10"
                      disabled
                    >
                      Ditutup
                    </Button>
                  )}

                  {activeSession.status !== "CLOSED" && (
                    <Button
                      type="button"
                      variant="destructive"
                      className="col-span-2 min-h-10"
                      disabled={isPending}
                      onClick={() => onChangeStatus("CLOSED")}
                    >
                      <StopCircle className="mr-1.5 size-4" />
                      Tutup Sesi QR
                    </Button>
                  )}
                </div>
              </>
            ) : null}
          </CardContent>
        </Card>

        {/* RIGHT COLUMN: Stats + Live Scan Feed + Session Selector */}
        <div className="min-w-0 space-y-6">
          {/* Live Counter Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card className="min-w-0">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Hadir Tepat</p>
                <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                  {stats.hadir}
                </p>
              </CardContent>
            </Card>
            <Card className="min-w-0">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Terlambat</p>
                <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
                  {stats.terlambat}
                </p>
              </CardContent>
            </Card>
            <Card className="min-w-0">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Scan Pulang</p>
                <p className="mt-1 text-2xl font-bold text-sky-600 dark:text-sky-400">
                  {stats.pulang}
                </p>
              </CardContent>
            </Card>
            <Card className="min-w-0">
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Ditolak / Fraud</p>
                <p className="mt-1 text-2xl font-bold text-destructive">
                  {stats.rejected}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Live Scan Audit Table */}
          <Card className="min-w-0">
            <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
              <div className="min-w-0">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="size-4 text-primary" />
                  Log Scan Real-Time
                </CardTitle>
                <CardDescription className="text-xs">
                  Otomatis diperbarui setiap 5 detik termasuk percobaan scan QR kedaluwarsa atau lintas perangkat.
                </CardDescription>
              </div>
              {selectedSessionId && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-10 shrink-0"
                  aria-label="Segarkan Log"
                  onClick={() => void fetchSessionLive(selectedSessionId, false)}
                >
                  <RefreshCw className={`size-4 ${loadingLive ? "animate-spin" : ""}`} />
                </Button>
              )}
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Waktu</TableHead>
                      <TableHead className="text-xs">Siswa</TableHead>
                      <TableHead className="text-xs">Tipe</TableHead>
                      <TableHead className="text-xs">Status</TableHead>
                      <TableHead className="text-xs">Keterangan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentScans.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="py-8 text-center text-sm text-muted-foreground"
                        >
                          Belum ada siswa yang memindai QR pada sesi ini.
                        </TableCell>
                      </TableRow>
                    ) : (
                      recentScans.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell className="whitespace-nowrap font-mono text-xs">
                            {row.timeWib}
                          </TableCell>
                          <TableCell className="min-w-[140px]">
                            <p className="text-xs font-medium">{row.userName}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {row.classroomName ? `Kelas ${row.classroomName}` : row.userRole}
                              {row.nis ? ` · NIS ${row.nis}` : ""}
                            </p>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs">
                            <Badge variant="outline">{row.scanType}</Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {row.resultCode === "OK" ? (
                              <Badge
                                variant="secondary"
                                className={
                                  row.attendanceStatus === "TERLAMBAT"
                                    ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                                    : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                }
                              >
                                {row.attendanceStatus}
                              </Badge>
                            ) : (
                              <Badge
                                variant="secondary"
                                className="bg-destructive/15 text-destructive"
                              >
                                {RESULT_LABEL[row.resultCode] ?? row.resultCode}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="max-w-[240px] truncate text-xs text-muted-foreground">
                            {row.message ?? "-"}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          {/* Session Switcher */}
          <Card className="min-w-0">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Daftar Sesi QR ({todaySessions.length} Hari Ini)
              </CardTitle>
              <CardDescription className="text-xs">
                Setiap hari memiliki kunci QR berbeda. Pilih sesi untuk menampilkan layar QR atau memeriksa log.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {initialSessions.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  Belum pernah ada sesi QR dibuat.
                </p>
              ) : (
                <div className="space-y-2">
                  {[...todaySessions, ...pastSessions.slice(0, 8)].map((s) => {
                    const isSelected = s.id === selectedSessionId;
                    const isTodayItem = s.date === todayIso;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedSessionId(s.id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors ${
                          isSelected
                            ? "border-primary bg-primary/5"
                            : "border-border hover:bg-muted/40"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-medium">
                              {s.title}
                            </span>
                            {!isTodayItem && (
                              <Badge variant="outline" className="text-[10px]">
                                {formatShortDate(s.date)}
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {s.schoolName} ·{" "}
                            {s.classroomName ? `Kelas ${s.classroomName}` : "Semua Kelas"} ·{" "}
                            <span className="font-mono">{s.sessionCode}</span>
                          </p>
                        </div>
                        <Badge
                          variant={
                            s.status === "ACTIVE" && isTodayItem ? "default" : "secondary"
                          }
                          className="shrink-0 text-[11px]"
                        >
                          {s.status === "ACTIVE" && !isTodayItem ? "ARSIP" : s.status}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
        </TabsContent>
      </Tabs>

      {/* Create Daily QR Session Dialog */}
      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Generate Sesi QR Absensi Harian</DialogTitle>
            <DialogDescription>
              Membuat kunci kriptografi unik khusus hari ini ({formatShortDate(todayIso)}). QR Code otomatis berganti setiap 10 detik.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={onCreateSession} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="qr-school">Unit Lembaga</Label>
              <Select
                value={formSchoolId}
                onValueChange={(v) => {
                  setFormSchoolId(v);
                  setFormClassroomId("ALL");
                }}
              >
                <SelectTrigger id="qr-school" className="min-h-10">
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="qr-class">Target Kelas</Label>
                <Select value={formClassroomId} onValueChange={setFormClassroomId}>
                  <SelectTrigger id="qr-class" className="min-h-10">
                    <SelectValue placeholder="Semua siswa" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Semua Siswa (1 Lembaga)</SelectItem>
                    {filteredClassrooms.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        Kelas {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="qr-mode">Mode Presensi</Label>
                <Select
                  value={formMode}
                  onValueChange={(v) => setFormMode(v as "AUTO" | "MASUK" | "PULANG")}
                >
                  <SelectTrigger id="qr-mode" className="min-h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AUTO">Otomatis (Masuk / Pulang)</SelectItem>
                    <SelectItem value="MASUK">Khusus Absen Masuk</SelectItem>
                    <SelectItem value="PULANG">Khusus Absen Pulang</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="qr-title">Nama Sesi (Opsional)</Label>
                <Input
                  id="qr-title"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Mis. Apel Pagi / Jam Ke-1"
                  maxLength={120}
                  className="min-h-10"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qr-late">Batas Tepat Waktu WIB (Opsional)</Label>
                <Input
                  id="qr-late"
                  type="time"
                  value={formLateAfter}
                  onChange={(e) => setFormLateAfter(e.target.value)}
                  className="min-h-10"
                />
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-border bg-muted/25 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Proteksi Keamanan Enterprise
              </p>

              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Label htmlFor="sw-device" className="text-xs font-medium">
                    Kunci 1 Perangkat per Siswa
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Mencegah 1 HP dipakai login bergantian untuk titip absen teman.
                  </p>
                </div>
                <Switch
                  id="sw-device"
                  checked={formPreventSharedDevice}
                  onCheckedChange={setFormPreventSharedDevice}
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Label htmlFor="sw-sched" className="text-xs font-medium">
                    Ketat Sesuai Jam Operasional
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Tolak scan di luar rentang jam masuk/pulang pada Jam Operasional.
                  </p>
                </div>
                <Switch
                  id="sw-sched"
                  checked={formEnforceSchedule}
                  onCheckedChange={setFormEnforceSchedule}
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Label htmlFor="sw-gps" className="text-xs font-medium">
                    Wajib Validasi Radius GPS Sekolah
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Meminta koordinat GPS HP siswa sesuai radius lokasi sekolah.
                  </p>
                </div>
                <Switch
                  id="sw-gps"
                  checked={formRequireGps}
                  onCheckedChange={setFormRequireGps}
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-10"
                onClick={() => setOpenCreate(false)}
              >
                Batal
              </Button>
              <Button type="submit" className="min-h-10" disabled={isPending || !formSchoolId}>
                {isPending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
                Generate QR Aktif
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
