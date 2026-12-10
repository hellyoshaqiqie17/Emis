"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Palette, Save } from "lucide-react";
import { toast } from "sonner";
import { saveAppThemeAction } from "@/actions/system-admin";
import type { AppThemeSetting } from "@/db/schema";
import {
  SIDEBAR_STYLES,
  THEME_ACCENTS,
  THEME_MODES,
  THEME_RADIUS_PRESETS,
  type AccentPresetKey,
  type RadiusPresetKey,
  type SidebarStyleKey,
  type ThemeModeKey,
} from "@/lib/phase7-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

export function AppThemeClient({
  setting,
}: {
  setting: AppThemeSetting;
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();

  const [accentPreset, setAccentPreset] = React.useState<AccentPresetKey>(
    (setting.accentPreset as AccentPresetKey) ?? "EMERALD",
  );
  const [radiusPreset, setRadiusPreset] = React.useState<RadiusPresetKey>(
    (setting.radiusPreset as RadiusPresetKey) ?? "MD",
  );
  const [sidebarStyle, setSidebarStyle] = React.useState<SidebarStyleKey>(
    (setting.sidebarStyle as SidebarStyleKey) ?? "INSET",
  );
  const [defaultMode, setDefaultMode] = React.useState<ThemeModeKey>(
    (setting.defaultMode as ThemeModeKey) ?? "SYSTEM",
  );

  const selectedAccent =
    THEME_ACCENTS.find((a) => a.key === accentPreset) ?? THEME_ACCENTS[0];
  const selectedRadius =
    THEME_RADIUS_PRESETS.find((r) => r.key === radiusPreset) ?? THEME_RADIUS_PRESETS[1];

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveAppThemeAction({
        accentPreset,
        radiusPreset,
        sidebarStyle,
        defaultMode,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Konfigurasi Sistem (IT)"
        title="Tema Dasbor"
        description="Sesuaikan palet aksen utama, tingkat kelengkungan sudut kartu, tata letak bilah samping, dan mode tampilan."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Palette className="h-4 w-4 text-primary" />
              Preferensi Visual Global
            </CardTitle>
            <CardDescription>
              Diterapkan langsung di seluruh ruang kerja dasbor aplikasi.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSave} className="space-y-6">
              <div className="space-y-2.5">
                <Label>Aksen Warna Utama (WCAG AA)</Label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {THEME_ACCENTS.map((item) => {
                    const active = accentPreset === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setAccentPreset(item.key)}
                        className={`flex items-center justify-between rounded-xl border p-3 text-left text-xs transition ${
                          active
                            ? "border-primary bg-primary/5 ring-1 ring-primary"
                            : "border-border hover:bg-muted/50"
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span
                            className="size-5 shrink-0 rounded-full border border-black/10"
                            style={{ backgroundColor: item.lightPrimary }}
                          />
                          <span className="font-medium">{item.label}</span>
                        </span>
                        {active && <Check className="size-4 text-primary" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <Label>Kelengkungan Sudut Komponen (Border Radius)</Label>
                <div className="grid grid-cols-3 gap-2.5">
                  {THEME_RADIUS_PRESETS.map((r) => (
                    <button
                      key={r.key}
                      type="button"
                      onClick={() => setRadiusPreset(r.key)}
                      className={`rounded-lg border p-3 text-xs font-medium transition ${
                        radiusPreset === r.key
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-border hover:bg-muted/50"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Gaya Bilah Samping (Sidebar)</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {SIDEBAR_STYLES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setSidebarStyle(st)}
                        className={`rounded-lg border px-3 py-2.5 text-xs font-medium transition ${
                          sidebarStyle === st
                            ? "border-primary bg-primary/5 ring-1 ring-primary"
                            : "border-border hover:bg-muted/50"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Mode Bawaan Sistem</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {THEME_MODES.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDefaultMode(m)}
                        className={`rounded-lg border px-2 py-2.5 text-xs font-medium transition ${
                          defaultMode === m
                            ? "border-primary bg-primary/5 ring-1 ring-primary"
                            : "border-border hover:bg-muted/50"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-4 w-4" />
                )}
                Simpan &amp; Terapkan Tema
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pratinjau Langsung</CardTitle>
            <CardDescription>Simulasi kartu, badge, dan tombol utama.</CardDescription>
          </CardHeader>
          <CardContent>
            <div
              className="space-y-4 border border-border bg-card p-5 shadow-sm"
              style={{ borderRadius: selectedRadius.cssValue }}
            >
              <div className="flex items-center justify-between">
                <Badge
                  style={{
                    backgroundColor: selectedAccent.lightAccent,
                    color: selectedAccent.lightAccentFg,
                    borderRadius: selectedRadius.cssValue,
                  }}
                >
                  {selectedAccent.key}
                </Badge>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {sidebarStyle} / {defaultMode}
                </span>
              </div>
              <div>
                <h3 className="text-sm font-semibold">Smart Cendekia UI</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Kartu mengikuti radius {selectedRadius.cssValue} dan warna aksen{" "}
                  {selectedAccent.lightPrimary}.
                </p>
              </div>
              <button
                type="button"
                className="w-full px-4 py-2 text-xs font-semibold text-white"
                style={{
                  backgroundColor: selectedAccent.lightPrimary,
                  borderRadius: selectedRadius.cssValue,
                }}
              >
                Tombol Aksi Utama
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
