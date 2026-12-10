"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Calculator, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { saveLibrarySettingsAction } from "@/actions/library-assets";
import type { LibrarySetting, School } from "@/db/schema";
import { formatIdr } from "@/lib/format";
import {
  FINE_BILLING_LABEL,
  FINE_BILLING_TYPES,
  type FineBillingType,
} from "@/lib/phase5-helpers";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function LibrarySettingsClient({
  schools,
  settings,
}: {
  schools: School[];
  settings: LibrarySetting[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));

  const getSettingFor = React.useCallback(
    (sid: number) => settings.find((s) => s.schoolId === sid),
    [settings],
  );

  const initial = getSettingFor(Number(schoolId));
  const [finePerDay, setFinePerDay] = React.useState(String(initial?.finePerDay ?? 1000));
  const [maxBooks, setMaxBooks] = React.useState(String(initial?.maxBooks ?? 3));
  const [maxDays, setMaxDays] = React.useState(String(initial?.maxDays ?? 7));
  const [lostBookFine, setLostBookFine] = React.useState(String(initial?.lostBookFine ?? 50000));
  const [fineBillingType, setFineBillingType] = React.useState<FineBillingType>(
    (initial?.fineBillingType as FineBillingType) ?? "TUNAI",
  );
  const [simLateDays, setSimLateDays] = React.useState("4");

  const onSchoolChange = (val: string) => {
    setSchoolId(val);
    const next = getSettingFor(Number(val));
    setFinePerDay(String(next?.finePerDay ?? 1000));
    setMaxBooks(String(next?.maxBooks ?? 3));
    setMaxDays(String(next?.maxDays ?? 7));
    setLostBookFine(String(next?.lostBookFine ?? 50000));
    setFineBillingType((next?.fineBillingType as FineBillingType) ?? "TUNAI");
  };

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveLibrarySettingsAction({
        schoolId: Number(schoolId),
        finePerDay: Number(finePerDay) || 0,
        maxBooks: Number(maxBooks) || 1,
        maxDays: Number(maxDays) || 1,
        lostBookFine: Number(lostBookFine) || 0,
        fineBillingType,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        router.refresh();
      }
    });
  };

  const simFineTotal = Math.max(0, Number(simLateDays) || 0) * (Number(finePerDay) || 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Perpustakaan Digital"
        title="Aturan Perpustakaan"
        description="Tetapkan batas pinjam maksimal, masa peminjaman, tarif denda harian, dan mekanisme penagihan per unit."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Konfigurasi Aturan Unit</CardTitle>
            <CardDescription>
              Pengaturan berlaku otomatis saat mencatat sirkulasi peminjaman dan pengembalian.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSave} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Unit Sekolah</Label>
                <Select value={schoolId} onValueChange={onSchoolChange}>
                  <SelectTrigger>
                    <SelectValue />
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
                  <Label>Denda Keterlambatan / Hari (Rp)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={finePerDay}
                    onChange={(e) => setFinePerDay(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Ganti Rugi Buku Hilang (Rp)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={lostBookFine}
                    onChange={(e) => setLostBookFine(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Maksimal Buku / Siswa</Label>
                  <Input
                    type="number"
                    min={1}
                    max={30}
                    value={maxBooks}
                    onChange={(e) => setMaxBooks(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Masa Pinjam (Hari)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={90}
                    value={maxDays}
                    onChange={(e) => setMaxDays(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Metode Pembayaran Denda</Label>
                  <Select
                    value={fineBillingType}
                    onValueChange={(v) => setFineBillingType(v as FineBillingType)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FINE_BILLING_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {FINE_BILLING_LABEL[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-4 w-4" />
                )}
                Simpan Aturan Perpustakaan
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Calculator className="h-4 w-4 text-primary" />
              Simulasi Denda Langsung
            </CardTitle>
            <CardDescription>
              Hitung estimasi denda otomatis berdasarkan tarif harian yang sedang diatur.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Simulasi Hari Terlambat</Label>
              <Input
                type="number"
                min={0}
                max={365}
                value={simLateDays}
                onChange={(e) => setSimLateDays(e.target.value)}
              />
            </div>

            <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Tarif / Hari</span>
                <span>{formatIdr(Number(finePerDay) || 0)}</span>
              </div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Hari Terlambat</span>
                <span>{Math.max(0, Number(simLateDays) || 0)} hari</span>
              </div>
              <div className="border-t border-border pt-2 flex justify-between items-baseline">
                <span className="text-xs font-medium">Estimasi Total Denda</span>
                <span className="text-lg font-bold tabular-nums text-primary">
                  {formatIdr(simFineTotal)}
                </span>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Metode penagihan aktif:{" "}
              <span className="font-medium text-foreground">
                {FINE_BILLING_LABEL[fineBillingType]}
              </span>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
