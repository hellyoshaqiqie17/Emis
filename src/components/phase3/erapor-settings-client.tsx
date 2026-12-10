"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { saveEraporSettingsAction } from "@/actions/erapor-master";
import type { AcademicYear, EraporSetting, School } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export function EraporSettingsClient({
  schools,
  academicYears,
  settings,
}: {
  schools: Pick<School, "id" | "name" | "level">[];
  academicYears: Pick<AcademicYear, "id" | "schoolId" | "name" | "semester" | "isActive">[];
  settings: EraporSetting[];
}) {
  const router = useRouter();
  const [schoolId, setSchoolId] = React.useState(schools[0] ? String(schools[0].id) : "");
  const unitYears = React.useMemo(
    () => academicYears.filter((ay) => String(ay.schoolId) === schoolId),
    [academicYears, schoolId],
  );
  const currentSetting = React.useMemo(
    () => settings.find((s) => String(s.schoolId) === schoolId) ?? null,
    [settings, schoolId],
  );

  const [academicYearId, setAcademicYearId] = React.useState("NONE");
  const [activeSemester, setActiveSemester] = React.useState<"GANJIL" | "GENAP">("GANJIL");
  const [periodStart, setPeriodStart] = React.useState("2026-07-13");
  const [periodEnd, setPeriodEnd] = React.useState("2026-12-18");
  const [reportIssueDate, setReportIssueDate] = React.useState("2026-12-19");
  const [issueCity, setIssueCity] = React.useState("Jakarta");
  const [principalNote, setPrincipalNote] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  React.useEffect(() => {
    const defAy = unitYears.find((y) => y.isActive) ?? unitYears[0];
    setAcademicYearId(
      currentSetting?.academicYearId
        ? String(currentSetting.academicYearId)
        : defAy
          ? String(defAy.id)
          : "NONE",
    );
    setActiveSemester(currentSetting?.activeSemester ?? "GANJIL");
    setPeriodStart(currentSetting?.periodStart ?? "2026-07-13");
    setPeriodEnd(currentSetting?.periodEnd ?? "2026-12-18");
    setReportIssueDate(currentSetting?.reportIssueDate ?? "2026-12-19");
    setIssueCity(currentSetting?.issueCity ?? "Jakarta");
    setPrincipalNote(currentSetting?.principalNote ?? "");
  }, [currentSetting, unitYears, schoolId]);

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveEraporSettingsAction({
        schoolId: Number(schoolId),
        academicYearId: academicYearId === "NONE" ? null : Number(academicYearId),
        activeSemester,
        periodStart,
        periodEnd,
        reportIssueDate,
        issueCity,
        principalNote,
      });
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
        eyebrow="Konfigurasi Sistem"
        title="Pengaturan E-Rapor"
        description="Atur tahun pelajaran aktif, semester berjalan, periode penilaian, dan kota/tanggal penerbitan rapor."
      />

      <div className="flex flex-wrap gap-2">
        {schools.map((s) => (
          <Button
            key={s.id}
            type="button"
            variant={String(s.id) === schoolId ? "default" : "outline"}
            size="sm"
            onClick={() => setSchoolId(String(s.id))}
            className="h-9 rounded-lg text-xs"
          >
            {s.name}
          </Button>
        ))}
      </div>

      <form
        onSubmit={onSave}
        className="max-w-3xl space-y-4 rounded-xl border border-border/80 bg-card p-6 ag-card-shadow"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs">Tahun Ajaran</Label>
            <Select value={academicYearId} onValueChange={setAcademicYearId}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Pilih tahun ajaran" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Sesuai Tahun Aktif Unit</SelectItem>
                {unitYears.map((ay) => (
                  <SelectItem key={ay.id} value={String(ay.id)}>
                    {ay.name} ({ay.semester})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Semester Aktif</Label>
            <Select
              value={activeSemester}
              onValueChange={(v) => setActiveSemester(v as "GANJIL" | "GENAP")}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="GANJIL">Semester Ganjil</SelectItem>
                <SelectItem value="GENAP">Semester Genap</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Periode Mulai</Label>
            <Input
              type="date"
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
              required
              className="h-9 font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Periode Selesai</Label>
            <Input
              type="date"
              value={periodEnd}
              onChange={(e) => setPeriodEnd(e.target.value)}
              required
              className="h-9 font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Tanggal Pembagian Rapor</Label>
            <Input
              type="date"
              value={reportIssueDate}
              onChange={(e) => setReportIssueDate(e.target.value)}
              required
              className="h-9 font-mono text-xs"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Tempat Penerbitan (Kota)</Label>
          <Input
            value={issueCity}
            onChange={(e) => setIssueCity(e.target.value)}
            required
            className="h-9 max-w-sm text-xs"
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Catatan Resmi Kepala Sekolah (Opsional)</Label>
          <Textarea
            value={principalNote}
            onChange={(e) => setPrincipalNote(e.target.value)}
            rows={2}
            className="text-xs"
          />
        </div>

        <div className="flex justify-end border-t border-border/70 pt-4">
          <Button type="submit" size="sm" disabled={isPending} className="h-9 gap-1.5 rounded-lg text-xs">
            {isPending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Save className="size-3.5" aria-hidden="true" />
            )}
            Simpan Perubahan
          </Button>
        </div>
      </form>
    </div>
  );
}
