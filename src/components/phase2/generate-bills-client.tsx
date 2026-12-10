"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { FilePlus2, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteBillAction, generateBillsAction } from "@/actions/finance";
import type { Classroom, FeeCategory, School } from "@/db/schema";
import { formatIdr } from "@/lib/format";
import { todayIsoDate } from "@/lib/phase1-constants";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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

export type BillTableRow = {
  id: number;
  studentName: string;
  nis: string;
  schoolName: string;
  title: string;
  amount: number;
  paidAmount: number;
  dueDate: string;
  status: "BELUM_LUNAS" | "CICILAN" | "LUNAS";
};

export function GenerateBillsClient({
  schools,
  feeCategories,
  classrooms,
  students,
  recentBills,
}: {
  schools: Pick<School, "id" | "name">[];
  feeCategories: FeeCategory[];
  classrooms: Pick<Classroom, "id" | "name" | "schoolId">[];
  students: Array<{ id: number; name: string; nis: string; schoolId: number }>;
  recentBills: BillTableRow[];
}) {
  const router = useRouter();
  const [schoolId, setSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [feeCategoryId, setFeeCategoryId] = React.useState("");
  const [targetType, setTargetType] = React.useState<"CLASSROOM" | "INDIVIDUAL">(
    "CLASSROOM",
  );
  const [classroomId, setClassroomId] = React.useState("ALL");
  const [studentProfileId, setStudentProfileId] = React.useState("");
  const [periodLabel, setPeriodLabel] = React.useState(
    todayIsoDate().slice(0, 7),
  );
  const [dueDate, setDueDate] = React.useState(todayIsoDate());
  const [isPending, startTransition] = React.useTransition();

  const unitFees = React.useMemo(
    () => feeCategories.filter((f) => String(f.schoolId) === schoolId),
    [feeCategories, schoolId],
  );
  const unitClasses = React.useMemo(
    () => classrooms.filter((c) => String(c.schoolId) === schoolId),
    [classrooms, schoolId],
  );
  const unitStudents = React.useMemo(
    () => students.filter((s) => String(s.schoolId) === schoolId),
    [students, schoolId],
  );

  React.useEffect(() => {
    setFeeCategoryId(unitFees[0] ? String(unitFees[0].id) : "");
    setClassroomId("ALL");
    setStudentProfileId(unitStudents[0] ? String(unitStudents[0].id) : "");
  }, [schoolId, unitFees, unitStudents]);

  const onGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await generateBillsAction({
        schoolId,
        feeCategoryId,
        targetType,
        classroomId,
        studentProfileId,
        periodLabel,
        dueDate,
      });
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onDelete = (id: number) => {
    startTransition(async () => {
      const res = await deleteBillAction(id);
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
        eyebrow="ADMINISTRASI PEMBAYARAN · ANTI-DUPLIKAT"
        title="Generate Tagihan Siswa"
        description="Buat tagihan massal per kelas atau individual berdasarkan Pos Biaya, Smart Tarif & subsidi siswa."
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="gap-4 py-5 ag-card-shadow lg:col-span-7">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="flex items-center gap-2 font-display text-base">
              <FilePlus2 className="size-4 text-primary" aria-hidden="true" />
              Formulir Tagihan
            </CardTitle>
            <CardDescription className="text-xs">
              Siswa yang sudah memiliki tagihan untuk jenis &amp; periode yang
              sama akan dilewati otomatis.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5">
            <form onSubmit={onGenerate} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="gt-sch" className="text-xs">Unit Sekolah Target *</Label>
                  <Select value={schoolId} onValueChange={setSchoolId}>
                    <SelectTrigger id="gt-sch"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {schools.map((s) => (
                        <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="gt-fee" className="text-xs">Jenis Tagihan (Pos Biaya) *</Label>
                  <Select value={feeCategoryId} onValueChange={setFeeCategoryId}>
                    <SelectTrigger id="gt-fee"><SelectValue placeholder="-- Pilih Pos Biaya --" /></SelectTrigger>
                    <SelectContent>
                      {unitFees.map((f) => (
                        <SelectItem key={f.id} value={String(f.id)}>
                          {f.name} ({formatIdr(f.defaultAmount)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs">Target Tagihan *</Label>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant={targetType === "CLASSROOM" ? "default" : "outline"}
                      size="sm"
                      onClick={() => setTargetType("CLASSROOM")}
                      className="flex-1 text-xs"
                    >
                      Per Kelas / Massal
                    </Button>
                    <Button
                      type="button"
                      variant={targetType === "INDIVIDUAL" ? "default" : "outline"}
                      size="sm"
                      onClick={() => setTargetType("INDIVIDUAL")}
                      className="flex-1 text-xs"
                    >
                      Per Siswa
                    </Button>
                  </div>
                </div>

                {targetType === "CLASSROOM" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="gt-cls" className="text-xs">Pilih Kelas</Label>
                    <Select value={classroomId} onValueChange={setClassroomId}>
                      <SelectTrigger id="gt-cls"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">-- SEMUA KELAS (SATU SEKOLAH) --</SelectItem>
                        {unitClasses.map((c) => (
                          <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label htmlFor="gt-st" className="text-xs">Pilih Siswa *</Label>
                    <Select value={studentProfileId} onValueChange={setStudentProfileId}>
                      <SelectTrigger id="gt-st"><SelectValue placeholder="-- Pilih Siswa --" /></SelectTrigger>
                      <SelectContent>
                        {unitStudents.map((s) => (
                          <SelectItem key={s.id} value={String(s.id)}>
                            {s.name} ({s.nis})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="gt-per" className="text-xs">Periode (Mis. 2026-12) *</Label>
                  <Input id="gt-per" required value={periodLabel} onChange={(e) => setPeriodLabel(e.target.value)} className="font-mono text-xs" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="gt-due" className="text-xs">Jatuh Tempo *</Label>
                  <Input id="gt-due" type="date" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="font-mono text-xs" />
                </div>
              </div>

              <Button type="submit" disabled={isPending || !feeCategoryId} className="gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                Proses Generate Tagihan
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="gap-4 py-5 ag-card-shadow lg:col-span-5">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="flex items-center gap-2 font-display text-base">
              <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
              Statistik Unit &amp; Panduan
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 px-5 text-xs text-muted-foreground">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border/70 bg-background/60 p-3">
                <div>Total Siswa Aktif</div>
                <div className="mt-1 font-mono text-lg font-semibold text-foreground">
                  {unitStudents.length} Siswa
                </div>
              </div>
              <div className="rounded-xl border border-border/70 bg-background/60 p-3">
                <div>Jumlah Rombel</div>
                <div className="mt-1 font-mono text-lg font-semibold text-foreground">
                  {unitClasses.length} Kelas
                </div>
              </div>
            </div>
            <ul className="list-disc space-y-1.5 pl-4 leading-relaxed">
              <li>Nominal otomatis membaca matriks <strong>Smart Tarif</strong> jika siswa memiliki kategori tarif khusus.</li>
              <li>Diskon <strong>Subsidi SPP (%)</strong> pada Buku Induk otomatis memotong tagihan.</li>
              <li>Fitur <strong>Anti-Duplikat</strong> mencegah tagihan ganda untuk periode yang sama.</li>
            </ul>
          </CardContent>
        </Card>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="text-xs">Siswa</TableHead>
              <TableHead className="text-xs">Nama Tagihan</TableHead>
              <TableHead className="text-xs">Jatuh Tempo</TableHead>
              <TableHead className="text-right text-xs">Tagihan</TableHead>
              <TableHead className="text-right text-xs">Terbayar</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {recentBills.map((b) => (
              <TableRow key={b.id}>
                <TableCell>
                  <div className="text-xs font-medium">{b.studentName}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    NIS {b.nis} · {b.schoolName}
                  </div>
                </TableCell>
                <TableCell className="text-xs">{b.title}</TableCell>
                <TableCell className="font-mono text-xs">{b.dueDate}</TableCell>
                <TableCell className="text-right font-mono text-xs">
                  {formatIdr(b.amount)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs">
                  {formatIdr(b.paidAmount)}
                </TableCell>
                <TableCell>
                  <Badge
                    variant={
                      b.status === "LUNAS"
                        ? "default"
                        : b.status === "CICILAN"
                          ? "secondary"
                          : "destructive"
                    }
                    className="text-[10px]"
                  >
                    {b.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  {b.paidAmount === 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={isPending}
                      aria-label="Hapus tagihan"
                      onClick={() => onDelete(b.id)}
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {recentBills.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-xs text-muted-foreground">
                  Belum ada tagihan diterbitkan.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
