"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deletePpdbWaveAction,
  togglePpdbWaveAction,
  upsertPpdbWaveAction,
} from "@/actions/ppdb";
import type { PpdbWave, School } from "@/db/schema";
import { formatIdr, formatShortDate } from "@/lib/format";
import { todayIsoDate } from "@/lib/phase1-constants";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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

export function PpdbWavesClient({
  schools,
  waves,
}: {
  schools: School[];
  waves: PpdbWave[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [name, setName] = React.useState("");
  const [academicYear, setAcademicYear] = React.useState("2026/2027");
  const [startDate, setStartDate] = React.useState(todayIsoDate());
  const [endDate, setEndDate] = React.useState("2027-01-31");
  const [quota, setQuota] = React.useState("60");
  const [registrationFee, setRegistrationFee] = React.useState("150000");

  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await upsertPpdbWaveAction({
        schoolId: Number(schoolId),
        name,
        academicYear,
        startDate,
        endDate,
        quota: Number(quota) || 60,
        registrationFee: Number(registrationFee) || 0,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setName("");
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admisi & PPDB"
        title="Gelombang Pendaftaran"
        description="Atur jadwal pembukaan gelombang penerimaan siswa baru, kuota kursi, dan biaya formulir pendaftaran."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Buka Gelombang Baru</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onCreate} className="grid grid-cols-1 gap-3 sm:grid-cols-6">
            <Select value={schoolId} onValueChange={setSchoolId}>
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
            <Input
              placeholder="Nama Gelombang"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="sm:col-span-2"
              required
            />
            <Input
              placeholder="Tahun Ajaran"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              required
            />
            <Input
              type="number"
              min={1}
              value={quota}
              onChange={(e) => setQuota(e.target.value)}
              placeholder="Kuota"
              required
            />
            <Input
              type="number"
              min={0}
              value={registrationFee}
              onChange={(e) => setRegistrationFee(e.target.value)}
              placeholder="Biaya Daftar"
              required
            />
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
            <Button type="submit" disabled={isPending} className="sm:col-span-2">
              {isPending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Plus className="mr-1.5 h-4 w-4" />
              )}
              Simpan Gelombang
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Gelombang &amp; Unit</TableHead>
                  <TableHead>Periode</TableHead>
                  <TableHead className="text-right">Kuota</TableHead>
                  <TableHead className="text-right">Biaya Formulir</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {waves.map((w) => (
                  <TableRow key={w.id}>
                    <TableCell>
                      <div className="font-medium">{w.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {schoolMap.get(w.schoolId) ?? "-"} - TA {w.academicYear}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      {formatShortDate(w.startDate)} - {formatShortDate(w.endDate)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-xs">{w.quota} kursi</TableCell>
                    <TableCell className="text-right tabular-nums text-xs">
                      {formatIdr(w.registrationFee)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={w.isActive ? "default" : "outline"}>
                        {w.isActive ? "Dibuka" : "Ditutup"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              const r = await togglePpdbWaveAction(w.id);
                              if (r.ok) toast.success(r.message);
                              else toast.error(r.message);
                              router.refresh();
                            })
                          }
                        >
                          <Power className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-destructive"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              const r = await deletePpdbWaveAction(w.id);
                              if (r.ok) toast.success(r.message);
                              else toast.error(r.message);
                              router.refresh();
                            })
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
