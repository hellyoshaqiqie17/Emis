"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, ClipboardList, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteBkCaseAction,
  updateBkCaseAction,
} from "@/actions/bk-eoffice";
import type { BkCase, BkRule, Classroom, School } from "@/db/schema";
import { BK_CASE_STATUSES, type BkCaseStatus } from "@/lib/phase5-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";

type StudentRow = {
  profileId: number;
  schoolId: number;
  classroomId: number | null;
  nis: string;
  name: string;
};

export function BkDashboardClient({
  schools,
  classrooms,
  students,
  rules,
  cases,
}: {
  schools: School[];
  classrooms: Classroom[];
  students: StudentRow[];
  rules: BkRule[];
  cases: BkCase[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("ALL");

  const [editing, setEditing] = React.useState<BkCase | null>(null);
  const [nextStatus, setNextStatus] = React.useState<BkCaseStatus>("PEMBINAAN");
  const [nextFollowUp, setNextFollowUp] = React.useState("");

  const studentMap = React.useMemo(
    () => new Map(students.map((s) => [s.profileId, s])),
    [students],
  );
  const classMap = React.useMemo(
    () => new Map(classrooms.map((c) => [c.id, c.name])),
    [classrooms],
  );
  const ruleMap = React.useMemo(() => new Map(rules.map((r) => [r.id, r])), [rules]);
  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);

  const pointsByStudent = React.useMemo(() => {
    const map = new Map<number, { total: number; count: number }>();
    for (const c of cases) {
      const cur = map.get(c.studentProfileId) ?? { total: 0, count: 0 };
      cur.total += c.points;
      cur.count += 1;
      map.set(c.studentProfileId, cur);
    }
    return Array.from(map.entries())
      .map(([studentProfileId, stat]) => ({
        student: studentMap.get(studentProfileId),
        studentProfileId,
        ...stat,
      }))
      .sort((a, b) => b.total - a.total);
  }, [cases, studentMap]);

  const kpi = React.useMemo(() => {
    const total = cases.length;
    const pembinaan = cases.filter((c) => c.status !== "SELESAI").length;
    const selesai = cases.filter((c) => c.status === "SELESAI").length;
    const highRisk = pointsByStudent.filter((p) => p.total >= 50).length;
    return { total, pembinaan, selesai, highRisk };
  }, [cases, pointsByStudent]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return cases.filter((c) => {
      if (statusFilter !== "ALL" && c.status !== statusFilter) return false;
      if (q) {
        const sName = studentMap.get(c.studentProfileId)?.name.toLowerCase() ?? "";
        const rName = c.ruleId ? ruleMap.get(c.ruleId)?.name.toLowerCase() ?? "" : "";
        if (!sName.includes(q) && !rName.includes(q) && !c.chronology.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [cases, statusFilter, search, studentMap, ruleMap]);

  const openEdit = (c: BkCase) => {
    setEditing(c);
    setNextStatus(c.status as BkCaseStatus);
    setNextFollowUp(c.followUp ?? "");
  };

  const onSaveUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    startTransition(async () => {
      const res = await updateBkCaseAction({
        id: editing.id,
        status: nextStatus,
        followUp: nextFollowUp,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setEditing(null);
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Bimbingan Konseling"
        title="Dasbor BK"
        description="Pemantauan kedisiplinan peserta didik, akumulasi poin pelanggaran, dan riwayat pembinaan konselor."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link href="/kesiswaan/bk/master">Master Tata Tertib</Link>
            </Button>
            <Button asChild>
              <Link href="/kesiswaan/bk/create">
                <Plus className="mr-1.5 h-4 w-4" />
                Catat Kasus Siswa
              </Link>
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Total Catatan Kasus
              <ClipboardList className="h-4 w-4 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{kpi.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Dalam Pembinaan / Tercatat
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {kpi.pembinaan}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Pembinaan Selesai
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{kpi.selesai}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Siswa Poin {">="} 50
              <AlertTriangle className="h-4 w-4 text-destructive" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums text-destructive">{kpi.highRisk}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Log Catatan Kasus & Pembinaan</CardTitle>
            <CardDescription>Klik Ubah Status untuk memperbarui catatan tindak lanjut konseling.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <Input
                placeholder="Cari nama siswa, tata tertib, atau kronologi..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="max-w-sm"
              />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full sm:w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Status</SelectItem>
                  {BK_CASE_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="overflow-x-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Siswa & Kelas</TableHead>
                    <TableHead>Pelanggaran & Waktu</TableHead>
                    <TableHead className="text-right">Poin</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                        Tidak ada kasus BK yang sesuai filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filtered.map((c) => {
                      const stu = studentMap.get(c.studentProfileId);
                      const rule = c.ruleId ? ruleMap.get(c.ruleId) : undefined;
                      return (
                        <TableRow key={c.id}>
                          <TableCell>
                            <div className="font-medium">{stu?.name ?? `Siswa #${c.studentProfileId}`}</div>
                            <div className="text-xs text-muted-foreground">
                              {stu?.classroomId ? classMap.get(stu.classroomId) ?? "-" : "-"} -{" "}
                              {schoolMap.get(c.schoolId) ?? "-"}
                            </div>
                          </TableCell>
                          <TableCell className="max-w-xs text-xs">
                            <div className="font-medium">{rule?.name ?? "Catatan Khusus Konseling"}</div>
                            <div className="line-clamp-2 text-muted-foreground">{c.chronology}</div>
                            <div className="mt-0.5 text-[11px] text-muted-foreground">{c.occurredAt}</div>
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            +{c.points}
                          </TableCell>
                          <TableCell>
                            <Badge variant={c.status === "SELESAI" ? "default" : "secondary"}>
                              {c.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button size="sm" variant="outline" onClick={() => openEdit(c)}>
                                Tindak Lanjut
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="text-destructive"
                                disabled={isPending}
                                onClick={() =>
                                  startTransition(async () => {
                                    const res = await deleteBkCaseAction(c.id);
                                    if (res.ok) toast.success(res.message);
                                    else toast.error(res.message);
                                    router.refresh();
                                  })
                                }
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Akumulasi Poin Tertinggi</CardTitle>
            <CardDescription>Prioritas pembinaan berdasarkan total bobot poin pelanggaran.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {pointsByStudent.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada catatan poin siswa.</p>
            ) : (
              pointsByStudent.slice(0, 6).map((item) => (
                <div
                  key={item.studentProfileId}
                  className="flex items-center justify-between rounded-lg border border-border p-3"
                >
                  <div>
                    <div className="text-sm font-medium">
                      {item.student?.name ?? `Siswa #${item.studentProfileId}`}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {item.count} catatan kasus
                    </div>
                  </div>
                  <Badge variant={item.total >= 50 ? "destructive" : "secondary"}>
                    {item.total} poin
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pembaruan Tindak Lanjut BK</DialogTitle>
            <DialogDescription>
              Catat hasil konseling dan ubah status penanganan siswa.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSaveUpdate} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Status Penanganan</Label>
              <Select
                value={nextStatus}
                onValueChange={(v) => setNextStatus(v as BkCaseStatus)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BK_CASE_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Catatan Tindak Lanjut / Pembinaan</Label>
              <Textarea
                rows={4}
                value={nextFollowUp}
                onChange={(e) => setNextFollowUp(e.target.value)}
                placeholder="Ringkasan konseling individu atau pemanggilan wali..."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Simpan Perubahan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
