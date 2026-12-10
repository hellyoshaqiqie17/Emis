"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { saveSalarySettingAction } from "@/actions/hr-payroll";
import type { HrSalarySetting, School } from "@/db/schema";
import { formatIdr } from "@/lib/format";
import { PAYROLL_ROLE_DEFAULTS } from "@/lib/phase5-helpers";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function HrSalarySettingsClient({
  schools,
  salarySettings,
}: {
  schools: School[];
  salarySettings: HrSalarySetting[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [roleKey, setRoleKey] = React.useState<string>(PAYROLL_ROLE_DEFAULTS[1].roleKey);

  const findCfg = React.useCallback(
    (sid: number, rKey: string) =>
      salarySettings.find((s) => s.schoolId === sid && s.roleKey === rKey),
    [salarySettings],
  );

  const initial = findCfg(Number(schoolId), roleKey);
  const [baseSalary, setBaseSalary] = React.useState(String(initial?.baseSalary ?? 2800000));
  const [positionAllowance, setPositionAllowance] = React.useState(
    String(initial?.positionAllowance ?? 450000),
  );
  const [honorPerJtm, setHonorPerJtm] = React.useState(String(initial?.honorPerJtm ?? 35000));
  const [absencePenaltyPerDay, setAbsencePenaltyPerDay] = React.useState(
    String(initial?.absencePenaltyPerDay ?? 50000),
  );

  const syncForm = (sidStr: string, rKey: string) => {
    const next = findCfg(Number(sidStr), rKey);
    setBaseSalary(String(next?.baseSalary ?? 2500000));
    setPositionAllowance(String(next?.positionAllowance ?? 400000));
    setHonorPerJtm(String(next?.honorPerJtm ?? 35000));
    setAbsencePenaltyPerDay(String(next?.absencePenaltyPerDay ?? 50000));
  };

  const activeRoleLabel =
    PAYROLL_ROLE_DEFAULTS.find((r) => r.roleKey === roleKey)?.roleLabel ?? roleKey;

  const simBase = Number(baseSalary) || 0;
  const simAllow = Number(positionAllowance) || 0;
  const simJtm = 24 * (Number(honorPerJtm) || 0);
  const simPenalty = Number(absencePenaltyPerDay) || 0;

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveSalarySettingAction({
        schoolId: Number(schoolId),
        roleKey,
        roleLabel: activeRoleLabel,
        baseSalary: simBase,
        positionAllowance: simAllow,
        honorPerJtm: Number(honorPerJtm) || 0,
        absencePenaltyPerDay: simPenalty,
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
        eyebrow="Pengaturan Sistem & HRD"
        title="Master Komponen Gaji"
        description="Tetapkan standar gaji pokok, tunjangan jabatan, honor JTM, serta potongan ketidakhadiran per peran dan unit."
        actions={
          <Select
            value={schoolId}
            onValueChange={(v) => {
              setSchoolId(v);
              syncForm(v, roleKey);
            }}
          >
            <SelectTrigger className="w-56">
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
        }
      />

      <Tabs
        value={roleKey}
        onValueChange={(r) => {
          setRoleKey(r);
          syncForm(schoolId, r);
        }}
      >
        <TabsList className="flex h-auto flex-wrap justify-start gap-1">
          {PAYROLL_ROLE_DEFAULTS.map((r) => (
            <TabsTrigger key={r.roleKey} value={r.roleKey}>
              {r.roleLabel}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Standar Komponen: {activeRoleLabel}</CardTitle>
            <CardDescription>
              Dipakai otomatis saat menghitung penggajian bulanan PTK pada peran ini.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSave} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Gaji Pokok Bulanan (Rp)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={baseSalary}
                    onChange={(e) => setBaseSalary(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Tunjangan Jabatan (Rp)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={positionAllowance}
                    onChange={(e) => setPositionAllowance(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Honor per JTM / Jam Pelajaran (Rp)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={honorPerJtm}
                    onChange={(e) => setHonorPerJtm(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Potongan Alpa per Hari (Rp)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={absencePenaltyPerDay}
                    onChange={(e) => setAbsencePenaltyPerDay(e.target.value)}
                    required
                  />
                </div>
              </div>

              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-4 w-4" />
                )}
                Simpan Komponen Jabatan
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Simulasi Take-Home Pay</CardTitle>
            <CardDescription>Estimasi gaji untuk beban 24 JTM/pekan.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs tabular-nums">
            <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Gaji Pokok</span>
                <span>{formatIdr(simBase)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tunjangan Jabatan</span>
                <span>{formatIdr(simAllow)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Honor 24 JTM</span>
                <span>{formatIdr(simJtm)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 font-semibold text-sm text-primary">
                <span>Hadir Penuh (0 Alpa)</span>
                <span>{formatIdr(simBase + simAllow + simJtm)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Jika 1 Hari Alpa</span>
                <span>{formatIdr(Math.max(0, simBase + simAllow + simJtm - simPenalty))}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
