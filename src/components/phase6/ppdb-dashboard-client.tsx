"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, Loader2, MapPin, Plus, UserCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { createPpdbApplicantAction } from "@/actions/ppdb";
import type { PpdbApplicant, PpdbWave, School } from "@/db/schema";
import { PPDB_TRACKS, type PpdbTrack } from "@/lib/phase6-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function PpdbDashboardClient({
  schools,
  waves,
  applicants,
}: {
  schools: School[];
  waves: PpdbWave[];
  applicants: PpdbApplicant[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [search, setSearch] = React.useState("");
  const [trackFilter, setTrackFilter] = React.useState("ALL");

  const [open, setOpen] = React.useState(false);
  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [waveId, setWaveId] = React.useState("NONE");
  const [fullName, setFullName] = React.useState("");
  const [nisn, setNisn] = React.useState("");
  const [gender, setGender] = React.useState<"L" | "P">("L");
  const [originSchool, setOriginSchool] = React.useState("");
  const [track, setTrack] = React.useState<PpdbTrack>("ZONASI");
  const [parentName, setParentName] = React.useState("");
  const [parentPhone, setParentPhone] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [latitude, setLatitude] = React.useState("-6.2700");
  const [longitude, setLongitude] = React.useState("106.8200");
  const [reportScore, setReportScore] = React.useState("85");

  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);

  const kpi = React.useMemo(() => {
    const total = applicants.length;
    const verified = applicants.filter((a) => a.verificationStatus === "VERIFIED").length;
    const accepted = applicants.filter((a) => a.selectionStatus === "DITERIMA").length;
    const activeQuota = waves
      .filter((w) => w.isActive)
      .reduce((s, w) => s + w.quota, 0);
    return { total, verified, accepted, activeQuota };
  }, [applicants, waves]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return applicants.filter((a) => {
      if (trackFilter !== "ALL" && a.track !== trackFilter) return false;
      if (
        q &&
        !a.fullName.toLowerCase().includes(q) &&
        !a.registrationNo.toLowerCase().includes(q) &&
        !a.originSchool.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [applicants, trackFilter, search]);

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createPpdbApplicantAction({
        schoolId: Number(schoolId),
        waveId: waveId !== "NONE" ? Number(waveId) : null,
        fullName,
        nisn,
        gender,
        originSchool,
        track,
        parentName,
        parentPhone,
        address,
        latitude: latitude ? Number(latitude) : null,
        longitude: longitude ? Number(longitude) : null,
        reportScore: Number(reportScore) || 80,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setOpen(false);
      setFullName("");
      setNisn("");
      setOriginSchool("");
      setParentName("");
      setParentPhone("");
      setAddress("");
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admisi & PPDB"
        title="Dasbor PPDB"
        description="Pantau pendaftar baru lintas jalur masuk, kelengkapan verifikasi berkas, dan kapasitas kuota gelombang."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link href="/ppdb/manage/verifikasi">Verifikasi Berkas</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/ppdb/manage/ranking-zonasi">Seleksi &amp; Zonasi</Link>
            </Button>
            <Button onClick={() => setOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Daftar Calon Siswa
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Total Pendaftar Masuk
              <Users className="h-4 w-4 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{kpi.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Berkas Terverifikasi
              <UserCheck className="h-4 w-4 text-emerald-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {kpi.verified}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Dinyatakan Diterima
              <CheckCircle2 className="h-4 w-4 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{kpi.accepted}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Total Kuota Gelombang Aktif
              <Clock className="h-4 w-4 text-muted-foreground" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{kpi.activeQuota}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Input
              placeholder="Cari nomor daftar, nama siswa, atau asal sekolah..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-sm"
            />
            <Select value={trackFilter} onValueChange={setTrackFilter}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Jalur</SelectItem>
                {PPDB_TRACKS.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>No. Pendaftaran</TableHead>
                  <TableHead>Calon Siswa &amp; Asal</TableHead>
                  <TableHead>Jalur</TableHead>
                  <TableHead className="text-right">Jarak / Rapor</TableHead>
                  <TableHead>Verifikasi</TableHead>
                  <TableHead>Seleksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                      Belum ada pendaftar sesuai filter ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-mono text-xs">{a.registrationNo}</TableCell>
                      <TableCell>
                        <div className="font-medium">{a.fullName}</div>
                        <div className="text-xs text-muted-foreground">
                          {a.originSchool} - {schoolMap.get(a.schoolId) ?? "-"}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{a.track}</Badge>
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        <div className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-muted-foreground" />
                          {a.distanceKm !== null ? `${a.distanceKm} km` : "-"}
                        </div>
                        <div className="text-muted-foreground">Rapor: {a.reportScore}</div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            a.verificationStatus === "VERIFIED"
                              ? "default"
                              : a.verificationStatus === "REJECTED"
                                ? "destructive"
                                : "secondary"
                          }
                        >
                          {a.verificationStatus}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={a.selectionStatus === "DITERIMA" ? "default" : "outline"}>
                          {a.selectionStatus}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Input Pendaftar PPDB Baru</DialogTitle>
            <DialogDescription>
              Sistem menghitung jarak zonasi (Haversine km) otomatis dari koordinat pendaftar ke unit sekolah.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onCreate} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Unit Tujuan</Label>
                <Select
                  value={schoolId}
                  onValueChange={(v) => {
                    setSchoolId(v);
                    setWaveId("NONE");
                  }}
                >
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
              <div className="space-y-1.5">
                <Label>Gelombang</Label>
                <Select value={waveId} onValueChange={setWaveId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Umum / Tanpa Gelombang</SelectItem>
                    {waves
                      .filter((w) => w.schoolId === Number(schoolId))
                      .map((w) => (
                        <SelectItem key={w.id} value={String(w.id)}>
                          {w.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Nama Lengkap</Label>
                <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Jalur Masuk</Label>
                <Select value={track} onValueChange={(v) => setTrack(v as PpdbTrack)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PPDB_TRACKS.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Gender</Label>
                <Select value={gender} onValueChange={(v) => setGender(v as "L" | "P")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="L">Laki-laki</SelectItem>
                    <SelectItem value="P">Perempuan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>NISN (Opsional)</Label>
                <Input value={nisn} onChange={(e) => setNisn(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Rata-rata Rapor</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={reportScore}
                  onChange={(e) => setReportScore(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Asal Sekolah</Label>
              <Input value={originSchool} onChange={(e) => setOriginSchool(e.target.value)} required />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nama Orang Tua / Wali</Label>
                <Input value={parentName} onChange={(e) => setParentName(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>WhatsApp Wali</Label>
                <Input value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} required />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Alamat Domisili</Label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} required />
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

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Simpan Pendaftar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
