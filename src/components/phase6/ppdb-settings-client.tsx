"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { savePpdbSettingsAction } from "@/actions/ppdb";
import type { PpdbSetting, School } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Textarea } from "@/components/ui/textarea";

export function PpdbSettingsClient({
  schools,
  settings,
}: {
  schools: School[];
  settings: PpdbSetting[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));

  const getInitial = React.useCallback(
    (sid: number) => ({
      cfg: settings.find((s) => s.schoolId === sid),
      sch: schools.find((s) => s.id === sid),
    }),
    [settings, schools],
  );

  const first = getInitial(Number(schoolId));
  const [isOpen, setIsOpen] = React.useState(first.cfg?.isOpen ?? true);
  const [maxZoneRadiusKm, setMaxZoneRadiusKm] = React.useState(
    String(first.cfg?.maxZoneRadiusKm ?? 5),
  );
  const [minAverageScore, setMinAverageScore] = React.useState(
    String(first.cfg?.minAverageScore ?? 75),
  );
  const [requireKk, setRequireKk] = React.useState(first.cfg?.requireKk ?? true);
  const [requireAkta, setRequireAkta] = React.useState(first.cfg?.requireAkta ?? true);
  const [requireRapor, setRequireRapor] = React.useState(first.cfg?.requireRapor ?? true);
  const [requirePhoto, setRequirePhoto] = React.useState(first.cfg?.requirePhoto ?? true);
  const [announcementNote, setAnnouncementNote] = React.useState(
    first.cfg?.announcementNote ?? "",
  );
  const [schoolLat, setSchoolLat] = React.useState(String(first.sch?.latitude ?? -6.262));
  const [schoolLng, setSchoolLng] = React.useState(String(first.sch?.longitude ?? 106.811));

  const onSchoolChange = (val: string) => {
    setSchoolId(val);
    const next = getInitial(Number(val));
    setIsOpen(next.cfg?.isOpen ?? true);
    setMaxZoneRadiusKm(String(next.cfg?.maxZoneRadiusKm ?? 5));
    setMinAverageScore(String(next.cfg?.minAverageScore ?? 75));
    setRequireKk(next.cfg?.requireKk ?? true);
    setRequireAkta(next.cfg?.requireAkta ?? true);
    setRequireRapor(next.cfg?.requireRapor ?? true);
    setRequirePhoto(next.cfg?.requirePhoto ?? true);
    setAnnouncementNote(next.cfg?.announcementNote ?? "");
    setSchoolLat(String(next.sch?.latitude ?? -6.262));
    setSchoolLng(String(next.sch?.longitude ?? 106.811));
  };

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await savePpdbSettingsAction({
        schoolId: Number(schoolId),
        isOpen,
        maxZoneRadiusKm: Number(maxZoneRadiusKm) || 5,
        minAverageScore: Number(minAverageScore) || 75,
        requireKk,
        requireAkta,
        requireRapor,
        requirePhoto,
        announcementNote,
        schoolLat: schoolLat.trim() === "" ? undefined : Number(schoolLat),
        schoolLng: schoolLng.trim() === "" ? undefined : Number(schoolLng),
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
        eyebrow="Konfigurasi Sistem & PPDB"
        title="Setting Syarat PPDB"
        description="Atur status pembukaan pendaftaran, radius zonasi maksimal (km), titik koordinat sekolah, serta dokumen wajib."
      />

      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle className="text-base">Parameter Penerimaan Unit Sekolah</CardTitle>
          <CardDescription>
            Koordinat sekolah menjadi acuan penghitungan jarak Haversine pada jalur zonasi.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSave} className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="w-full sm:w-64 space-y-1.5">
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
              <div className="flex items-center gap-3 rounded-lg border border-border px-4 py-2.5">
                <Label htmlFor="ppdb-open" className="text-xs font-medium">
                  Status Pendaftaran Dibuka
                </Label>
                <Switch id="ppdb-open" checked={isOpen} onCheckedChange={setIsOpen} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label>Radius Zonasi (km)</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={maxZoneRadiusKm}
                  onChange={(e) => setMaxZoneRadiusKm(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Min. Rata Rapor</Label>
                <Input
                  type="number"
                  step="0.5"
                  value={minAverageScore}
                  onChange={(e) => setMinAverageScore(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Latitude Sekolah</Label>
                <Input value={schoolLat} onChange={(e) => setSchoolLat(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Longitude Sekolah</Label>
                <Input value={schoolLng} onChange={(e) => setSchoolLng(e.target.value)} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Dokumen Persyaratan Wajib</Label>
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-border p-3 sm:grid-cols-4">
                <label className="flex items-center gap-2 text-xs">
                  <Checkbox checked={requireKk} onCheckedChange={(v) => setRequireKk(Boolean(v))} />
                  Kartu Keluarga
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <Checkbox checked={requireAkta} onCheckedChange={(v) => setRequireAkta(Boolean(v))} />
                  Akta Kelahiran
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <Checkbox checked={requireRapor} onCheckedChange={(v) => setRequireRapor(Boolean(v))} />
                  Rapor Terakhir
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <Checkbox checked={requirePhoto} onCheckedChange={(v) => setRequirePhoto(Boolean(v))} />
                  Pas Foto
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Pengumuman / Pesan untuk Calon Siswa</Label>
              <Textarea
                rows={3}
                value={announcementNote}
                onChange={(e) => setAnnouncementNote(e.target.value)}
              />
            </div>

            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-4 w-4" />
              )}
              Simpan Pengaturan PPDB
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
