"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCircle2, HeartHandshake, User, Wallet } from "lucide-react";
import type {
  BkCase,
  BkRule,
  Classroom,
  PublicPost,
  StudentBill,
} from "@/db/schema";
import { formatIdr, formatShortDate } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type AttendanceRow = {
  id: number;
  date: string;
  status: string;
  source: string;
  notes: string | null;
};

type ChildSummary = {
  profileId: number;
  userId: number;
  schoolId: number;
  classroomId: number | null;
  nis: string;
  name: string;
};

export function PortalOrangtuaClient({
  childrenList,
  activeChild,
  classroom,
  bills,
  attendances,
  bkCases,
  bkRules,
  announcements,
}: {
  childrenList: ChildSummary[];
  activeChild: ChildSummary | null;
  classroom: Classroom | null;
  bills: StudentBill[];
  attendances: AttendanceRow[];
  bkCases: BkCase[];
  bkRules: BkRule[];
  announcements: PublicPost[];
}) {
  const router = useRouter();
  const ruleMap = React.useMemo(() => new Map(bkRules.map((r) => [r.id, r.name])), [bkRules]);

  if (!activeChild) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Pintasan Portal"
          title="Portal Orang Tua / Wali"
          description="Belum ada data putra/putri yang ditautkan pada akun wali."
        />
      </div>
    );
  }

  const totalUnpaid = bills
    .filter((b) => b.status !== "LUNAS")
    .reduce((s, b) => s + Math.max(0, b.amount - b.paidAmount), 0);
  const hadirCount = attendances.filter(
    (a) => a.status === "HADIR" || a.status === "TERLAMBAT",
  ).length;
  const totalBkPoints = bkCases.reduce((s, c) => s + c.points, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pintasan Portal"
        title="Portal Orang Tua / Wali"
        description={`Pemantauan akademik, kehadiran harian, tagihan SPP, dan bimbingan konseling untuk ${activeChild.name}.`}
        actions={
          childrenList.length > 1 && (
            <Select
              value={String(activeChild.profileId)}
              onValueChange={(v) => router.push(`/orangtua/dashboard?studentId=${v}`)}
            >
              <SelectTrigger className="w-60">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {childrenList.map((ch) => (
                  <SelectItem key={ch.profileId} value={String(ch.profileId)}>
                    {ch.name} ({ch.nis})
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
              Identitas Siswa
              <User className="h-4 w-4 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-semibold">{activeChild.name}</p>
            <p className="text-xs text-muted-foreground">
              {classroom?.name ?? "-"} - NIS {activeChild.nis}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Tagihan Belum Lunas
              <Wallet className="h-4 w-4 text-amber-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{formatIdr(totalUnpaid)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Kehadiran Tercatat
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">
              {hadirCount} / {attendances.length} hari
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Poin Kedisiplinan BK
              <HeartHandshake className="h-4 w-4 text-muted-foreground" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{totalBkPoints} poin</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="tagihan" className="space-y-4">
        <TabsList>
          <TabsTrigger value="tagihan">Riwayat Tagihan ({bills.length})</TabsTrigger>
          <TabsTrigger value="presensi">Presensi Harian ({attendances.length})</TabsTrigger>
          <TabsTrigger value="bk">Konseling &amp; Pengumuman</TabsTrigger>
        </TabsList>

        <TabsContent value="tagihan">
          <Card>
            <CardContent className="pt-6">
              <div className="overflow-x-auto rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tagihan</TableHead>
                      <TableHead>Jatuh Tempo</TableHead>
                      <TableHead className="text-right">Nominal</TableHead>
                      <TableHead className="text-right">Terbayar</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {bills.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">
                          Tidak ada catatan tagihan administrasi.
                        </TableCell>
                      </TableRow>
                    ) : (
                      bills.map((b) => (
                        <TableRow key={b.id}>
                          <TableCell className="font-medium">{b.title}</TableCell>
                          <TableCell className="text-xs">{formatShortDate(b.dueDate)}</TableCell>
                          <TableCell className="text-right text-xs tabular-nums">
                            {formatIdr(b.amount)}
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums">
                            {formatIdr(b.paidAmount)}
                          </TableCell>
                          <TableCell>
                            <Badge variant={b.status === "LUNAS" ? "default" : "secondary"}>
                              {b.status}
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
        </TabsContent>

        <TabsContent value="presensi">
          <Card>
            <CardContent className="pt-6">
              <div className="overflow-x-auto rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Sumber Scan</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Keterangan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attendances.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="py-6 text-center text-sm text-muted-foreground">
                          Belum ada log presensi siswa.
                        </TableCell>
                      </TableRow>
                    ) : (
                      attendances.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell className="font-medium">{formatShortDate(a.date)}</TableCell>
                          <TableCell className="text-xs">{a.source}</TableCell>
                          <TableCell>
                            <Badge variant={a.status === "HADIR" ? "default" : "secondary"}>
                              {a.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {a.notes ?? "-"}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="bk">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Catatan Bimbingan Konseling</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {bkCases.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Tidak ada catatan kasus kedisiplinan.</p>
                ) : (
                  bkCases.map((c) => (
                    <div key={c.id} className="rounded-lg border border-border p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">
                          {c.ruleId ? ruleMap.get(c.ruleId) ?? "Konseling" : "Catatan Konseling"}
                        </span>
                        <Badge variant="outline">{c.status}</Badge>
                      </div>
                      <p className="text-muted-foreground">{c.chronology}</p>
                      {c.followUp && <p className="text-primary">Tindak lanjut: {c.followUp}</p>}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Bell className="h-4 w-4 text-primary" />
                  Pengumuman Sekolah Terbaru
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {announcements.map((p) => (
                  <div key={p.id} className="rounded-lg border border-border p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between text-muted-foreground">
                      <Badge variant="outline">{p.category}</Badge>
                      <span>{formatShortDate(p.publishedDate)}</span>
                    </div>
                    <CardDescription className="font-semibold text-foreground">
                      {p.title}
                    </CardDescription>
                    <p className="text-muted-foreground">{p.summary}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
