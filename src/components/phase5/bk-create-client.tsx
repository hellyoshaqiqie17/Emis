"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { createBkCaseAction } from "@/actions/bk-eoffice";
import type { BkRule, Classroom, School } from "@/db/schema";
import { todayIsoDate } from "@/lib/phase1-constants";
import { BK_CASE_STATUSES, type BkCaseStatus } from "@/lib/phase5-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";

type StudentRow = {
  profileId: number;
  schoolId: number;
  classroomId: number | null;
  nis: string;
  name: string;
};

export function BkCreateClient({
  schools,
  classrooms,
  students,
  rules,
}: {
  schools: School[];
  classrooms: Classroom[];
  students: StudentRow[];
  rules: BkRule[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();

  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));
  const [studentProfileId, setStudentProfileId] = React.useState("");
  const [ruleId, setRuleId] = React.useState("NONE");
  const [occurredAt, setOccurredAt] = React.useState(`${todayIsoDate()} 08:00`);
  const [points, setPoints] = React.useState("5");
  const [chronology, setChronology] = React.useState("");
  const [followUp, setFollowUp] = React.useState("");
  const [status, setStatus] = React.useState<BkCaseStatus>("TERCATAT");

  const classMap = React.useMemo(() => new Map(classrooms.map((c) => [c.id, c.name])), [classrooms]);

  const scopedStudents = React.useMemo(
    () => students.filter((s) => s.schoolId === Number(schoolId)),
    [students, schoolId],
  );
  const scopedRules = React.useMemo(
    () => rules.filter((r) => r.schoolId === Number(schoolId) && r.isActive),
    [rules, schoolId],
  );

  const onRuleChange = (val: string) => {
    setRuleId(val);
    if (val !== "NONE") {
      const picked = scopedRules.find((r) => String(r.id) === val);
      if (picked) setPoints(String(picked.points));
    }
  };

  const selectedRule =
    ruleId !== "NONE" ? scopedRules.find((r) => String(r.id) === ruleId) : undefined;

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createBkCaseAction({
        schoolId: Number(schoolId),
        studentProfileId: Number(studentProfileId),
        ruleId: ruleId !== "NONE" ? Number(ruleId) : null,
        occurredAt,
        points: Number(points) || 0,
        chronology,
        followUp,
        status,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      router.push("/kesiswaan/bk");
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Bimbingan Konseling"
        title="Catat Kasus Siswa"
        description="Input laporan pelanggaran tata tertib atau sesi pendampingan konseling siswa secara terstruktur."
        actions={
          <Button variant="outline" asChild>
            <Link href="/kesiswaan/bk">Kembali ke Dasbor BK</Link>
          </Button>
        }
      />

      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle className="text-base">Formulir Pencatatan Kasus / Konseling</CardTitle>
          <CardDescription>
            Pilih tata tertib master agar bobot poin dan kategori pelanggaran terisi otomatis.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Unit Sekolah</Label>
                <Select
                  value={schoolId}
                  onValueChange={(v) => {
                    setSchoolId(v);
                    setStudentProfileId("");
                    setRuleId("NONE");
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
                <Label>Peserta Didik</Label>
                <Select value={studentProfileId} onValueChange={setStudentProfileId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih siswa..." />
                  </SelectTrigger>
                  <SelectContent>
                    {scopedStudents.map((st) => (
                      <SelectItem key={st.profileId} value={String(st.profileId)}>
                        {st.name} ({st.classroomId ? classMap.get(st.classroomId) ?? "-" : "-"})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="flex items-center justify-between">
                  <span>Pasal Tata Tertib</span>
                  {selectedRule && (
                    <Badge variant="outline">
                      {selectedRule.category} ({selectedRule.points} poin)
                    </Badge>
                  )}
                </Label>
                <Select value={ruleId} onValueChange={onRuleChange}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Konseling Umum (Tanpa Pasal)</SelectItem>
                    {scopedRules.map((r) => (
                      <SelectItem key={r.id} value={String(r.id)}>
                        [{r.category}] {r.name} (+{r.points})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Poin Pelanggaran</Label>
                <Input
                  type="number"
                  min={0}
                  max={200}
                  value={points}
                  onChange={(e) => setPoints(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Tanggal & Jam Kejadian</Label>
                <Input
                  value={occurredAt}
                  onChange={(e) => setOccurredAt(e.target.value)}
                  placeholder="2026-12-01 07:30"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Status Awal</Label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v as BkCaseStatus)}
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
            </div>

            <div className="space-y-1.5">
              <Label>Kronologi Kejadian</Label>
              <Textarea
                rows={3}
                value={chronology}
                onChange={(e) => setChronology(e.target.value)}
                placeholder="Jelaskan kronologi kejadian atau topik sesi konseling..."
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Tindak Lanjut Awal (Opsional)</Label>
              <Textarea
                rows={2}
                value={followUp}
                onChange={(e) => setFollowUp(e.target.value)}
                placeholder="Contoh: Pemberitahuan ke wali kelas dan sesi pembinaan."
              />
            </div>

            <Button type="submit" disabled={isPending || !studentProfileId}>
              {isPending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-4 w-4" />
              )}
              Simpan Catatan BK
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
