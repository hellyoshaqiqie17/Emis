"use client";

import * as React from "react";
import Link from "next/link";
import jsQR from "jsqr";
import {
  BarChart3,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Flashlight,
  FlashlightOff,
  ImageUp,
  KeyRound,
  Loader2,
  Printer,
  RefreshCw,
  ShieldCheck,
  SwitchCamera,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { formatShortDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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

type SchoolOpt = {
  id: number;
  name: string;
  openTime: string;
};

type ClassroomOpt = {
  id: number;
  schoolId: number;
  name: string;
  gradeLevel: string;
};

type TeacherScanResponse = {
  ok: boolean;
  code?: string;
  scanType?: "MASUK" | "PULANG";
  status?: "HADIR" | "TERLAMBAT";
  timeWib?: string;
  date?: string;
  studentName?: string;
  nis?: string | null;
  classroomName?: string;
  schoolName?: string;
  scannedBy?: string;
  message: string;
};

type FeedRow = {
  id: number;
  userName: string;
  nis: string | null;
  schoolName: string;
  classroomName: string | null;
  direction: string;
  scanType: string;
  attendanceStatus: string;
  resultCode: string;
  message: string | null;
  timeWib: string;
};

type FeedPayload = {
  ok: boolean;
  todayIso: string;
  stats: {
    totalOk: number;
    hadir: number;
    terlambat: number;
    pulang: number;
    rejected: number;
  };
  recentScans: FeedRow[];
};

type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => {
  detect: (source: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
};

const RESULT_LABEL: Record<string, string> = {
  OK: "Berhasil",
  EXPIRED_QR: "QR Kedaluwarsa",
  INVALID_SIG: "Token Tidak Valid",
  WRONG_DATE: "Beda Tanggal",
  WRONG_CLASS: "Beda Kelas",
  WRONG_SCHOOL: "Beda Lembaga",
  DUPLICATE: "Sudah Scan",
};

function playBeep(success: boolean) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(success ? [80] : [90, 50, 120]);
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(success ? 920 : 260, ctx.currentTime);
    if (success) {
      osc.frequency.exponentialRampToValueAtTime(1380, ctx.currentTime + 0.1);
    }
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.21);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 320);
  } catch {
    // Ignore audio restriction errors
  }
}

