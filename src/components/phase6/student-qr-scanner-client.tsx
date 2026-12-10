"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import QRCode from "qrcode";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  Flashlight,
  FlashlightOff,
  ImageDown,
  ImageUp,
  KeyRound,
  Loader2,
  MapPin,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  SwitchCamera,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { formatShortDate } from "@/lib/format";
import {
  buildStudentQrFilename,
  downloadPngDataUrl,
  printStudentQrCardPng,
  renderStudentQrCardPng,
  renderStudentQrOnlyPng,
} from "@/lib/student-qr-export";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type TodayAttendanceSummary = {
  status: string;
  source: string;
  checkInWib: string | null;
  checkOutWib: string | null;
  notes: string | null;
};

export type StudentRecentAttRow = {
  id: number;
  date: string;
  status: string;
  source: string;
  checkInWib: string | null;
  checkOutWib: string | null;
};

export type PreviewStudentOption = {
  userId: number;
  name: string;
  nis: string;
  classroomName: string | null;
  schoolName: string;
};

type StudentCardPayload = {
  ok: boolean;
  mode?: "STATIC";
  message?: string;
  isPreview?: boolean;
  dateIso: string;
  student: {
    userId: number;
    name: string;
    nis: string | null;
    classroomName: string | null;
    schoolId: number;
    schoolName: string;
  };
  staticQr: {
    token: string;
    cardPin: string;
  };
  todayAtt: TodayAttendanceSummary | null;
};

type ScanApiResponse = {
  ok: boolean;
  previewOnly?: boolean;
  code?: string;
  scanType?: "MASUK" | "PULANG";
  status?: "HADIR" | "TERLAMBAT";
  timeWib?: string;
  date?: string;
  schoolName?: string;
  classroomName?: string;
  sessionTitle?: string;
  studentName?: string;
  message: string;
};

type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => {
  detect: (source: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
};

const DEVICE_STORAGE_KEY = "eduroom_qr_device_id_v1";

const STATUS_BADGE: Record<string, string> = {
  HADIR: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  TERLAMBAT: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  IZIN: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  SAKIT: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  ALPA: "bg-destructive/15 text-destructive",
};

const SOURCE_LABEL: Record<string, string> = {
  QR_DYNAMIC: "QR Code",
  KIOSK_RFID: "Kiosk RFID",
  MANUAL: "Manual",
  MOBILE_GPS: "Mobile GPS",
};

function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_STORAGE_KEY);
    if (existing && existing.length >= 16) return existing;
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    const created = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    window.localStorage.setItem(DEVICE_STORAGE_KEY, created);
    return created;
  } catch {
    return "";
  }
}

function playFeedbackTone(success: boolean) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(success ? [90] : [80, 60, 120]);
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
    osc.frequency.setValueAtTime(success ? 880 : 280, ctx.currentTime);
    if (success) {
      osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.11);
    }
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.23);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 350);
  } catch {
    // Ignore audio/haptic restriction errors on silent mobile devices
  }
}

function requestCurrentPosition(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Browser tidak mendukung GPS."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }),
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 15_000 },
    );
  });
}

