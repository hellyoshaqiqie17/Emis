"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, BookOpen, CheckCircle2, Clock, Loader2, Plus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import {
  checkoutLibraryLoanAction,
  markLibraryLoanLostAction,
  returnLibraryLoanAction,
} from "@/actions/library-assets";
import type {
  LibraryBook,
  LibraryLoan,
  LibrarySetting,
  School,
} from "@/db/schema";
import { formatIdr, formatShortDate } from "@/lib/format";
import { todayIsoDate } from "@/lib/phase1-constants";
import { addDaysIso, computeLateFine } from "@/lib/phase5-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

type BorrowerOption = {
  id: number;
  name: string;
  role: string;
  schoolId: number | null;
};

export function LibraryCirculationClient({
  schools,
  books,
  loans,
  settings,
  borrowers,
}: {
  schools: School[];
  books: LibraryBook[];
  loans: LibraryLoan[];
  settings: LibrarySetting[];
  borrowers: BorrowerOption[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("ALL");

  const defaultSchoolId = String(schools[0]?.id ?? "");
  const [schoolId, setSchoolId] = React.useState(defaultSchoolId);
  const [bookId, setBookId] = React.useState("");
  const [borrowerKey, setBorrowerKey] = React.useState("MANUAL");
  const [borrowerName, setBorrowerName] = React.useState("");
  const [loanDate, setLoanDate] = React.useState(todayIsoDate());

  const today = todayIsoDate();
  const schoolMap = React.useMemo(
    () => new Map(schools.map((s) => [s.id, s.name])),
    [schools],
  );
  const bookMap = React.useMemo(
    () => new Map(books.map((b) => [b.id, b])),
    [books],
  );
  const settingBySchool = React.useMemo(
    () => new Map(settings.map((s) => [s.schoolId, s])),
    [settings],
  );

  const selectedSetting = settingBySchool.get(Number(schoolId));
  const defaultDueDate = addDaysIso(loanDate, selectedSetting?.maxDays ?? 7);

  const scopedBooks = React.useMemo(
    () =>
      books.filter(
        (b) => (!schoolId || b.schoolId === Number(schoolId)) && b.availableCopies > 0,
      ),
    [books, schoolId],
  );

  const scopedBorrowers = React.useMemo(
    () =>
      borrowers.filter((u) => !schoolId || u.schoolId === null || u.schoolId === Number(schoolId)),
    [borrowers, schoolId],
  );

  const kpi = React.useMemo(() => {
    let active = 0;
    let overdue = 0;
    let returned = 0;
    let totalFines = 0;
    for (const l of loans) {
      totalFines += l.fineAmount;
      if (l.status === "DIPINJAM") {
        active += 1;
        if (l.dueDate < today) overdue += 1;
      } else if (l.status === "KEMBALI") {
        returned += 1;
      }
    }
    return { active, overdue, returned, totalFines };
  }, [loans, today]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return loans.filter((l) => {
      if (statusFilter !== "ALL" && l.status !== statusFilter) return false;
      if (q) {
        const title = bookMap.get(l.bookId)?.title.toLowerCase() ?? "";
        if (
          !l.loanCode.toLowerCase().includes(q) &&
          !l.borrowerName.toLowerCase().includes(q) &&
          !title.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [loans, statusFilter, search, bookMap]);

  const onBorrowerSelect = (val: string) => {
    setBorrowerKey(val);
    if (val === "MANUAL") {
      setBorrowerName("");
    } else {
      const picked = borrowers.find((b) => String(b.id) === val);
      if (picked) setBorrowerName(picked.name);
    }
  };

  const onCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await checkoutLibraryLoanAction({
        schoolId: Number(schoolId),
        bookId: Number(bookId),
        borrowerUserId: borrowerKey !== "MANUAL" ? Number(borrowerKey) : null,
        borrowerName,
        loanDate,
        dueDate: defaultDueDate,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      setOpen(false);
      setBookId("");
      setBorrowerKey("MANUAL");
      setBorrowerName("");
      router.refresh();
    });
  };

  const onReturn = (id: number) => {
    startTransition(async () => {
      const res = await returnLibraryLoanAction(id, today);
      if (!res.ok) toast.error(res.message);
      else toast.success(res.message);
      router.refresh();
    });
  };

  const onMarkLost = (id: number) => {
    startTransition(async () => {
      const res = await markLibraryLoanLostAction(id);
      if (!res.ok) toast.error(res.message);
      else toast.success(res.message);
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Perpustakaan Digital"
        title="Sirkulasi Peminjaman"
        description="Catat peminjaman, pengembalian buku cetak, dan kalkulasi denda keterlambatan otomatis sesuai kebijakan unit."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Peminjaman Baru
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Sedang Dipinjam
              <BookOpen className="h-4 w-4 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{kpi.active}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Jatuh Tempo Terlewati
              <Clock className="h-4 w-4 text-amber-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {kpi.overdue}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Telah Dikembalikan
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{kpi.returned}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              Akumulasi Denda Tercatat
              <AlertTriangle className="h-4 w-4 text-muted-foreground" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{formatIdr(kpi.totalFines)}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Input
              placeholder="Cari kode transaksi, peminjam, atau judul buku..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-sm"
            />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue placeholder="Filter status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Status</SelectItem>
                <SelectItem value="DIPINJAM">Sedang Dipinjam</SelectItem>
                <SelectItem value="KEMBALI">Sudah Kembali</SelectItem>
                <SelectItem value="HILANG">Hilang / Ganti Rugi</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kode</TableHead>
                  <TableHead>Peminjam</TableHead>
                  <TableHead>Judul Buku</TableHead>
                  <TableHead>Tgl Pinjam</TableHead>
                  <TableHead>Jatuh Tempo</TableHead>
                  <TableHead>Denda</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">
                      Belum ada transaksi sirkulasi perpustakaan yang sesuai filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((loan) => {
                    const book = bookMap.get(loan.bookId);
                    const cfg = settingBySchool.get(loan.schoolId);
                    const liveEst =
                      loan.status === "DIPINJAM"
                        ? computeLateFine(loan.dueDate, today, cfg?.finePerDay ?? 1000)
                        : null;
                    const isOverdue = loan.status === "DIPINJAM" && loan.dueDate < today;

                    return (
                      <TableRow key={loan.id}>
                        <TableCell className="font-mono text-xs">{loan.loanCode}</TableCell>
                        <TableCell>
                          <div className="font-medium">{loan.borrowerName}</div>
                          <div className="text-xs text-muted-foreground">
                            {schoolMap.get(loan.schoolId) ?? "-"}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{book?.title ?? `Buku #${loan.bookId}`}</div>
                          <div className="text-xs text-muted-foreground">{book?.code ?? "-"}</div>
                        </TableCell>
                        <TableCell className="text-xs">{formatShortDate(loan.loanDate)}</TableCell>
                        <TableCell className="text-xs">
                          <span className={isOverdue ? "font-semibold text-amber-600 dark:text-amber-400" : ""}>
                            {formatShortDate(loan.dueDate)}
                          </span>
                        </TableCell>
                        <TableCell className="tabular-nums text-xs">
                          {loan.status === "DIPINJAM" ? (
                            liveEst && liveEst.fineAmount > 0 ? (
                              <span className="font-medium text-amber-600 dark:text-amber-400">
                                Est. {formatIdr(liveEst.fineAmount)} ({liveEst.lateDays}h)
                              </span>
                            ) : (
                              "Rp 0"
                            )
                          ) : (
                            formatIdr(loan.fineAmount)
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              loan.status === "KEMBALI"
                                ? "default"
                                : loan.status === "HILANG"
                                  ? "destructive"
                                  : "secondary"
                            }
                          >
                            {loan.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {loan.status === "DIPINJAM" ? (
                            <div className="flex justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isPending}
                                onClick={() => onReturn(loan.id)}
                              >
                                <RotateCcw className="mr-1 h-3.5 w-3.5" />
                                Kembalikan
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-destructive hover:text-destructive"
                                disabled={isPending}
                                onClick={() => onMarkLost(loan.id)}
                              >
                                Hilang
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {loan.returnDate ? formatShortDate(loan.returnDate) : "-"}
                            </span>
                          )}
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Catat Peminjaman Buku</DialogTitle>
            <DialogDescription>
              Pilih unit sekolah, judul buku dengan stok tersedia, dan identitas peminjam.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onCheckout} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Unit Sekolah</Label>
              <Select
                value={schoolId}
                onValueChange={(v) => {
                  setSchoolId(v);
                  setBookId("");
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih sekolah" />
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
              <Label>Judul Buku Cetak</Label>
              <Select value={bookId} onValueChange={setBookId}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih buku yang tersedia" />
                </SelectTrigger>
                <SelectContent>
                  {scopedBooks.map((b) => (
                    <SelectItem key={b.id} value={String(b.id)}>
                      {b.title} (Tersedia: {b.availableCopies})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Anggota Terdaftar (Opsional)</Label>
              <Select value={borrowerKey} onValueChange={onBorrowerSelect}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih pengguna atau isi manual" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MANUAL">Isi Nama Secara Manual</SelectItem>
                  {scopedBorrowers.map((u) => (
                    <SelectItem key={u.id} value={String(u.id)}>
                      {u.name} ({u.role})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nama Peminjam</Label>
                <Input
                  value={borrowerName}
                  onChange={(e) => setBorrowerName(e.target.value)}
                  placeholder="Contoh: Ali Akbar"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Tanggal Pinjam</Label>
                <Input
                  type="date"
                  value={loanDate}
                  onChange={(e) => setLoanDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              Jatuh tempo otomatis: <span className="font-semibold text-foreground">{defaultDueDate}</span>{" "}
              ({selectedSetting?.maxDays ?? 7} hari, denda keterlambatan{" "}
              {formatIdr(selectedSetting?.finePerDay ?? 1000)}/hari).
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending || !bookId || !borrowerName.trim()}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Simpan Peminjaman
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