export function TeacherQrScannerPanel({
  todayIso,
  schools,
  classrooms,
  active,
}: {
  todayIso: string;
  schools: SchoolOpt[];
  classrooms: ClassroomOpt[];
  active: boolean;
}) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const rafRef = React.useRef<number | null>(null);
  const submittingRef = React.useRef(false);
  const lastDecodedRef = React.useRef<{ value: string; at: number }>({
    value: "",
    at: 0,
  });
  const detectorRef = React.useRef<InstanceType<BarcodeDetectorCtor> | null>(null);

  // Scanner configuration
  const [schoolId, setSchoolId] = React.useState(
    schools.length === 1 ? String(schools[0].id) : "ALL",
  );
  const [classroomId, setClassroomId] = React.useState("ALL");
  const [mode, setMode] = React.useState<"AUTO" | "MASUK" | "PULANG">("AUTO");
  const [lateAfterTime, setLateAfterTime] = React.useState("");
  const [enforceSchedule, setEnforceSchedule] = React.useState(false);

  // Camera state
  const [cameraState, setCameraState] = React.useState<
    "idle" | "starting" | "active" | "error"
  >("idle");
  const [cameraError, setCameraError] = React.useState("");
  const [facingMode, setFacingMode] = React.useState<"environment" | "user">(
    "environment",
  );
  const [torchSupported, setTorchSupported] = React.useState(false);
  const [torchOn, setTorchOn] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [lastScan, setLastScan] = React.useState<TeacherScanResponse | null>(null);

  // Manual NIS + 6-Digit PIN fallback
  const [showManualPin, setShowManualPin] = React.useState(false);
  const [manualNis, setManualNis] = React.useState("");
  const [manualPin, setManualPin] = React.useState("");

  // Live feed state
  const [feed, setFeed] = React.useState<FeedPayload | null>(null);
  const [loadingFeed, setLoadingFeed] = React.useState(false);

  const filteredClassrooms = React.useMemo(
    () =>
      schoolId === "ALL"
        ? classrooms
        : classrooms.filter((c) => String(c.schoolId) === schoolId),
    [classrooms, schoolId],
  );

  // Keep latest scanner config in ref so continuous rAF loop always submits latest selections
  const configRef = React.useRef({
    schoolId,
    classroomId,
    mode,
    lateAfterTime,
    enforceSchedule,
  });
  React.useEffect(() => {
    configRef.current = {
      schoolId,
      classroomId,
      mode,
      lateAfterTime,
      enforceSchedule,
    };
  }, [schoolId, classroomId, mode, lateAfterTime, enforceSchedule]);

  const fetchFeed = React.useCallback(
    async (silent = false) => {
      if (!silent) setLoadingFeed(true);
      try {
        const params = new URLSearchParams();
        if (schoolId !== "ALL") params.set("schoolId", schoolId);
        if (classroomId !== "ALL") params.set("classroomId", classroomId);
        const qs = params.toString() ? `?${params.toString()}` : "";
        const res = await fetch(`/api/qr-attendance/teacher-scan${qs}`, {
          cache: "no-store",
        });
        const json = (await res.json()) as FeedPayload;
        if (res.ok && json.ok) {
          setFeed(json);
        }
      } catch {
        // Ignore transient network poll error
      } finally {
        if (!silent) setLoadingFeed(false);
      }
    },
    [classroomId, schoolId],
  );

  React.useEffect(() => {
    if (!active) return;
    let cancelled = false;
    void fetchFeed(false);
    const poll = window.setInterval(() => {
      if (!cancelled) void fetchFeed(true);
    }, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(poll);
    };
  }, [active, fetchFeed]);

  const stopCamera = React.useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchSupported(false);
    setTorchOn(false);
    setCameraState((prev) => (prev === "error" ? prev : "idle"));
  }, []);

  React.useEffect(() => {
    if (!active) stopCamera();
  }, [active, stopCamera]);

  const submitStudentScan = React.useCallback(
    async (payload: { rawInput?: string; nis?: string; pin?: string }) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);

      const cfg = configRef.current;
      try {
        const res = await fetch("/api/qr-attendance/teacher-scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            schoolId: cfg.schoolId === "ALL" ? null : Number(cfg.schoolId),
            classroomId: cfg.classroomId === "ALL" ? null : Number(cfg.classroomId),
            mode: cfg.mode,
            lateAfterTime: cfg.lateAfterTime || null,
            enforceSchedule: cfg.enforceSchedule,
          }),
        });
        const data = (await res.json()) as TeacherScanResponse;
        setLastScan(data);
        playBeep(data.ok);
        if (data.ok) {
          toast.success(data.message);
        } else {
          toast.error(data.message);
        }
        void fetchFeed(true);
      } catch {
        const errData: TeacherScanResponse = {
          ok: false,
          code: "NETWORK_ERROR",
          message: "Koneksi terputus saat memverifikasi QR siswa.",
        };
        setLastScan(errData);
        playBeep(false);
        toast.error(errData.message);
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [fetchFeed],
  );

  const startCamera = React.useCallback(
    async (preferredFacing: "environment" | "user" = facingMode) => {
      stopCamera();
      setCameraError("");

      if (typeof window === "undefined") return;
      if (!window.isSecureContext) {
        setCameraState("error");
        setCameraError(
          "Kamera membutuhkan koneksi HTTPS. Pastikan membuka https://dadus.emistl.com.",
        );
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState("error");
        setCameraError(
          "Browser tidak mendukung kamera live. Gunakan tombol 'Foto QR Siswa' atau input NIS + Kode 6-Digit.",
        );
        return;
      }

      setCameraState("starting");
      if (!detectorRef.current && "BarcodeDetector" in window) {
        try {
          const Ctor = (window as unknown as { BarcodeDetector: BarcodeDetectorCtor })
            .BarcodeDetector;
          detectorRef.current = new Ctor({ formats: ["qr_code"] });
        } catch {
          detectorRef.current = null;
        }
      }

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: preferredFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        } catch (err) {
          const domErr = err as DOMException | undefined;
          setCameraState("error");
          setCameraError(
            domErr?.name === "NotAllowedError"
              ? "Izin kamera ditolak. Izinkan akses kamera pada browser perangkat Anda."
              : "Kamera tidak ditemukan atau sedang dipakai aplikasi lain. Gunakan fallback foto/PIN.",
          );
          return;
        }
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      video.srcObject = stream;
      video.setAttribute("playsinline", "true");
      video.muted = true;
      try {
        await video.play();
      } catch {
        // Wait for playback
      }

      const track = stream.getVideoTracks()[0];
      if (track && typeof track.getCapabilities === "function") {
        const caps = track.getCapabilities() as MediaTrackCapabilities & {
          torch?: boolean;
        };
        setTorchSupported(Boolean(caps?.torch));
      }

      setCameraState("active");
      let lastTick = 0;

      const scanLoop = async (ts: number) => {
        if (!streamRef.current || !videoRef.current) return;
        if (
          ts - lastTick >= 130 &&
          !submittingRef.current &&
          videoRef.current.readyState >= 2 &&
          videoRef.current.videoWidth > 0
        ) {
          lastTick = ts;
          let decoded: string | null = null;

          if (detectorRef.current) {
            try {
              const found = await detectorRef.current.detect(videoRef.current);
              if (found.length > 0 && found[0]?.rawValue) {
                decoded = found[0].rawValue;
              }
            } catch {
              detectorRef.current = null;
            }
          }

          if (!decoded && canvasRef.current) {
            const v = videoRef.current;
            const maxDim = 640;
            const scale = Math.min(1, maxDim / Math.max(v.videoWidth, v.videoHeight));
            const cw = Math.max(160, Math.round(v.videoWidth * scale));
            const ch = Math.max(160, Math.round(v.videoHeight * scale));
            const canvas = canvasRef.current;
            if (canvas.width !== cw) canvas.width = cw;
            if (canvas.height !== ch) canvas.height = ch;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, cw, ch);
              const imgData = ctx.getImageData(0, 0, cw, ch);
              const qr = jsQR(imgData.data, cw, ch, {
                inversionAttempts: "attemptBoth",
              });
              if (qr?.data) decoded = qr.data;
            }
          }

          if (decoded) {
            const now = Date.now();
            const isSameRecent =
              decoded === lastDecodedRef.current.value &&
              now - lastDecodedRef.current.at < 3500;
            if (!isSameRecent) {
              lastDecodedRef.current = { value: decoded, at: now };
              void submitStudentScan({ rawInput: decoded });
            }
          }
        }
        if (streamRef.current) {
          rafRef.current = window.requestAnimationFrame((nextTs) => {
            void scanLoop(nextTs);
          });
        }
      };

      rafRef.current = window.requestAnimationFrame((ts) => {
        void scanLoop(ts);
      });
    },
    [facingMode, stopCamera, submitStudentScan],
  );

  React.useEffect(() => {
    const onVis = () => {
      if (document.hidden) stopCamera();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      stopCamera();
    };
  }, [stopCamera]);

  const onPhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const cw = Math.max(160, Math.round(img.width * scale));
        const ch = Math.max(160, Math.round(img.height * scale));
        const canvas = canvasRef.current ?? document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, cw, ch);
        const imgData = ctx.getImageData(0, 0, cw, ch);
        const qr = jsQR(imgData.data, cw, ch, { inversionAttempts: "attemptBoth" });
        if (!qr?.data) {
          toast.error("QR Code siswa tidak terdeteksi pada foto.");
          return;
        }
        void submitStudentScan({ rawInput: qr.data });
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.src = url;
  };

  const onManualPinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nis = manualNis.trim();
    const pin = manualPin.replace(/\D/g, "");
    if (!nis || pin.length !== 6) {
      toast.error("Masukkan NIS siswa dan 6 digit Kode Kartu siswa.");
      return;
    }
    void submitStudentScan({ nis, pin });
    setManualPin("");
  };

  const stats = feed?.stats ?? {
    totalOk: 0,
    hadir: 0,
    terlambat: 0,
    pulang: 0,
    rejected: 0,
  };
  const recentScans = feed?.recentScans ?? [];

  return (
    <div className="space-y-5">
      {/* Scanner Settings Strip */}
      <Card className="min-w-0">
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1">
            <Label htmlFor="ts-school" className="text-[11px]">
              Unit Lembaga
            </Label>
            <Select
              value={schoolId}
              onValueChange={(v) => {
                setSchoolId(v);
                setClassroomId("ALL");
              }}
            >
              <SelectTrigger id="ts-school" className="min-h-10 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {schools.length > 1 && (
                  <SelectItem value="ALL">Semua Unit</SelectItem>
                )}
                {schools.map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="ts-class" className="text-[11px]">
              Filter Kelas (Opsional)
            </Label>
            <Select value={classroomId} onValueChange={setClassroomId}>
              <SelectTrigger id="ts-class" className="min-h-10 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Kelas</SelectItem>
                {filteredClassrooms.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    Kelas {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="ts-mode" className="text-[11px]">
              Mode Presensi
            </Label>
            <Select
              value={mode}
              onValueChange={(v) => setMode(v as "AUTO" | "MASUK" | "PULANG")}
            >
              <SelectTrigger id="ts-mode" className="min-h-10 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="AUTO">Otomatis (Masuk / Pulang)</SelectItem>
                <SelectItem value="MASUK">Khusus Absen Masuk</SelectItem>
                <SelectItem value="PULANG">Khusus Absen Pulang</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="ts-late" className="text-[11px]">
              Batas Tepat Waktu (Opsional)
            </Label>
            <Input
              id="ts-late"
              type="time"
              value={lateAfterTime}
              onChange={(e) => setLateAfterTime(e.target.value)}
              className="min-h-10 font-mono text-xs"
            />
          </div>

          <div className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 sm:col-span-2 lg:col-span-1">
            <div className="min-w-0">
              <Label htmlFor="ts-sched" className="text-[11px] font-medium">
                Ketat Jam Operasional
              </Label>
              <p className="text-[10px] text-muted-foreground">
                Batasi jam masuk/pulang
              </p>
            </div>
            <Switch
              id="ts-sched"
              checked={enforceSchedule}
              onCheckedChange={setEnforceSchedule}
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,410px)_minmax(0,1fr)]">
        {/* LEFT: Continuous Camera Scanner */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Camera className="size-4 text-primary" />
                Scanner Kamera Guru
              </CardTitle>
              <Badge
                variant={cameraState === "active" ? "default" : "secondary"}
                className={
                  cameraState === "active"
                    ? "bg-emerald-600 text-white hover:bg-emerald-600"
                    : ""
                }
              >
                {cameraState === "active" ? "SCAN BERUNTUN AKTIF" : "SIAP SCAN"}
              </Badge>
            </div>
            <CardDescription className="text-xs">
              Arahkan kamera ke Kartu QR Siswa (hasil cetak atau layar HP). Kamera tetap menyala agar dapat memindai banyak siswa secara beruntun.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Live Scan Result Banner */}
            {lastScan && (
              <div
                className={`rounded-xl border p-3.5 ${
                  lastScan.ok
                    ? "border-emerald-500/50 bg-emerald-500/10"
                    : "border-destructive/50 bg-destructive/10"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {lastScan.ok ? (
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <XCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold">{lastScan.message}</p>
                    {lastScan.ok && (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        {lastScan.classroomName && (
                          <Badge variant="outline">
                            Kelas {lastScan.classroomName}
                          </Badge>
                        )}
                        {lastScan.nis && (
                          <span className="font-mono">NIS {lastScan.nis}</span>
                        )}
                        {lastScan.timeWib && (
                          <span className="flex items-center gap-1 font-mono">
                            <Clock className="size-3" />
                            {lastScan.timeWib} WIB
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Square Camera Viewfinder */}
            <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-2xl border border-border bg-zinc-950">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`h-full w-full object-cover ${
                  cameraState === "active" ? "opacity-100" : "opacity-0"
                }`}
              />
              <canvas ref={canvasRef} className="hidden" />

              {cameraState === "active" && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-8">
                  <div className="relative aspect-square w-full max-w-[225px]">
                    <span className="absolute top-0 left-0 h-8 w-8 rounded-tl-xl border-t-4 border-l-4 border-emerald-400" />
                    <span className="absolute top-0 right-0 h-8 w-8 rounded-tr-xl border-t-4 border-r-4 border-emerald-400" />
                    <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-xl border-b-4 border-l-4 border-emerald-400" />
                    <span className="absolute right-0 bottom-0 h-8 w-8 rounded-br-xl border-r-4 border-b-4 border-emerald-400" />
                  </div>
                  <p className="mt-4 rounded-full bg-black/65 px-3 py-1 text-center text-[11px] font-medium text-white backdrop-blur-xs">
                    {submitting
                      ? "Memverifikasi QR siswa..."
                      : "Arahkan ke Kartu QR Siswa (cetak / HP)"}
                  </p>
                </div>
              )}

              {cameraState !== "active" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-zinc-100">
                  {cameraState === "starting" ? (
                    <>
                      <Loader2 className="mb-3 size-9 animate-spin text-emerald-400" />
                      <p className="text-sm font-medium">Membuka kamera...</p>
                    </>
                  ) : cameraState === "error" ? (
                    <>
                      <CameraOff className="mb-3 size-9 text-amber-400" />
                      <p className="text-sm font-semibold">Kamera Live Tidak Tersedia</p>
                      <p className="mt-1.5 max-w-xs text-xs text-zinc-300">
                        {cameraError}
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-white/10">
                        <Camera className="size-7 text-emerald-400" />
                      </div>
                      <p className="text-sm font-semibold">
                        Siap Memindai QR Siswa
                      </p>
                      <p className="mt-1 max-w-xs text-xs text-zinc-400">
                        Tekan &quot;Mulai Scan Kamera&quot; lalu arahkan ke Kartu QR masing-masing siswa (cetak / layar HP).
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Camera Controls */}
            <div className="mx-auto flex w-full max-w-sm flex-col gap-2">
              {cameraState === "active" ? (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    onClick={() => {
                      const next =
                        facingMode === "environment" ? "user" : "environment";
                      setFacingMode(next);
                      void startCamera(next);
                    }}
                  >
                    <SwitchCamera className="mr-1.5 size-4" />
                    Ganti Kamera
                  </Button>
                  {torchSupported ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11"
                      onClick={async () => {
                        const track = streamRef.current?.getVideoTracks()[0];
                        if (!track) return;
                        try {
                          const next = !torchOn;
                          await track.applyConstraints({
                            advanced: [{ torch: next } as MediaTrackConstraintSet],
                          });
                          setTorchOn(next);
                        } catch {
                          toast.error("Senter tidak didukung.");
                        }
                      }}
                    >
                      {torchOn ? (
                        <>
                          <FlashlightOff className="mr-1.5 size-4" />
                          Matikan
                        </>
                      ) : (
                        <>
                          <Flashlight className="mr-1.5 size-4" />
                          Senter
                        </>
                      )}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="destructive"
                      className="min-h-11"
                      onClick={stopCamera}
                    >
                      <CameraOff className="mr-1.5 size-4" />
                      Tutup Kamera
                    </Button>
                  )}
                  {torchSupported && (
                    <Button
                      type="button"
                      variant="destructive"
                      className="col-span-2 min-h-11"
                      onClick={stopCamera}
                    >
                      <CameraOff className="mr-1.5 size-4" />
                      Tutup Kamera
                    </Button>
                  )}
                </div>
              ) : (
                <Button
                  type="button"
                  size="lg"
                  className="min-h-12 w-full text-sm font-semibold"
                  disabled={cameraState === "starting"}
                  onClick={() => void startCamera(facingMode)}
                >
                  <Camera className="mr-2 size-5" />
                  Mulai Scan Kamera
                </Button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={onPhotoChange}
              />
              <Button
                type="button"
                variant="outline"
                className="min-h-10 w-full"
                disabled={submitting}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImageUp className="mr-2 size-4" />
                Foto QR Siswa (Alternatif)
              </Button>

              {/* NIS + 6-Digit PIN Fallback */}
              <button
                type="button"
                onClick={() => setShowManualPin((v) => !v)}
                className="flex min-h-9 w-full items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <KeyRound className="size-3.5" />
                {showManualPin
                  ? "Tutup Input NIS + Kode Kartu"
                  : "Kamera bermasalah? Input NIS + Kode Kartu 6-Digit"}
              </button>

              {showManualPin && (
                <form
                  onSubmit={onManualPinSubmit}
                  className="space-y-2 rounded-xl border border-border bg-muted/30 p-3"
                >
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="m-nis" className="text-[11px]">
                        NIS Siswa
                      </Label>
                      <Input
                        id="m-nis"
                        value={manualNis}
                        onChange={(e) => setManualNis(e.target.value)}
                        placeholder="Mis. 20261001"
                        className="mt-1 min-h-10 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <Label htmlFor="m-pin" className="text-[11px]">
                        Kode Kartu 6-Digit
                      </Label>
                      <Input
                        id="m-pin"
                        inputMode="numeric"
                        maxLength={6}
                        value={manualPin}
                        onChange={(e) =>
                          setManualPin(e.target.value.replace(/\D/g, "").slice(0, 6))
                        }
                        placeholder="6 digit"
                        className="mt-1 min-h-10 font-mono text-center text-sm tracking-[0.2em]"
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    className="min-h-10 w-full"
                    disabled={submitting || !manualNis.trim() || manualPin.length !== 6}
                  >
                    {submitting ? (
                      <Loader2 className="mr-1.5 size-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="mr-1.5 size-4" />
                    )}
                    Verifikasi &amp; Catat Presensi
                  </Button>
                </form>
              )}
            </div>
          </CardContent>
        </Card>

        {/* RIGHT: Live Today Counters + Live Scan Feed */}
        <div className="min-w-0 space-y-5">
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

          <Card className="min-w-0">
            <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="size-4 text-primary" />
                  Hasil Scan Hari Ini ({formatShortDate(todayIso)})
                </CardTitle>
                <CardDescription className="text-xs">
                  Otomatis terintegrasi ke Rekap Bulanan, Semester, Tahunan, Portal Siswa, dan Portal Orang Tua.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" asChild className="min-h-9 text-xs">
                  <Link href="/master/siswa">
                    <Printer className="mr-1.5 size-3.5" />
                    Export / Cetak QR Siswa
                  </Link>
                </Button>
                <Button variant="outline" size="sm" asChild className="min-h-9 text-xs">
                  <Link href="/laporan/absensi">
                    <BarChart3 className="mr-1.5 size-3.5" />
                    Rekap Bulanan/Semester
                  </Link>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-9 shrink-0"
                  aria-label="Segarkan"
                  onClick={() => void fetchFeed(false)}
                >
                  <RefreshCw className={`size-4 ${loadingFeed ? "animate-spin" : ""}`} />
                </Button>
              </div>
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
                          Belum ada scan QR siswa hari ini.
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
                              {row.classroomName
                                ? `Kelas ${row.classroomName}`
                                : row.schoolName}
                              {row.nis ? ` · NIS ${row.nis}` : ""}
                            </p>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge variant="outline" className="text-[11px]">
                              {row.scanType}
                            </Badge>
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
        </div>
      </div>
    </div>
  );
}
