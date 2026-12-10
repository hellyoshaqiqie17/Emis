"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  QrCode,
  Radio,
  XCircle,
} from "lucide-react";
import { scanRfidKioskAction, type KioskScanResult } from "@/actions/attendance-ops";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export type RecentScan = {
  id: number;
  name: string;
  schoolName: string;
  status: string;
  time: string;
  isCheckOut: boolean;
};

export function KioskClient({
  recentScans,
  quickRfids,
  embedded = false,
  active = true,
}: {
  recentScans: RecentScan[];
  quickRfids: Array<{ name: string; rfid: string; role: string }>;
  embedded?: boolean;
  active?: boolean;
}) {
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [uid, setUid] = React.useState("");
  const [clock, setClock] = React.useState("--:--:--");
  const [todayLabel, setTodayLabel] = React.useState("");
  const [enforceSchedule, setEnforceSchedule] = React.useState(false);
  const [lastResult, setLastResult] = React.useState<KioskScanResult | null>(
    null,
  );
  const [isPending, startTransition] = React.useTransition();

  React.useEffect(() => {
    const tick = () => {
      const now = new Date();
      setClock(
        now.toLocaleTimeString("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }),
      );
      setTodayLabel(
        new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }).format(now),
      );
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  // Auto-focus RFID input when tab becomes active & capture stray USB keyboard-wedge scans
  React.useEffect(() => {
    if (!active) return;
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 80);

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.length === 1) {
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [active]);

  const triggerScan = (code: string) => {
    startTransition(async () => {
      const res = await scanRfidKioskAction(code, { enforceSchedule });
      setLastResult(res);
      setUid("");
      inputRef.current?.focus();
      if (res.ok) router.refresh();
    });
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    triggerScan(uid);
  };

  return (
    <div className="space-y-6">
      {!embedded && (
        <PageHeader
          eyebrow="KEAMANAN & FRONT DESK · TERMINAL RFID"
          title="Layar Kiosk Presensi"
          description="Colok USB RFID Reader (Plug & Play, tanpa pilih device) lalu langsung tempelkan kartu siswa/PTK."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" asChild className="h-9 gap-1.5 text-xs">
                <Link href="/akademik/absensi/qr">
                  <QrCode className="size-3.5" aria-hidden="true" />
                  Buka Absensi Siswa (Semua Metode)
                </Link>
              </Button>
              <Badge variant="outline" className="gap-1.5 font-mono text-xs">
                <span className="size-2 animate-pulse rounded-full bg-emerald-500" />
                MESIN SIAP · {todayLabel || "HARI INI"}
              </Badge>
            </div>
          }
        />
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Scanner Terminal */}
        <div className="rounded-2xl border border-border/80 bg-card p-5 sm:p-7 ag-card-shadow lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-4">
            <div className="flex items-center gap-2 font-mono text-xs text-primary">
              <Radio className="size-4" aria-hidden="true" />
              <span>USB RFID READER (PLUG &amp; PLAY)</span>
            </div>
            <div className="font-mono text-2xl font-semibold tracking-tight text-foreground">
              {clock} <span className="text-xs font-normal text-muted-foreground">WIB</span>
            </div>
          </div>

          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            <div className="rounded-xl border border-dashed border-primary/40 bg-primary/5 p-5 text-center">
              <CreditCard
                className="mx-auto size-10 text-primary"
                aria-hidden="true"
              />
              <h2 className="mt-3 font-display text-lg font-semibold">
                Tempelkan Kartu RFID Siswa / PTK
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Colok USB RFID Reader (Keyboard Wedge) tanpa perlu pilih device. Scan pertama mencatat <strong>Jam Masuk</strong>, scan berikutnya mencatat <strong>Jam Pulang</strong>.
              </p>

              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <Input
                  ref={inputRef}
                  autoFocus
                  value={uid}
                  onChange={(e) => setUid(e.target.value)}
                  placeholder="Langsung tap kartu RFID di reader USB atau ketik UID..."
                  aria-label="UID Kartu RFID"
                  className="h-11 bg-background font-mono text-sm"
                />
                <Button
                  type="submit"
                  disabled={isPending || !uid.trim()}
                  className="h-11 shrink-0 px-5"
                >
                  {isPending ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    "Scan"
                  )}
                </Button>
              </div>

              <div className="mt-3 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Switch
                  id="rfid-enforce-sched"
                  checked={enforceSchedule}
                  onCheckedChange={setEnforceSchedule}
                />
                <Label htmlFor="rfid-enforce-sched" className="cursor-pointer text-xs">
                  Ketat sesuai Jam Operasional (tolak di luar rentang jam masuk/pulang)
                </Label>
              </div>
            </div>
          </form>

          {/* Last scan result card */}
          {lastResult && (
            <div
              role="status"
              className={`mt-5 rounded-xl border p-4 ${
                lastResult.ok
                  ? "border-emerald-500/30 bg-emerald-500/10"
                  : "border-destructive/30 bg-destructive/10"
              }`}
            >
              <div className="flex items-start gap-3">
                {lastResult.ok ? (
                  <CheckCircle2
                    className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                ) : (
                  <XCircle
                    className="mt-0.5 size-5 shrink-0 text-destructive"
                    aria-hidden="true"
                  />
                )}
                <div className="flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold">
                      {lastResult.message}
                    </span>
                    {lastResult.scanType && (
                      <Badge
                        variant={
                          lastResult.status === "TERLAMBAT"
                            ? "destructive"
                            : "default"
                        }
                        className="font-mono text-[10px]"
                      >
                        {lastResult.scanType} · {lastResult.status}
                      </Badge>
                    )}
                  </div>
                  {lastResult.person && (
                    <div className="text-xs text-muted-foreground">
                      <strong className="text-foreground">
                        {lastResult.person.name}
                      </strong>{" "}
                      ({lastResult.person.detail}) · {lastResult.person.schoolName}{" "}
                      ·{" "}
                      <span className="font-mono">{lastResult.person.time}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Demo Quick-Tap RFIDs */}
          {quickRfids.length > 0 && (
            <div className="mt-5 border-t border-border/70 pt-4">
              <div className="mb-2 text-[11px] font-medium text-muted-foreground">
                Simulasi Tap Kartu Cepat (Demo):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {quickRfids.map((q) => (
                  <Button
                    key={q.rfid}
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={isPending}
                    onClick={() => triggerScan(q.rfid)}
                    className="gap-1.5 font-mono text-[11px]"
                  >
                    <span>{q.name}</span>
                    <span className="text-muted-foreground">({q.rfid})</span>
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Recent Scans Feed */}
        <div className="rounded-2xl border border-border/80 bg-card p-6 ag-card-shadow lg:col-span-5">
          <div className="flex items-center justify-between border-b border-border/70 pb-3">
            <h2 className="font-display text-sm font-semibold">
              Aktivitas Scan Hari Ini
            </h2>
            <Badge variant="secondary" className="font-mono text-[10px]">
              {recentScans.length} LOG
            </Badge>
          </div>
          <div className="mt-4 space-y-2">
            {recentScans.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/60 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium text-foreground">
                    {s.name}
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    {s.schoolName}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <Badge
                    variant={s.status === "TERLAMBAT" ? "destructive" : "outline"}
                    className="font-mono text-[10px]"
                  >
                    {s.status}
                  </Badge>
                  <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                    {s.time} {s.isCheckOut ? "· Pulang" : "· Masuk"}
                  </div>
                </div>
              </div>
            ))}
            {recentScans.length === 0 && (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Belum ada aktivitas tap kartu hari ini.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
