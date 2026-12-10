"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Award, Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";
import {
  autoRankZonasiAction,
  updatePpdbSelectionAction,
} from "@/actions/ppdb";
import type { PpdbApplicant, PpdbSetting, PpdbWave, School } from "@/db/schema";
import {
  computePpdbCompositeScore,
  PPDB_SELECTION_STATUSES,
  type PpdbSelectionStatus,
} from "@/lib/phase6-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

export function PpdbZonasiClient({
  schools,
  waves,
  settings,
  applicants,
}: {
  schools: School[];
  waves: PpdbWave[];
  settings: PpdbSetting[];
  applicants: PpdbApplicant[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [waveId, setWaveId] = React.useState("ALL");

  const settingMap = React.useMemo(
    () => new Map(settings.map((s) => [s.schoolId, s])),
    [settings],
  );

  const rankedRows = React.useMemo(() => {
    const sid = Number(schoolId);
    const maxRadius = settingMap.get(sid)?.maxZoneRadiusKm ?? 5;
    return applicants
      .filter((a) => (!sid || a.schoolId === sid) && (waveId === "ALL" || String(a.waveId ?? "") === waveId))
      .map((a) => ({
        ...a,
        compositeScore: computePpdbCompositeScore({
          track: a.track,
          distanceKm: a.distanceKm,
          maxZoneRadiusKm: maxRadius,
          reportScore: a.reportScore,
          cbtScore: a.cbtScore,
        }),
      }))
      .sort((a, b) => {
        if (b.compositeScore !== a.compositeScore) return b.compositeScore - a.compositeScore;
        return (a.distanceKm ?? 999) - (b.distanceKm ?? 999);
      });
  }, [applicants, schoolId, waveId, settingMap]);

  const onAutoRank = () => {
    startTransition(async () => {
      const res = await autoRankZonasiAction(
        Number(schoolId),
        waveId !== "ALL" ? Number(waveId) : null,
      );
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
        eyebrow="Admisi & PPDB"
        title="Seleksi & Zonasi"
        description="Pemeringkatan pendaftar terverifikasi berbasis jarak koordinat Haversine (km), nilai rapor, dan skor ujian seleksi."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={schoolId}
              onValueChange={(v) => {
                setSchoolId(v);
                setWaveId("ALL");
              }}
            >
              <SelectTrigger className="w-44">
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
            <Select value={waveId} onValueChange={setWaveId}>
              <SelectTrigger className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Gelombang</SelectItem>
                {waves
                  .filter((w) => w.schoolId === Number(schoolId))
                  .map((w) => (
                    <SelectItem key={w.id} value={String(w.id)}>
                      {w.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <Button onClick={onAutoRank} disabled={isPending}>
              {isPending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Award className="mr-1.5 h-4 w-4" />
              )}
              Hitung Pemeringkatan Otomatis
            </Button>
          </div>
        }
      />

      <Card>
        <CardContent className="pt-6">
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Peringkat</TableHead>
                  <TableHead>Nama Pendaftar &amp; Jalur</TableHead>
                  <TableHead className="text-right">Jarak Zonasi</TableHead>
                  <TableHead className="text-right">Rapor / CBT</TableHead>
                  <TableHead className="text-right">Skor Akhir</TableHead>
                  <TableHead>Verifikasi</TableHead>
                  <TableHead>Status Kelulusan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rankedRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                      Belum ada pendaftar PPDB pada unit sekolah ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  rankedRows.map((row, idx) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-mono text-xs font-bold">#{idx + 1}</TableCell>
                      <TableCell>
                        <div className="font-medium">{row.fullName}</div>
                        <div className="text-xs text-muted-foreground">
                          {row.registrationNo} - {row.track}
                        </div>
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-primary" />
                          {row.distanceKm !== null ? `${row.distanceKm} km` : "-"}
                        </span>
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {row.reportScore} / {row.cbtScore ?? "-"}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-primary">
                        {row.compositeScore}
                      </TableCell>
                      <TableCell>
                        <Badge variant={row.verificationStatus === "VERIFIED" ? "default" : "secondary"}>
                          {row.verificationStatus}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Select
                          value={row.selectionStatus}
                          disabled={isPending}
                          onValueChange={(val) =>
                            startTransition(async () => {
                              const r = await updatePpdbSelectionAction({
                                id: row.id,
                                selectionStatus: val as PpdbSelectionStatus,
                              });
                              if (r.ok) toast.success(r.message);
                              else toast.error(r.message);
                              router.refresh();
                            })
                          }
                        >
                          <SelectTrigger className="h-8 w-36 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {PPDB_SELECTION_STATUSES.map((st) => (
                              <SelectItem key={st} value={st}>
                                {st}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
