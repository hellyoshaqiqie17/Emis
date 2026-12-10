"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, FileCheck2, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { verifyPpdbApplicantAction } from "@/actions/ppdb";
import type { PpdbApplicant, School } from "@/db/schema";
import { PPDB_VERIF_STATUSES, type PpdbVerifStatus } from "@/lib/phase6-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

export function PpdbVerifikasiClient({
  schools,
  applicants,
}: {
  schools: School[];
  applicants: PpdbApplicant[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [statusFilter, setStatusFilter] = React.useState("ALL");

  const [editing, setEditing] = React.useState<PpdbApplicant | null>(null);
  const [docKk, setDocKk] = React.useState(false);
  const [docAkta, setDocAkta] = React.useState(false);
  const [docRapor, setDocRapor] = React.useState(false);
  const [docPhoto, setDocPhoto] = React.useState(false);
  const [verifStatus, setVerifStatus] = React.useState<PpdbVerifStatus>("VERIFIED");
  const [note, setNote] = React.useState("");

  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);

  const filtered = React.useMemo(
    () =>
      applicants.filter(
        (a) => statusFilter === "ALL" || a.verificationStatus === statusFilter,
      ),
    [applicants, statusFilter],
  );

  const openModal = (a: PpdbApplicant) => {
    setEditing(a);
    setDocKk(a.docKk);
    setDocAkta(a.docAkta);
    setDocRapor(a.docRapor);
    setDocPhoto(a.docPhoto);
    setVerifStatus(a.verificationStatus as PpdbVerifStatus);
    setNote(a.verificationNote ?? "");
  };

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    startTransition(async () => {
      const res = await verifyPpdbApplicantAction({
        id: editing.id,
        docKk,
        docAkta,
        docRapor,
        docPhoto,
        verificationStatus: verifStatus,
        verificationNote: note,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setEditing(null);
        router.refresh();
      }
    });
  };

  const DocBadge = ({ ok, label }: { ok: boolean; label: string }) => (
    <Badge variant={ok ? "default" : "outline"} className="text-[10px]">
      {ok ? <Check className="mr-0.5 h-3 w-3" /> : <X className="mr-0.5 h-3 w-3" />}
      {label}
    </Badge>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admisi & PPDB"
        title="Verifikasi Pendaftar"
        description="Periksa kelengkapan berkas persyaratan (KK, Akta, Rapor, Pas Foto) sebelum masuk tahap seleksi zonasi."
        actions={
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua Status</SelectItem>
              {PPDB_VERIF_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      <Card>
        <CardContent className="pt-6">
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>No. Pendaftaran</TableHead>
                  <TableHead>Calon Siswa</TableHead>
                  <TableHead>Checklist Berkas</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Catatan</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="font-mono text-xs">{a.registrationNo}</TableCell>
                    <TableCell>
                      <div className="font-medium">{a.fullName}</div>
                      <div className="text-xs text-muted-foreground">
                        {a.track} - {schoolMap.get(a.schoolId) ?? "-"}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <DocBadge ok={a.docKk} label="KK" />
                        <DocBadge ok={a.docAkta} label="Akta" />
                        <DocBadge ok={a.docRapor} label="Rapor" />
                        <DocBadge ok={a.docPhoto} label="Foto" />
                      </div>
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
                    <TableCell className="max-w-xs text-xs text-muted-foreground">
                      {a.verificationNote ?? "-"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => openModal(a)}>
                        <FileCheck2 className="mr-1.5 h-3.5 w-3.5" />
                        Verifikasi
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pemeriksaan Berkas PPDB</DialogTitle>
            <DialogDescription>
              {editing?.fullName} ({editing?.registrationNo})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSave} className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border p-3">
              <label className="flex items-center gap-2 text-xs font-medium">
                <Checkbox checked={docKk} onCheckedChange={(v) => setDocKk(Boolean(v))} />
                Kartu Keluarga (KK)
              </label>
              <label className="flex items-center gap-2 text-xs font-medium">
                <Checkbox checked={docAkta} onCheckedChange={(v) => setDocAkta(Boolean(v))} />
                Akta Kelahiran
              </label>
              <label className="flex items-center gap-2 text-xs font-medium">
                <Checkbox checked={docRapor} onCheckedChange={(v) => setDocRapor(Boolean(v))} />
                Scan Rapor Terakhir
              </label>
              <label className="flex items-center gap-2 text-xs font-medium">
                <Checkbox checked={docPhoto} onCheckedChange={(v) => setDocPhoto(Boolean(v))} />
                Pas Foto 3x4
              </label>
            </div>

            <div className="space-y-1.5">
              <Label>Keputusan Verifikasi</Label>
              <Select
                value={verifStatus}
                onValueChange={(v) => setVerifStatus(v as PpdbVerifStatus)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PPDB_VERIF_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Catatan Verifikator</Label>
              <Textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Catatan kelengkapan atau kekurangan dokumen..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Simpan Keputusan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
