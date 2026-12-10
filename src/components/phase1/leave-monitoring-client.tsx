"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { reviewLeaveRequestAction } from "@/actions/attendance-ops";
import type { LeaveRequest } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type LeaveRow = LeaveRequest & {
  userName: string;
  schoolName: string;
};

export function LeaveMonitoringClient({ items }: { items: LeaveRow[] }) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();

  const onReview = (id: number, decision: "APPROVED" | "REJECTED") => {
    startTransition(async () => {
      const res = await reviewLeaveRequestAction(id, decision);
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
        eyebrow="JADWAL & PRESENSI · VALIDASI PTK"
        title="Monitoring Pengajuan Izin PTK"
        description="Validasi dan pantau pengajuan Izin Terencana, Sakit, atau Dinas Luar dari Guru & Pegawai."
      />

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Guru / Pegawai</TableHead>
              <TableHead className="text-xs">Rentang Tanggal</TableHead>
              <TableHead className="text-xs">Jenis &amp; Keterangan</TableHead>
              <TableHead className="text-xs">Bukti</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-right text-xs">Validasi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((row, idx) => (
              <TableRow key={row.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {idx + 1}
                </TableCell>
                <TableCell>
                  <div className="text-xs font-medium">{row.userName}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {row.schoolName}
                  </div>
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {row.startDate} – {row.endDate}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="mb-1 text-[10px]">
                    {row.type}
                  </Badge>
                  <div className="text-xs text-muted-foreground">
                    {row.reason}
                  </div>
                </TableCell>
                <TableCell className="font-mono text-[11px] text-muted-foreground">
                  {row.attachmentName ?? "—"}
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
                  {row.status === "PENDING" ? (
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="icon-sm"
                        disabled={isPending}
                        aria-label="Setujui izin"
                        onClick={() => onReview(row.id, "APPROVED")}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon-sm"
                        disabled={isPending}
                        aria-label="Tolak izin"
                        onClick={() => onReview(row.id, "REJECTED")}
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">
                      Selesai
                    </span>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {items.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada pengajuan izin/sakit dari PTK.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