export function StudentQrScannerClient({
  todayIso,
  isStudentSelf,
  studentName,
  nis,
  schoolName,
  classroomName,
  activeSessionCount,
  anySessionRequiresGps,
  initialTodayAtt,
  recentAttendances,
  previewStudents = [],
}: {
  todayIso: string;
  isStudentSelf: boolean;
  studentName: string;
  nis: string | null;
  schoolName: string;
  classroomName: string | null;
  activeSessionCount: number;
  anySessionRequiresGps: boolean;
  initialTodayAtt: TodayAttendanceSummary | null;
  recentAttendances: StudentRecentAttRow[];
  previewStudents?: PreviewStudentOption[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<"my-qr" | "scan-projector">("my-qr");

  // ==================== PART 1: STATIC PRINTABLE STUDENT QR CARD (PRIMARY) ====================
  const [previewUserId, setPreviewUserId] = React.useState<string>(
    previewStudents[0] ? String(previewStudents[0].userId) : "",
  );
  const [cardData, setCardData] = React.useState<StudentCardPayload | null>(null);
  const [loadingCard, setLoadingCard] = React.useState(true);
  const [refreshingStatus, setRefreshingStatus] = React.useState(false);
  const [cardError, setCardError] = React.useState("");
  const [myQrDataUrl, setMyQrDataUrl] = React.useState("");
  const [exportingKind, setExportingKind] = React.useState<
    "card" | "qr-only" | "print" | null
  >(null);

  const [todayAtt, setTodayAtt] = React.useState<TodayAttendanceSummary | null>(
    initialTodayAtt,
  );
  const prevAttStampRef = React.useRef<string>(
    `${initialTodayAtt?.checkInWib ?? ""}|${initialTodayAtt?.checkOutWib ?? ""}`,
  );

  React.useEffect(() => {
    setTodayAtt(initialTodayAtt);
  }, [initialTodayAtt]);

  const fetchStudentCard = React.useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoadingCard(true);
        setCardError("");
      } else {
        setRefreshingStatus(true);
      }
      try {
        const qs =
          !isStudentSelf && previewUserId
            ? `?studentUserId=${encodeURIComponent(previewUserId)}`
            : "";
        const res = await fetch(`/api/qr-attendance/student-card${qs}`, {
          cache: "no-store",
        });
        const json = (await res.json()) as StudentCardPayload;
        if (!res.ok || !json.ok) {
          if (!silent) setCardError(json.message ?? "Gagal memuat Kartu QR Presensi.");
          return;
        }
        setCardData(json);

        // Detect live attendance check-in/check-out scanned by Teacher
        const nextAtt = json.todayAtt;
        const nextStamp = `${nextAtt?.checkInWib ?? ""}|${nextAtt?.checkOutWib ?? ""}`;
        if (nextAtt && nextStamp !== prevAttStampRef.current) {
          const wasCheckedIn = Boolean(prevAttStampRef.current.split("|")[0]);
          prevAttStampRef.current = nextStamp;
          setTodayAtt(nextAtt);
          if (silent) {
            playFeedbackTone(true);
            toast.success(
              wasCheckedIn && nextAtt.checkOutWib
                ? `Presensi PULANG tercatat pukul ${nextAtt.checkOutWib} WIB!`
                : `Presensi MASUK tercatat pukul ${nextAtt.checkInWib ?? ""} WIB (${nextAtt.status})!`,
            );
            router.refresh();
          }
        } else {
          setTodayAtt(nextAtt);
        }
      } catch {
        if (!silent) setCardError("Gagal terhubung ke server. Periksa internet Anda.");
      } finally {
        if (!silent) setLoadingCard(false);
        setRefreshingStatus(false);
      }
    },
    [isStudentSelf, previewUserId, router],
  );

  // Load static student QR once (no periodic rotation regeneration)
  React.useEffect(() => {
    if (activeTab !== "my-qr") return;
    void fetchStudentCard(false);
  }, [activeTab, fetchStudentCard]);

  const staticToken = cardData?.staticQr?.token ?? "";
  React.useEffect(() => {
    let active = true;
    if (!staticToken) {
      setMyQrDataUrl("");
      return;
    }
    void QRCode.toDataURL(staticToken, {
      width: 480,
      margin: 2,
      errorCorrectionLevel: "H",
      color: { dark: "#09090b", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setMyQrDataUrl(url);
      })
      .catch(() => {
        if (active) setMyQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [staticToken]);

  const handleExportPng = async (variant: "card" | "qr-only" | "print") => {
    if (!cardData?.staticQr) return;
    setExportingKind(variant);
    try {
      const exportInfo = {
        token: cardData.staticQr.token,
        name: cardData.student.name,
        nis: cardData.student.nis,
        classroomName: cardData.student.classroomName,
        schoolName: cardData.student.schoolName,
        cardPin: cardData.staticQr.cardPin,
      };
      if (variant === "qr-only") {
        const png = await renderStudentQrOnlyPng(exportInfo.token);
        downloadPngDataUrl(png, buildStudentQrFilename(exportInfo, "qr-only"));
        toast.success("Gambar QR PNG berhasil diunduh.");
      } else {
        const cardPng = await renderStudentQrCardPng(exportInfo);
        if (variant === "print") {
          printStudentQrCardPng(cardPng, `Kartu QR ${exportInfo.name}`);
        } else {
          downloadPngDataUrl(cardPng, buildStudentQrFilename(exportInfo, "card"));
          toast.success("Kartu QR Siswa PNG siap cetak berhasil diunduh.");
        }
      }
    } catch {
      toast.error("Gagal membuat file gambar PNG.");
    } finally {
      setExportingKind(null);
    }
  };

  // ==================== PART 2: OPTIONAL PROJECTOR SCANNER (SECONDARY TAB) ====================
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const rafRef = React.useRef<number | null>(null);
  const submittingRef = React.useRef(false);
  const lastDecodedRef = React.useRef<{ value: string; at: number }>({ value: "", at: 0 });
  const detectorRef = React.useRef<InstanceType<BarcodeDetectorCtor> | null>(null);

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
  const [scanResult, setScanResult] = React.useState<ScanApiResponse | null>(null);
  const [showPinFallback, setShowPinFallback] = React.useState(false);
  const [pinInput, setPinInput] = React.useState("");

  const stopCamera = React.useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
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
    if (activeTab !== "scan-projector") {
      stopCamera();
    }
  }, [activeTab, stopCamera]);

  const submitScannedPayload = React.useCallback(
    async (
      rawInput: string,
      coordsOverride?: { latitude: number; longitude: number } | null,
    ) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);

      try {
        const deviceId = getOrCreateDeviceId();
        let coords = coordsOverride ?? null;
        if (!coords && anySessionRequiresGps) {
          try {
            coords = await requestCurrentPosition();
          } catch {
            // Let server respond if strictly required
          }
        }

        const res = await fetch("/api/qr-attendance/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rawInput,
            deviceId,
            latitude: coords?.latitude ?? null,
            longitude: coords?.longitude ?? null,
          }),
        });
        const data = (await res.json()) as ScanApiResponse;

        if (!data.ok && data.code === "GPS_REQUIRED" && !coords) {
          try {
            const freshCoords = await requestCurrentPosition();
            submittingRef.current = false;
            setSubmitting(false);
            await submitScannedPayload(rawInput, freshCoords);
            return;
          } catch {
            // Fall through
          }
        }

        setScanResult(data);
        playFeedbackTone(data.ok);

        if (data.ok) {
          stopCamera();
          toast.success(data.message);
          if (!data.previewOnly) {
            void fetchStudentCard(true);
            router.refresh();
          }
        } else {
          toast.error(data.message);
        }
      } catch {
        const errRes: ScanApiResponse = {
          ok: false,
          code: "NETWORK_ERROR",
          message: "Koneksi terputus saat mengirim data presensi.",
        };
        setScanResult(errRes);
        playFeedbackTone(false);
        toast.error(errRes.message);
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [anySessionRequiresGps, fetchStudentCard, router, stopCamera],
  );

  const startCamera = React.useCallback(
    async (preferredFacing: "environment" | "user" = facingMode) => {
      stopCamera();
      setCameraError("");
      setScanResult(null);

      if (typeof window === "undefined") return;
      if (!window.isSecureContext) {
        setCameraState("error");
        setCameraError(
          "Akses kamera membutuhkan koneksi HTTPS. Buka melalui https://dadus.emistl.com.",
        );
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState("error");
        setCameraError(
          "Browser tidak mendukung kamera live. Gunakan tombol 'Foto QR via Kamera HP' di bawah.",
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
              ? "Izin kamera ditolak. Izinkan akses kamera di pengaturan browser HP Anda."
              : "Gagal membuka kamera live. Gunakan tombol 'Foto QR via Kamera HP'.",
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
        // Ignore play delay
      }

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack && typeof videoTrack.getCapabilities === "function") {
        const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
          torch?: boolean;
        };
        setTorchSupported(Boolean(caps?.torch));
      }

      setCameraState("active");
      let lastScanTick = 0;
      const scanFrame = async (ts: number) => {
        if (!streamRef.current || !videoRef.current) return;
        if (
          ts - lastScanTick >= 130 &&
          !submittingRef.current &&
          videoRef.current.readyState >= 2 &&
          videoRef.current.videoWidth > 0
        ) {
          lastScanTick = ts;
          let decodedText: string | null = null;

          if (detectorRef.current) {
            try {
              const found = await detectorRef.current.detect(videoRef.current);
              if (found.length > 0 && found[0]?.rawValue) {
                decodedText = found[0].rawValue;
              }
            } catch {
              detectorRef.current = null;
            }
          }

          if (!decodedText && canvasRef.current) {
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
              if (qr?.data) decodedText = qr.data;
            }
          }

          if (decodedText) {
            const now = Date.now();
            const isSameRecent =
              decodedText === lastDecodedRef.current.value &&
              now - lastDecodedRef.current.at < 3000;
            if (!isSameRecent) {
              lastDecodedRef.current = { value: decodedText, at: now };
              void submitScannedPayload(decodedText);
            }
          }
        }
        if (streamRef.current) {
          rafRef.current = window.requestAnimationFrame((nextTs) => {
            void scanFrame(nextTs);
          });
        }
      };

      rafRef.current = window.requestAnimationFrame((ts) => {
        void scanFrame(ts);
      });
    },
    [facingMode, stopCamera, submitScannedPayload],
  );

  React.useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) stopCamera();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stopCamera();
    };
  }, [stopCamera]);

  const onPhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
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
          toast.error("QR Code tidak terdeteksi pada foto.");
          return;
        }
        void submitScannedPayload(qr.data);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.src = url;
  };

  const displayStudentName = cardData?.student.name ?? studentName;
  const displayNis = cardData?.student.nis ?? nis;
  const displayClass = cardData?.student.classroomName ?? classroomName;
  const displaySchool = cardData?.student.schoolName ?? schoolName;

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-6">
      {/* Compact Mobile-First Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="-ml-2 h-9 px-2 text-muted-foreground"
          >
            <Link href="/area-siswa/belajar">
              <ArrowLeft className="mr-1 size-4" />
              Portal Siswa
            </Link>
          </Button>
          <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">
            QR Presensi Siswa
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            {displayStudentName}
            {displayClass ? ` · Kelas ${displayClass}` : ""}
            {displayNis ? ` · NIS ${displayNis}` : ""} · {displaySchool}
          </p>
        </div>

        <Badge variant="outline" className="gap-1.5 text-xs">
          <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" />
          QR Statis · Siap Cetak
        </Badge>
      </div>

      {/* Admin Preview Student Switcher */}
      {!isStudentSelf && (
        <Card className="border-amber-500/35 bg-amber-500/10">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-semibold">Mode Pratinjau &amp; Export Admin</p>
                <p>Pilih siswa untuk melihat, mengunduh PNG, atau mencetak Kartu QR permanennya.</p>
              </div>
            </div>
            {previewStudents.length > 0 && (
              <Select value={previewUserId} onValueChange={setPreviewUserId}>
                <SelectTrigger className="min-h-10 w-full bg-background sm:w-64">
                  <SelectValue placeholder="Pilih siswa..." />
                </SelectTrigger>
                <SelectContent>
                  {previewStudents.map((s) => (
                    <SelectItem key={s.userId} value={String(s.userId)}>
                      {s.name} ({s.nis})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </CardContent>
        </Card>
      )}

      {/* Today's Live Attendance Status Strip */}
      <Card
        className={
          todayAtt?.checkInWib
            ? "border-emerald-500/40 bg-emerald-500/10"
            : "border-primary/20 bg-primary/[0.03]"
        }
      >
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Status Hari Ini · {formatShortDate(todayIso)}
            </p>
            {todayAtt ? (
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                <Badge
                  variant="secondary"
                  className={STATUS_BADGE[todayAtt.status] ?? ""}
                >
                  {todayAtt.status}
                </Badge>
                <span className="text-sm font-semibold">
                  Masuk: {todayAtt.checkInWib ? `${todayAtt.checkInWib} WIB` : "-"}
                </span>
                {todayAtt.checkOutWib && (
                  <span className="text-sm font-semibold text-muted-foreground">
                    · Pulang: {todayAtt.checkOutWib} WIB
                  </span>
                )}
              </div>
            ) : (
              <p className="mt-1 text-sm font-medium">
                Belum presensi hari ini. Tunjukkan Kartu QR (cetak atau layar HP) ke kamera Guru/Satpam.
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {todayAtt?.source && (
              <Badge variant="outline" className="text-[11px]">
                {SOURCE_LABEL[todayAtt.source] ?? todayAtt.source}
              </Badge>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Segarkan status kehadiran"
              title="Segarkan status kehadiran"
              disabled={refreshingStatus}
              onClick={() => void fetchStudentCard(true)}
            >
              <RefreshCw
                className={`size-3.5 ${refreshingStatus ? "animate-spin" : ""}`}
              />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Tabs: Default = Kartu QR Saya (Siswa -> Guru scan), Optional = Scan QR Proyektor */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "my-qr" | "scan-projector")}
      >
        <TabsList className="grid h-11 w-full grid-cols-2">
          <TabsTrigger value="my-qr" className="gap-1.5 text-xs sm:text-sm">
            <QrCode className="size-4" />
            QR Presensi Saya
          </TabsTrigger>
          <TabsTrigger value="scan-projector" className="gap-1.5 text-xs sm:text-sm">
            <Camera className="size-4" />
            Scan QR Proyektor
            {activeSessionCount > 0 && (
              <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-[10px]">
                {activeSessionCount}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* ==================== TAB 1: STUDENT STATIC PRINTABLE QR ==================== */}
        <TabsContent value="my-qr" className="mt-4 space-y-4">
          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="pb-3 text-center">
              <CardTitle className="text-base">
                Kartu QR Presensi Permanen Siswa
              </CardTitle>
              <CardDescription className="text-xs">
                QR statis bertanda tangan kriptografi resmi lembaga. Tidak berubah-ubah sehingga bisa langsung diunduh (PNG) dan dicetak/dilaminating untuk absen harian.
              </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-col items-center space-y-4">
              {loadingCard && !cardData ? (
                <div className="flex h-64 items-center justify-center">
                  <Loader2 className="size-8 animate-spin text-muted-foreground" />
                </div>
              ) : cardError ? (
                <div className="flex flex-col items-center rounded-xl border border-dashed border-border p-6 text-center">
                  <XCircle className="mb-2 size-8 text-destructive" />
                  <p className="text-sm font-medium">{cardError}</p>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-3 min-h-10"
                    onClick={() => void fetchStudentCard(false)}
                  >
                    <RefreshCw className="mr-1.5 size-4" />
                    Muat Ulang QR
                  </Button>
                </div>
              ) : (
                <>
                  {/* High-Contrast White Quiet-Zone Static QR Card */}
                  <div className="rounded-2xl border-2 border-border bg-white p-4 shadow-sm">
                    {myQrDataUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={myQrDataUrl}
                        alt={`QR Code Presensi Statis ${displayStudentName}`}
                        className="aspect-square w-[min(74vw,270px)] select-none"
                        draggable={false}
                      />
                    ) : (
                      <div className="flex aspect-square w-[min(74vw,270px)] items-center justify-center">
                        <Loader2 className="size-7 animate-spin text-zinc-400" />
                      </div>
                    )}
                  </div>

                  {/* Student Identity Badge below QR */}
                  <div className="w-full max-w-sm rounded-xl border border-border bg-muted/30 p-3.5 text-center">
                    <p className="truncate text-sm font-bold">{displayStudentName}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {displayNis ? `NIS ${displayNis}` : "Siswa"}
                      {displayClass ? ` · Kelas ${displayClass}` : ""} · {displaySchool}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-[11px]">
                      <Badge
                        variant="secondary"
                        className="gap-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      >
                        <ShieldCheck className="size-3.5" />
                        QR Permanen (Tidak Berubah)
                      </Badge>
                      {cardData?.staticQr?.cardPin && (
                        <Badge variant="outline" className="font-mono text-[11px]">
                          Kode Kartu: {cardData.staticQr.cardPin}
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* Export PNG & Print Actions */}
                  <div className="w-full max-w-sm space-y-2">
                    <Button
                      type="button"
                      className="min-h-11 w-full"
                      disabled={!cardData?.staticQr || exportingKind !== null}
                      onClick={() => void handleExportPng("card")}
                    >
                      {exportingKind === "card" ? (
                        <Loader2 className="mr-2 size-4 animate-spin" />
                      ) : (
                        <Download className="mr-2 size-4" />
                      )}
                      Download Kartu QR Siap Cetak (PNG)
                    </Button>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-10 text-xs"
                        disabled={!cardData?.staticQr || exportingKind !== null}
                        onClick={() => void handleExportPng("qr-only")}
                      >
                        {exportingKind === "qr-only" ? (
                          <Loader2 className="mr-1.5 size-4 animate-spin" />
                        ) : (
                          <ImageDown className="mr-1.5 size-4" />
                        )}
                        Export QR Polos
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-10 text-xs"
                        disabled={!cardData?.staticQr || exportingKind !== null}
                        onClick={() => void handleExportPng("print")}
                      >
                        {exportingKind === "print" ? (
                          <Loader2 className="mr-1.5 size-4 animate-spin" />
                        ) : (
                          <Printer className="mr-1.5 size-4" />
                        )}
                        Cetak Kartu
                      </Button>
                    </div>
                    <p className="text-center text-[11px] text-muted-foreground">
                      Kartu PNG beresolusi tinggi (ECC Level H) aman dicetak pada kertas HVS, art paper, atau kartu pelajar PVC.
                    </p>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ==================== TAB 2: OPTIONAL SCAN PROJECTOR QR ==================== */}
        <TabsContent value="scan-projector" className="mt-4 space-y-4">
          {scanResult && (
            <Card
              className={
                scanResult.ok
                  ? "border-emerald-500/50 bg-emerald-500/10"
                  : "border-destructive/50 bg-destructive/10"
              }
            >
              <CardContent className="flex items-start gap-3 p-4">
                {scanResult.ok ? (
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
                )}
                <p className="text-sm font-medium">{scanResult.message}</p>
              </CardContent>
            </Card>
          )}

          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base">
                  Scan QR dari Layar Proyektor Guru
                </CardTitle>
                {anySessionRequiresGps && (
                  <Badge variant="outline" className="gap-1 text-[11px]">
                    <MapPin className="size-3" />
                    GPS
                  </Badge>
                )}
              </div>
              <CardDescription className="text-xs">
                Gunakan tab ini hanya jika guru membuka mode QR Proyektor di layar kelas.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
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
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8">
                    <div className="relative aspect-square w-full max-w-[220px]">
                      <span className="absolute top-0 left-0 h-7 w-7 rounded-tl-xl border-t-4 border-l-4 border-emerald-400" />
                      <span className="absolute top-0 right-0 h-7 w-7 rounded-tr-xl border-t-4 border-r-4 border-emerald-400" />
                      <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-xl border-b-4 border-l-4 border-emerald-400" />
                      <span className="absolute right-0 bottom-0 h-7 w-7 rounded-br-xl border-r-4 border-b-4 border-emerald-400" />
                    </div>
                  </div>
                )}

                {cameraState !== "active" && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-zinc-100">
                    {cameraState === "starting" ? (
                      <>
                        <Loader2 className="mb-2 size-8 animate-spin text-emerald-400" />
                        <p className="text-sm">Membuka kamera HP...</p>
                      </>
                    ) : cameraState === "error" ? (
                      <>
                        <CameraOff className="mb-2 size-8 text-amber-400" />
                        <p className="text-xs text-zinc-300">{cameraError}</p>
                      </>
                    ) : (
                      <>
                        <Camera className="mb-2 size-8 text-emerald-400" />
                        <p className="text-xs text-zinc-400">
                          Tekan tombol di bawah untuk memindai QR Proyektor.
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="mx-auto flex w-full max-w-sm flex-col gap-2">
                {cameraState === "active" ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11"
                      onClick={() => {
                        const next = facingMode === "environment" ? "user" : "environment";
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
                        Tutup
                      </Button>
                    )}
                  </div>
                ) : (
                  <Button
                    type="button"
                    className="min-h-11 w-full"
                    disabled={cameraState === "starting" || submitting}
                    onClick={() => void startCamera(facingMode)}
                  >
                    <Camera className="mr-1.5 size-4" />
                    Mulai Scan Kamera
                  </Button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={onPhotoFileChange}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-10 w-full"
                  disabled={submitting}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImageUp className="mr-1.5 size-4" />
                  Foto QR via Kamera HP
                </Button>

                <button
                  type="button"
                  onClick={() => setShowPinFallback((v) => !v)}
                  className="flex min-h-9 w-full items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  <KeyRound className="size-3.5" />
                  Masukkan Kode 6-Digit Proyektor
                </button>
                {showPinFallback && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = pinInput.replace(/\D/g, "");
                      if (clean.length === 6) {
                        void submitScannedPayload(clean);
                        setPinInput("");
                      }
                    }}
                    className="flex gap-2"
                  >
                    <Label htmlFor="proj-pin" className="sr-only">
                      Kode 6-Digit
                    </Label>
                    <Input
                      id="proj-pin"
                      inputMode="numeric"
                      maxLength={6}
                      value={pinInput}
                      onChange={(e) =>
                        setPinInput(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      placeholder="6 digit kode"
                      className="min-h-10 font-mono text-center tracking-[0.2em]"
                    />
                    <Button type="submit" className="min-h-10" disabled={submitting || pinInput.length !== 6}>
                      Kirim
                    </Button>
                  </form>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Compact Recent 7-Day Attendance History */}
      {isStudentSelf && (
        <Card className="min-w-0">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Riwayat Presensi 7 Hari Terakhir</CardTitle>
          </CardHeader>
          <CardContent>
            {recentAttendances.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                Belum ada riwayat presensi tercatat.
              </p>
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border">
                {recentAttendances.map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-medium">
                        {formatShortDate(row.date)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Masuk: {row.checkInWib ? `${row.checkInWib} WIB` : "-"}
                        {row.checkOutWib ? ` · Pulang: ${row.checkOutWib} WIB` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px]">
                        {SOURCE_LABEL[row.source] ?? row.source}
                      </Badge>
                      <Badge
                        variant="secondary"
                        className={STATUS_BADGE[row.status] ?? ""}
                      >
                        {row.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
