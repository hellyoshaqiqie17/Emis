"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Play,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { autoGenerateScheduleAction } from "@/actions/timetable";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type SchoolPrereq = {
  id: number;
  name: string;
  level: string;
  activeYearLabel: string | null;
  slotCount: number;
  assignmentCount: number;
  scheduleCount: number;
};

export function AutoTimetableClient({
  schools,
}: {
  schools: SchoolPrereq[];
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [isPending, startTransition] = React.useTransition();

  const current = schools.find((s) => String(s.id) === selectedId);
  const ready =
    current &&
    Boolean(current.activeYearLabel) &&
    current.slotCount > 0 &&
    current.assignmentCount > 0;

  const onRun = () => {
    if (!current) return;
    startTransition(async () => {
      const res = await autoGenerateScheduleAction(current.id);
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
        eyebrow="MANAJEMEN KBM · THE CORE ENGINE"
        title="Smart Auto-Timetabling"
        description="Mesin penyusun jadwal pelajaran otomatis bebas bentrok guru, kelas, dan ruangan."
        actions={
          <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 text-xs">
            <Link href="/akademik/jadwal">
              Lihat Hasil Jadwal
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        }
      />

      <Card className="gap-5 py-6 ag-card-shadow">
        <CardHeader className="px-6 pb-0">
          <CardTitle className="font-display text-base">
            Verifikasi Prasyarat Generator
          </CardTitle>
          <CardDescription className="text-xs">
            Pastikan 3 indikator di bawah ini terpenuhi pada lembaga yang
            dipilih sebelum menjalankan mesin penyusun jadwal.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5 px-6">
          <div className="max-w-sm space-y-1.5">
            <Label htmlFor="ag-school" className="text-xs font-medium">
              Pilih Lembaga yang akan di-Generate Jadwalnya:
            </Label>
            <Select value={selectedId} onValueChange={setSelectedId}>
              <SelectTrigger id="ag-school">
                <SelectValue placeholder="-- PILIH LEMBAGA --" />
              </SelectTrigger>
              <SelectContent>
                {schools.map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    {s.name} ({s.level})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {current && (
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-border/80 bg-background/70 p-4">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>1. Tahun Ajaran Aktif</span>
                  {current.activeYearLabel ? (
                    <CheckCircle2 className="size-4 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <XCircle className="size-4 text-destructive" aria-hidden="true" />
                  )}
                </div>
                <div className="mt-2 font-mono text-xs text-muted-foreground">
                  {current.activeYearLabel ?? "Belum diaktifkan"}
                </div>
              </div>

              <div className="rounded-xl border border-border/80 bg-background/70 p-4">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>2. Master Jam Pelajaran</span>
                  {current.slotCount > 0 ? (
                    <CheckCircle2 className="size-4 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <XCircle className="size-4 text-destructive" aria-hidden="true" />
                  )}
                </div>
                <div className="mt-2 font-mono text-xs text-muted-foreground">
                  {current.slotCount} Slot KBM tersedia
                </div>
              </div>

              <div className="rounded-xl border border-border/80 bg-background/70 p-4">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>3. Beban Tugas Mengajar</span>
                  {current.assignmentCount > 0 ? (
                    <CheckCircle2 className="size-4 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <XCircle className="size-4 text-destructive" aria-hidden="true" />
                  )}
                </div>
                <div className="mt-2 font-mono text-xs text-muted-foreground">
                  {current.assignmentCount} Penugasan ({current.scheduleCount} JP aktif)
                </div>
              </div>
            </div>
          )}

          <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <strong>Perhatian:</strong> Menekan tombol di bawah ini akan{" "}
              <strong>menghapus seluruh jadwal lama</strong> pada tahun ajaran
              aktif sekolah yang dipilih, lalu menggantinya dengan jadwal baru
              hasil kalkulasi bebas bentrok secara otomatis.
            </div>
          </div>

          <Button
            type="button"
            size="lg"
            disabled={!ready || isPending}
            onClick={onRun}
            className="gap-2 rounded-lg text-sm font-medium"
          >
            {isPending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="size-4" aria-hidden="true" />
            )}
            JALANKAN MESIN GENERATOR
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
