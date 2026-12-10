"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Link2, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  linkStudentGuardianAction,
  unlinkStudentGuardianAction,
} from "@/actions/erapor-master";
import type { RosterStudent } from "@/components/phase3/promotions-client";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

export type GuardianLinkRow = {
  id: number;
  studentName: string;
  studentNis: string;
  guardianName: string;
  guardianUsername: string;
  schoolName: string;
  relationship: string;
  isPrimary: boolean;
};

export function GuardiansClient({
  links,
  students,
  guardianUsers,
}: {
  links: GuardianLinkRow[];
  students: RosterStudent[];
  guardianUsers: Array<{
    id: number;
    name: string;
    username: string;
    schoolId: number | null;
  }>;
}) {
  const router = useRouter();
  const [studentProfileId, setStudentProfileId] = React.useState(
    students[0] ? String(students[0].profileId) : "",
  );
  const [guardianUserId, setGuardianUserId] = React.useState(
    guardianUsers[0] ? String(guardianUsers[0].id) : "",
  );
  const [relationship, setRelationship] = React.useState<"AYAH" | "IBU" | "WALI">("AYAH");
  const [isPending, startTransition] = React.useTransition();

  const onLink = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await linkStudentGuardianAction({
        studentProfileId: Number(studentProfileId),
        guardianUserId: Number(guardianUserId),
        relationship,
        isPrimary: true,
      });
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onUnlink = (id: number) => {
    startTransition(async () => {
      const res = await unlinkStudentGuardianAction(id);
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
        title="Wali Murid"
        description="Hubungkan akun login Orang Tua / Wali ke profil peserta didik untuk akses Portal Wali dan pemantauan rapor."
      />

      <form
        onSubmit={onLink}
        className="rounded-xl border border-border/80 bg-card p-5 ag-card-shadow"
      >
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Akun Orang Tua / Wali</Label>
            <Select value={guardianUserId} onValueChange={setGuardianUserId}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Pilih akun wali" />
              </SelectTrigger>
              <SelectContent>
                {guardianUsers.map((g) => (
                  <SelectItem key={g.id} value={String(g.id)}>
                    {g.name} (@{g.username})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Peserta Didik</Label>
            <Select value={studentProfileId} onValueChange={setStudentProfileId}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Pilih siswa" />
              </SelectTrigger>
              <SelectContent>
                {students.map((st) => (
                  <SelectItem key={st.profileId} value={String(st.profileId)}>
                    {st.name} (NIS {st.nis})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Hubungan Keluarga</Label>
            <Select
              value={relationship}
              onValueChange={(v) => setRelationship(v as "AYAH" | "IBU" | "WALI")}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="AYAH">Ayah</SelectItem>
                <SelectItem value="IBU">Ibu</SelectItem>
                <SelectItem value="WALI">Wali</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-end">
            <Button
              type="submit"
              size="sm"
              disabled={isPending || !studentProfileId || !guardianUserId}
              className="h-9 w-full gap-1.5 rounded-lg text-xs"
            >
              {isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Link2 className="size-3.5" aria-hidden="true" />
              )}
              HUBUNGKAN AKUN
            </Button>
          </div>
        </div>
      </form>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Siswa</TableHead>
              <TableHead className="text-xs">Orang Tua / Wali</TableHead>
              <TableHead className="text-xs">Hubungan</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {links.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada relasi akun wali murid yang terhubung.
                </TableCell>
              </TableRow>
            ) : (
              links.map((row, idx) => (
                <TableRow key={row.id}>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {idx + 1}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-foreground">{row.studentName}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      NIS {row.studentNis} · {row.schoolName}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="text-xs font-medium">{row.guardianName}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      @{row.guardianUsername}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className="bg-[#E6F7F0] text-[#065F46] dark:bg-[#052E16] dark:text-[#34D399]"
                    >
                      {row.relationship}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={isPending}
                      onClick={() => onUnlink(row.id)}
                      aria-label="Lepas tautan wali"
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
