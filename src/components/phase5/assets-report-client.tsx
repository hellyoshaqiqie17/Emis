"use client";

import * as React from "react";
import { Printer } from "lucide-react";
import type { Asset, AssetCategory, AssetLoan, School } from "@/db/schema";
import { formatIdr } from "@/lib/format";
import {
  ASSET_CONDITION_LABEL,
  ASSET_CONDITIONS,
} from "@/lib/phase5-helpers";
import { PageHeader } from "@/components/page-header";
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

export function AssetsReportClient({
  schools,
  categories,
  assets,
  loans,
}: {
  schools: School[];
  categories: AssetCategory[];
  assets: Asset[];
  loans: AssetLoan[];
}) {
  const activeAssets = React.useMemo(() => assets.filter((a) => !a.isDeleted), [assets]);
  const catMap = React.useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const byCondition = React.useMemo(
    () =>
      ASSET_CONDITIONS.map((cond) => {
        const rows = activeAssets.filter((a) => a.condition === cond);
        const qty = rows.reduce((s, r) => s + r.quantity, 0);
        const val = rows.reduce((s, r) => s + r.quantity * r.unitPrice, 0);
        return { cond, label: ASSET_CONDITION_LABEL[cond], count: rows.length, qty, val };
      }),
    [activeAssets],
  );

  const bySchool = React.useMemo(
    () =>
      schools.map((sch) => {
        const rows = activeAssets.filter((a) => a.schoolId === sch.id);
        const qty = rows.reduce((s, r) => s + r.quantity, 0);
        const val = rows.reduce((s, r) => s + r.quantity * r.unitPrice, 0);
        const activeLoanCount = loans.filter(
          (l) => l.schoolId === sch.id && l.status === "DIPINJAM",
        ).length;
        return { school: sch, items: rows.length, qty, val, activeLoanCount };
      }),
    [schools, activeAssets, loans],
  );

  const byCategory = React.useMemo(() => {
    const groups = new Map<string, { items: number; qty: number; val: number }>();
    for (const a of activeAssets) {
      const label = a.categoryId ? catMap.get(a.categoryId) ?? "Umum" : "Umum";
      const cur = groups.get(label) ?? { items: 0, qty: 0, val: 0 };
      cur.items += 1;
      cur.qty += a.quantity;
      cur.val += a.quantity * a.unitPrice;
      groups.set(label, cur);
    }
    return Array.from(groups.entries()).map(([name, stat]) => ({ name, ...stat }));
  }, [activeAssets, catMap]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sarana Prasarana"
        title="Laporan Kondisi Aset"
        description="Rekapitulasi nilai aset tetap, distribusi kondisi kelayakan barang, dan beban peminjaman per unit."
        actions={
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="mr-1.5 h-4 w-4" />
            Cetak Rekap Aset
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {byCondition.map((c) => (
          <Card key={c.cond}>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">{c.label}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold tabular-nums">
                {c.qty} <span className="text-sm font-normal text-muted-foreground">unit ({c.count} item)</span>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{formatIdr(c.val)}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Rekapitulasi Per Unit Sekolah</CardTitle>
            <CardDescription>Total item aktif, kuantitas, valuasi, dan barang sedang dipinjam.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Unit Sekolah</TableHead>
                    <TableHead className="text-right">Jenis / Unit</TableHead>
                    <TableHead className="text-right">Dipinjam</TableHead>
                    <TableHead className="text-right">Valuasi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bySchool.map((row) => (
                    <TableRow key={row.school.id}>
                      <TableCell className="font-medium">{row.school.name}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        {row.items} ({row.qty} unit)
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs">
                        {row.activeLoanCount}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums text-xs">
                        {formatIdr(row.val)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Distribusi Berdasarkan Kategori</CardTitle>
            <CardDescription>Pengelompokan nilai inventaris lintas jenis barang.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kategori Aset</TableHead>
                    <TableHead className="text-right">Item</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Nilai Aset</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {byCategory.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-6 text-center text-sm text-muted-foreground">
                        Belum ada data kategori inventaris.
                      </TableCell>
                    </TableRow>
                  ) : (
                    byCategory.map((cat) => (
                      <TableRow key={cat.name}>
                        <TableCell className="font-medium">{cat.name}</TableCell>
                        <TableCell className="text-right tabular-nums text-xs">{cat.items}</TableCell>
                        <TableCell className="text-right tabular-nums text-xs">{cat.qty}</TableCell>
                        <TableCell className="text-right font-medium tabular-nums text-xs">
                          {formatIdr(cat.val)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
