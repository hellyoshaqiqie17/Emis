"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import {
  approveVerificationAction,
  rejectVerificationAction,
  submitOnlineVerificationAction,
} from "@/actions/finance";
import { formatIdr } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

export type VerificationRow = {
  id: number;
  uploadedAtLabel: string;
  studentName: string;
  classroomLabel: string;
  billTitle: string;
  transferAmount: number;
  bankName: string;
  senderName: string;
  proofRef: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejectionNote: string | null;
};

export type UnpaidBillOption = {
  id: number;
  label: string;
  remaining: number;
};

export function VerifikasiClient({
  items,
  unpaidBills,
}: {
  items: VerificationRow[];
  unpaidBills: UnpaidBillOption[];
}) {
  const router = useRouter();
  const [rejectTarget, setRejectTarget] =
    React.useState<VerificationRow | null>(null);
  const [rejectNote, setRejectNote] = React.useState("");

  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [billId, setBillId] = React.useState(
    unpaidBills[0] ? String(unpaidBills[0].id) : "",
  );
  const [transferAmount, setTransferAmount] = React.useState(
    unpaidBills[0] ? String(unpaidBills[0].remaining) : "450000",
  );
  const [bankName, setBankName] = React.useState("Bank BCA");
  const [senderName, setSenderName] = React.useState("");
  const [proofRef, setProofRef] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const pendingCount = items.filter((i) => i.status === "PENDING").length;

  const onApprove = (id: number) => {
    startTransition(async () => {
      const res = await approveVerificationAction(id);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    startTransition(async () => {
      const res = await rejectVerificationAction(rejectTarget.id, rejectNote);
      if (res.ok) {
        toast.success(res.message);
        setRejectTarget(null);
        setRejectNote("");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onSubmitProof = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await submitOnlineVerificationAction({
        billId,
        transferAmount,
        bankName,
        senderName,
        proofRef,
      });
      if (res.ok) {
        toast.success(res.message);
        setUploadOpen(false);
        setSenderName("");
        setProofRef("");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`ANTREAN VERIFIKASI · ${pendingCount} PENDING`}
        title="Verifikasi Pembayaran Online"
        description="Validasi bukti transfer dari orang tua/wali murid sebelum dicatat ke kas dan status lunas."
        actions={
          unpaidBills.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setUploadOpen(true)}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Simulasi Upload Bukti
            </Button>
          )
        }
      />

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="text-xs">Tgl Upload</TableHead>
              <TableHead className="text-xs">Siswa &amp; Kelas</TableHead>
              <TableHead className="text-xs">Jenis Tagihan</TableHead>
              <TableHead className="text-right text-xs">Nominal Transfer</TableHead>
              <TableHead className="text-xs">Bukti Transfer</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-mono text-xs">
                  {row.uploadedAtLabel}
                </TableCell>
                <TableCell>
                  <div className="text-xs font-medium">{row.studentName}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {row.classroomLabel}
                  </div>
                </TableCell>
                <TableCell className="text-xs">{row.billTitle}</TableCell>
                <TableCell className="text-right font-mono text-xs font-semibold">
                  {formatIdr(row.transferAmount)}
                </TableCell>
                <TableCell>
                  <div className="text-xs">
                    {row.bankName} · a.n {row.senderName}
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {row.proofRef}
                  </div>
                  {row.rejectionNote && (
                    <div className="mt-0.5 text-[11px] text-destructive">
                      Alasan: {row.rejectionNote}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  <Badge
                    variant={
                      row.status === "APPROVED"
                        ? "default"
                        : row.status === "REJECTED"
                          ? "destructive"
                          : "secondary"
                    }
                    className="text-[10px]"
                  >
                    {row.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  {row.status === "PENDING" && (
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="icon-sm"
                        disabled={isPending}
                        aria-label={`Setujui ${row.proofRef}`}
                        onClick={() => onApprove(row.id)}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon-sm"
                        disabled={isPending}
                        aria-label={`Tolak ${row.proofRef}`}
                        onClick={() => setRejectTarget(row)}
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {items.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-xs text-muted-foreground">
                  Semua selesai! Belum ada antrean bukti transfer masuk saat ini.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Reject Modal */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(o) => !o && setRejectTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tolak Pembayaran</DialogTitle>
            <DialogDescription className="text-xs">
              Bukti ini akan dikembalikan. Tulis alasan penolakan dengan jelas
              agar orang tua dapat memperbaikinya.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onReject} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rj-note" className="text-xs">Alasan Penolakan *</Label>
              <Textarea
                id="rj-note"
                required
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="Contoh: Nominal transfer tidak sesuai atau bukti terpotong."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>Batal</Button>
              <Button type="submit" variant="destructive" disabled={isPending} className="gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                Kirim Penolakan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Simulasi Upload Bukti */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Simulasi Upload Bukti Transfer</DialogTitle>
          </DialogHeader>
          <form onSubmit={onSubmitProof} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="up-bill" className="text-xs">Tagihan Siswa *</Label>
              <Select
                value={billId}
                onValueChange={(v) => {
                  setBillId(v);
                  const found = unpaidBills.find((b) => String(b.id) === v);
                  if (found) setTransferAmount(String(found.remaining));
                }}
              >
                <SelectTrigger id="up-bill"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {unpaidBills.map((b) => (
                    <SelectItem key={b.id} value={String(b.id)}>
                      {b.label} ({formatIdr(b.remaining)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="up-amt" className="text-xs">Nominal Transfer (Rp) *</Label>
                <Input id="up-amt" type="number" min={1} required value={transferAmount} onChange={(e) => setTransferAmount(e.target.value)} className="font-mono text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="up-bk" className="text-xs">Bank Pengirim *</Label>
                <Input id="up-bk" required value={bankName} onChange={(e) => setBankName(e.target.value)} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="up-sn" className="text-xs">Nama Pengirim *</Label>
                <Input id="up-sn" required value={senderName} onChange={(e) => setSenderName(e.target.value)} placeholder="Wali Murid" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="up-ref" className="text-xs">No. Referensi *</Label>
                <Input id="up-ref" required value={proofRef} onChange={(e) => setProofRef(e.target.value)} placeholder="TRF-20261118-01" className="font-mono text-xs" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setUploadOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                Kirim ke Antrean
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
