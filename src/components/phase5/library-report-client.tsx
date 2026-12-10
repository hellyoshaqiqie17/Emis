"use client";

import * as React from "react";
import { Printer } from "lucide-react";
import type {
  LibraryBook,
  LibraryLoan,
  LibrarySetting,
  School,
} from "@/db/schema";
import { formatIdr, formatShortDate } from "@/lib/format";
import { todayIsoDate } from "@/lib/phase1-constants";
import { computeLateFine } from "@/lib/phase5-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function LibraryReportClient({
  schools,
  books,
  loans,
  settings,
}: {
  schools: School[];
  books: LibraryBook[];
  loans: LibraryLoan[];
  settings: LibrarySetting[];
}) {
  const today = todayIsoDate();
  const bookMap = React.useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const settingMap = React.useMemo(() => new Map(settings.map((s) => [s.schoolId, s])), [settings]);
  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);

  const summary = React.useMemo(() => {
    const totalTitles = books.length;
    const totalCopies = books.reduce((s, b) => s + b.totalCopies, 0);
    const totalAvailable = books.reduce((s, b) => s + b.availableCopies, 0);
    const totalPaidFine = loans.reduce((s, l) => s + l.fineAmount, 0);
    const overdueLoans = loans.filter((l) => l.status === "DIPINJAM" && l.dueDate < today);
    const estimatedPendingFine = overdueLoans.reduce((s, l) => {
      const rate = settingMap.get(l.schoolId)?.finePerDay ?? 1000;
      return s + computeLateFine(l.dueDate, today, rate).fineAmount;
    }, 0);
    return {
      totalTitles,
      totalCopies,
      totalAvailable,
      totalPaidFine,
      overdueLoans,
      estimatedPendingFine,
    };
  }, [books, loans, today, settingMap]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Perpustakaan Digital"
        title="Laporan & Denda"
        description="Rekapitulasi aset koleksi cetak, keterlambatan jatuh tempo, dan penerimaan denda perpustakaan."
        actions={
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="mr-1.5 h-4 w-4" />
            Cetak Laporan
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Judul / Total Eksemplar
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">
              {summary.totalTitles} <span className="text-sm font-normal text-muted-foreground">({summary.totalCopies} eks)</span>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Transaksi Sirkulasi
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{loans.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Denda Terealisasi
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatIdr(summary.totalPaidFine)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Estimasi Denda Berjalan
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {formatIdr(summary.estimatedPendingFine)}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daftar Peminjaman Jatuh Tempo / Terlambat</CardTitle>
          <CardDescription>
            Menampilkan peminjam yang belum mengembalikan buku melewati batas tanggal kembali.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kode</TableHead>
                  <TableHead>Peminjam</TableHead>
                  <TableHead>Unit</TableHead>
                  <TableHead>Judul Buku</TableHead>
                  <TableHead>Jatuh Tempo</TableHead>
                  <TableHead className="text-right">Estimasi Denda</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.overdueLoans.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                      Tidak ada peminjaman yang melewati jatuh tempo saat ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  summary.overdueLoans.map((l) => {
                    const rate = settingMap.get(l.schoolId)?.finePerDay ?? 1000;
                    const est = computeLateFine(l.dueDate, today, rate);
                    return (
                      <TableRow key={l.id}>
                        <TableCell className="font-mono text-xs">{l.loanCode}</TableCell>
                        <TableCell className="font-medium">{l.borrowerName}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {schoolMap.get(l.schoolId) ?? "-"}
                        </TableCell>
                        <TableCell className="text-xs">
                          {bookMap.get(l.bookId)?.title ?? `Buku #${l.bookId}`}
                        </TableCell>
                        <TableCell className="text-xs">
                          <Badge variant="secondary">{formatShortDate(l.dueDate)}</Badge>
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                          {formatIdr(est.fineAmount)} ({est.lateDays} hari)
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
    </div>
  );
}
