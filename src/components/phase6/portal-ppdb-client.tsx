"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, CheckCircle2, FileCheck2, Loader2, MapPin, Save } from "lucide-react";
import { toast } from "sonner";
import { updateMyPpdbApplicationAction } from "@/actions/portals";
import type {
  PpdbApplicant,
  PpdbSelectionExam,
  PpdbSetting,
  PpdbWave,
  School,
} from "@/db/schema";
import { formatShortDate } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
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

export function PortalPpdbClient({
  schools,
  applicants,
  activeApplicant,
  waves,
  settings,
  selectionExams,
}: {
  schools: School[];
  applicants: PpdbApplicant[];
  activeApplicant: PpdbApplicant | null;
  waves: PpdbWave[];
  settings: PpdbSetting[];
  selectionExams: PpdbSelectionExam[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();

  const [originSchool, setOriginSchool] = React.useState(
    activeApplicant?.originSchool ?? "",
  );
  const [address, setAddress] = React.useState(activeApplicant?.address ?? "");
  const [latitude, setLatitude] = React.useState(
    activeApplicant?.latitude !== null && activeApplicant?.latitude !== undefined
      ? String(activeApplicant.latitude)
      : "",
  );
  const [longitude, setLongitude] = React.useState(
    activeApplicant?.longitude !== null && activeApplicant?.longitude !== undefined
      ? String(activeApplicant.longitude)
      : "",
  );
  const [docKk, setDocKk] = React.useState(activeApplicant?.docKk ?? false);
  const [docAkta, setDocAkta] = React.useState(activeApplicant?.docAkta ?? false);
  const [docRapor, setDocRapor] = React.useState(activeApplicant?.docRapor ?? false);
  const [docPhoto, setDocPhoto] = React.useState(activeApplicant?.docPhoto ?? false);

  React.useEffect(() => {
    if (!activeApplicant) return;
    setOriginSchool(activeApplicant.originSchool);
    setAddress(activeApplicant.address);
    setLatitude(
      activeApplicant.latitude !== null ? String(activeApplicant.latitude) : "",
    );
    setLongitude(
      activeApplicant.longitude !== null ? String(activeApplicant.longitude) : "",
    );
    setDocKk(activeApplicant.docKk);
    setDocAkta(activeApplicant.docAkta);
    setDocRapor(activeApplicant.docRapor);
    setDocPhoto(activeApplicant.docPhoto);
  }, [activeApplicant]);

  if (!activeApplicant) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Pintasan Portal"
          title="Portal PPDB Siswa"
          description="Belum ada formulir pendaftaran PPDB yang tertaut pada akun ini."
        />
      </div>
    );
  }

  const targetSchool = schools.find((s) => s.id === activeApplicant.schoolId);
  const wave = waves.find((w) => w.id === activeApplicant.waveId);
  const cfg = settings.find((s) => s.schoolId === activeApplicant.schoolId);

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateMyPpdbApplicationAction({
        applicantId: activeApplicant.id,
        originSchool,
        address,
        latitude: latitude ? Number(latitude) : null,
        longitude: longitude ? Number(longitude) : null,
        docKk,
        docAkta,
        docRapor,
        docPhoto,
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
        eyebrow="Pintasan Portal"
        title="Portal PPDB Siswa"
        description={`Pantau status pendaftaran ${activeApplicant.fullName} (${activeApplicant.registrationNo}) di ${targetSchool?.name ?? "Unit Tujuan"}.`}
        actions={
          applicants.length > 1 && (
            <Select
              value={String(activeApplicant.id)}
              onValueChange={(v) => router.push(`/portal-ppdb/dashboard?applicantId=${v}`)}
            >
              <SelectTrigger className="w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {applicants.map((a) => (
                  <SelectItem key={a.id} value={String(a.id)}>
                    {a.fullName} ({a.registrationNo})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Verifikasi Berkas
              <FileCheck2 className="h-4 w-4 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Badge
              variant={
                activeApplicant.verificationStatus === "VERIFIED"
                  ? "default"
                  : activeApplicant.verificationStatus === "REJECTED"
                    ? "destructive"
                    : "secondary"
              }
            >
              {activeApplicant.verificationStatus}
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Hasil Seleksi Akhir
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant={activeApplicant.selectionStatus === "DITERIMA" ? "default" : "outline"}>
              {activeApplicant.selectionStatus}
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Jarak Zonasi Terhitung
              <MapPin className="h-4 w-4 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">
              {activeApplicant.distanceKm !== null ? `${activeApplicant.distanceKm} km` : "-"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Gelombang &amp; Jalur
              <CalendarCheck className="h-4 w-4 text-muted-foreground" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm font-semibold">{activeApplicant.track}</p>
            <p className="text-xs text-muted-foreground">{wave?.name ?? "Umum"}</p>
          </CardContent>
        </Card>
      </div>

      {cfg?.announcementNote && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="pt-5 text-xs leading-relaxed">
            <span className="font-semibold text-primary">Pengumuman Panitia PPDB: </span>
            {cfg.announcementNote}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Kelengkapan Data &amp; Berkas Calon Siswa</CardTitle>
            <CardDescription>
              Perbarui domisili, koordinat rumah, dan konfirmasi berkas pendaftaran Anda.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSave} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Asal Sekolah</Label>
                <Input
                  value={originSchool}
                  onChange={(e) => setOriginSchool(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Alamat Domisili</Label>
                <Input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Latitude Rumah</Label>
                  <Input value={latitude} onChange={(e) => setLatitude(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Longitude Rumah</Label>
                  <Input value={longitude} onChange={(e) => setLongitude(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-border p-3 sm:grid-cols-4">
                <label className="flex items-center gap-2 text-xs">
                  <Checkbox checked={docKk} onCheckedChange={(v) => setDocKk(Boolean(v))} />
                  Scan KK
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <Checkbox checked={docAkta} onCheckedChange={(v) => setDocAkta(Boolean(v))} />
                  Akta Lahir
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <Checkbox checked={docRapor} onCheckedChange={(v) => setDocRapor(Boolean(v))} />
                  Scan Rapor
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <Checkbox checked={docPhoto} onCheckedChange={(v) => setDocPhoto(Boolean(v))} />
                  Pas Foto
                </label>
              </div>
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-4 w-4" />
                )}
                Simpan Pembaruan Berkas
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Jadwal Ujian Seleksi</CardTitle>
            <CardDescription>Agenda tes seleksi masuk pada unit pilihan.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {selectionExams.length === 0 ? (
              <p className="text-xs text-muted-foreground">Belum ada jadwal tes masuk.</p>
            ) : (
              selectionExams.map((ex) => (
                <div key={ex.id} className="rounded-lg border border-border p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{ex.title}</span>
                    <Badge variant="outline">{ex.status}</Badge>
                  </div>
                  <p className="text-muted-foreground">
                    {formatShortDate(ex.examDate)} pukul {ex.startTime} ({ex.durationMinutes} menit)
                  </p>
                  <p className="text-muted-foreground">Lokasi: {ex.roomName ?? "Lab CBT"}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
