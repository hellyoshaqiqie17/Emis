"use client";

import * as React from "react";
import {
  Calculator,
  CheckCircle2,
  CreditCard,
  MonitorCheck,
  Radio,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { KobraCard, KobraTabPanel } from "@/components/ui/kobra-motion";

export type ShowcaseModule = {
  id: string;
  label: string;
  tag: string;
  iconKey: string;
  title: string;
  description: string;
  metrics: Array<{ label: string; value: string }>;
  logs: Array<{ code: string; text: string; status: string }>;
};

const ICON_BY_KEY: Record<string, React.ComponentType<{ className?: string }>> = {
  radio: Radio,
  monitor: MonitorCheck,
  "credit-card": CreditCard,
  calculator: Calculator,
  "shield-check": ShieldCheck,
};

export function LandingShowcase({
  modules,
  schoolCount,
}: {
  modules: ShowcaseModule[];
  schoolCount: number;
}) {
  const [activeId, setActiveId] = React.useState(modules[0]?.id ?? "");
  const current = modules.find((m) => m.id === activeId) ?? modules[0];

  if (!current) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
        Belum ada konfigurasi layanan sekolah.
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left column: selectable module list */}
      <div className="flex flex-col gap-1.5 lg:col-span-5" role="tablist" aria-label="Pilih layanan sekolah">
        {modules.map((mod) => {
          const Icon = ICON_BY_KEY[mod.iconKey] ?? Terminal;
          const isActive = mod.id === current.id;
          return (
            <button
              key={mod.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveId(mod.id)}
              className={cn(
                "group flex min-h-12 items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-all duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none",
                isActive
                  ? "border-[#047857]/35 bg-[#E6F7F0]/75 text-[#065F46] shadow-2xs dark:border-[#10B981]/40 dark:bg-[#052E16]/60 dark:text-[#34D399]"
                  : "border-transparent bg-transparent text-muted-foreground hover:border-border/80 hover:bg-card hover:text-foreground",
              )}
            >
              <span className="flex items-center gap-3">
                <span
                  className={cn(
                    "flex size-8 items-center justify-center rounded-lg border transition-colors",
                    isActive
                      ? "border-[#047857]/25 bg-card text-[#047857] dark:border-[#10B981]/30 dark:bg-[#161618] dark:text-[#34D399]"
                      : "border-border/80 bg-muted/60 text-muted-foreground group-hover:text-foreground",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="text-[13px] font-medium tracking-tight">
                  {mod.label}
                </span>
              </span>
              <span
                className={cn(
                  "rounded-md px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
                  isActive
                    ? "bg-[#047857]/12 text-[#065F46] dark:bg-[#10B981]/15 dark:text-[#34D399]"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {mod.tag}
              </span>
            </button>
          );
        })}
      </div>

      {/* Right column: Kobra card with animated tab switch */}
      <KobraCard className="p-6 lg:col-span-7">
        <KobraTabPanel key={current.id}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
            <span className="font-mono text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              LAYANAN · {current.tag}
            </span>
            <Badge variant="outline" className="text-[11px] font-medium">
              Data Terkini
            </Badge>
          </div>

          <div className="mt-5 space-y-2">
            <h3 className="font-display text-lg font-semibold tracking-tight text-foreground">
              {current.title}
            </h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {current.description}
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {current.metrics.map((m) => (
              <div
                key={m.label}
                className="rounded-xl border border-border/70 bg-background/70 p-3.5"
              >
                <div className="text-xs text-muted-foreground">{m.label}</div>
                <div className="mt-1 font-display text-base font-semibold tracking-tight tabular-nums text-foreground">
                  {m.value}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 rounded-xl border border-border/80 bg-muted/40 p-3.5">
            <div className="mb-2.5 flex items-center justify-between text-[11px] font-medium text-muted-foreground">
              <span>CAKUPAN LAYANAN UTAMA</span>
              <span className="font-mono">YAYASAN · {schoolCount} UNIT</span>
            </div>
            <div className="space-y-2">
              {current.logs.map((log, idx) => (
                <div
                  key={`${log.code}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-card px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2
                      className="size-3.5 shrink-0 text-[#047857] dark:text-[#34D399]"
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {log.code}
                    </span>
                    <span className="font-medium text-foreground">{log.text}</span>
                  </div>
                  <span className="rounded-full bg-[#E6F7F0] px-2 py-0.5 font-mono text-[10px] font-medium text-[#065F46] dark:bg-[#052E16] dark:text-[#34D399]">
                    {log.status}
                  </span>
                </div>
              ))}
              {current.logs.length === 0 && (
                <div className="rounded-lg border border-dashed border-border/70 bg-card px-3 py-3 text-center text-xs text-muted-foreground">
                  Belum ada catatan terbaru pada layanan ini.
                </div>
              )}
            </div>
          </div>
        </KobraTabPanel>
      </KobraCard>
    </div>
  );
}
