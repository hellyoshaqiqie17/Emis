"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Loader2,
  LogOut,
  Plus,
  Printer,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import {
  checkoutGuestAction,
  createGuestAction,
  scanGuestQrAction,
} from "@/actions/attendance-ops";
import type { GuestLog, School } from "@/db/schema";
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

export type GuestRow = GuestLog & {
  schoolName: string;
  checkInLabel: string;
  checkOutLabel: string | null;
};

export function SatpamClient({
  mode,
  items,
  schools,
}: {
  mode: "monitor" | "qr" | "pimpinan";
  items: GuestRow[];
  schools: Pick<School, "id" | "name">[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [qrInput, setQrInput] = React.useState("");

  const [schoolId, setSchoolId] = React.useState(
    schools[0] ? String(schools[0].id) : "",
  );
  const [visitorName, setVisitorName] = React.useState("");
  const [institution, setInstitution] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [purpose, setPurpose] = React.useState("");
  const [hostPerson, setHostPerson] = React.useState("");
  const [isPending, startTransition] = React.useTransition();

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createGuestAction({
        schoolId,
        visitorName,
        institution,
        phone,
        purpose,
        hostPerson,
      });
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        setVisitorName("");
        setInstitution("");
        setPhone("");
        setPurpose("");
        setHostPerson("");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onScanQr = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await scanGuestQrAction(qrInput);
      if (res.ok) {
        toast.success(res.message);
        setQrInput("");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onCheckout = (id: number) => {
    startTransition(async () => {
      const res = await checkoutGuestAction(id);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const titleMap = {
    monitor: "Monitor Pos Satpam",
    qr: "Monitor Scan QR Gerbang",
    pimpinan: "Buku Tamu Terpadu",
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="KEAMANAN & FRONT DESK · BUKU TAMU DIGITAL"
        title={titleMap[mode]}
        description="Pantauan kedatangan & kepulangan tamu dengan kode QR pass gerbang terintegrasi."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Printer className="size-3.5" aria-hidden="true" />
              Cetak Laporan
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setOpen(true)}
              className="h-9 gap-1.5 rounded-lg text-xs"
            >
              <Plus className="size-4" aria-hidden="true" />
              Catat Tamu Masuk
            </Button>
          </>
        }
      />

      {/* QR Gate Scanner Box */}
      <div className="rounded-xl border border-border/80 bg-card p-5 ag-card-shadow">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <QrCode className="size-4 text-primary" aria-hidden="true" />
              Scanner QR Pass Tamu / Gerbang
            </div>
            <p className="text-xs text-muted-foreground">
              Pindai atau masukkan kode Pass QR (mis.{" "}
              <code className="font-mono">PASS-SMA-20261118-01</code>) untuk
              verifikasi check-out gerbang.
            </p>
          </div>
          <form onSubmit={onScanQr} className="flex w-full max-w-md gap-2">
            <Input
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="Scan / ketik kode Pass QR..."
              aria-label="Kode Pass QR"
              className="h-9 font-mono text-xs"
            />
            <Button
              type="submit"
              size="sm"
              disabled={isPending || !qrInput.trim()}
              className="h-9 gap-1.5"
            >
              {isPending ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="size-3.5" aria-hidden="true" />
              )}
              Verifikasi
            </Button>
          </form>
        </div>
      </div>

      {/* Guest Table */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="text-xs">Waktu Masuk</TableHead>
              <TableHead className="text-xs">Identitas Tamu</TableHead>
              <TableHead className="text-xs">Tujuan &amp; Menemui</TableHead>
              <TableHead className="text-xs">Pass QR</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <div className="font-mono text-xs">{row.checkInLabel}</div>
                  {row.checkOutLabel && (
                    <div className="font-mono text-[10px] text-muted-foreground">
                      Keluar: {row.checkOutLabel}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  <div className="text-xs font-medium">{row.visitorName}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {row.institution ?? "Umum"}
                    {row.phone ? ` · ${row.phone}` : ""}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="text-xs">{row.purpose}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {row.schoolName}
                    {row.hostPerson ? ` · Temui: ${row.hostPerson}` : ""}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {row.qrCode}
                  </Badge>
                </TableCell>
                <TableCell>
                  {row.status === "INSIDE" ? (
                    <Badge className="bg-amber-600 text-[10px] text-white hover:bg-amber-600">
                      Di Area Sekolah
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="gap-1 text-[10px]">
                      <CheckCircle2 className="size-3" aria-hidden="true" />
                      Sudah Keluar
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  {row.status === "INSIDE" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => onCheckout(row.id)}
                      className="h-7 gap-1 text-xs"
                    >
                      <LogOut className="size-3" aria-hidden="true" />
                      Check-Out
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {items.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada catatan tamu terdaftar.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Catat Tamu Baru</DialogTitle>
            <DialogDescription className="text-xs">
              Sistem otomatis menerbitkan kode QR Pass untuk verifikasi keluar
              di pos satpam.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="gt-sch" className="text-xs">Unit Tujuan *</Label>
              <Select value={schoolId} onValueChange={setSchoolId}>
                <SelectTrigger id="gt-sch"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {schools.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="gt-n" className="text-xs">Nama Tamu *</Label>
                <Input id="gt-n" required value={visitorName} onChange={(e) => setVisitorName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gt-i" className="text-xs">Instansi / Wali</Label>
                <Input id="gt-i" value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="Dinas / Wali Murid" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="gt-hp" className="text-xs">No. HP / WA</Label>
                <Input id="gt-hp" value={phone} onChange={(e) => setPhone(e.target.value)} className="font-mono text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gt-h" className="text-xs">Menemui Siapa</Label>
                <Input id="gt-h" value={hostPerson} onChange={(e) => setHostPerson(e.target.value)} placeholder="Kepala Sekolah / TU" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gt-p" className="text-xs">Keperluan *</Label>
              <Textarea id="gt-p" required value={purpose} onChange={(e) => setPurpose(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                Terbitkan Pass QR
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
