"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Database,
  Download,
  FolderCheck,
  HardDriveDownload,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import {
  runClearCacheAction,
  runFullDatabaseSnapshotAction,
  runMigrationVerifyAction,
  runStorageLinkAction,
  runSystemBackupAction,
  type SystemActionResult,
} from "@/actions/system-admin";
import type { SystemPhase } from "@/db/schema";
import { formatDateTime } from "@/lib/format";
import type { MaintenanceTaskKey } from "@/lib/phase7-helpers";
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

type LogRow = {
  id: number;
  taskType: string;
  status: string;
  summary: string;
  executorName: string;
  createdAt: Date;
};

type TableStat = { name: string; rows: number };

const META: Record<
  MaintenanceTaskKey,
  {
    title: string;
    description: string;
    buttonLabel: string;
    icon: typeof RefreshCw;
  }
> = {
  CLEAR_CACHE: {
    title: "Bersihkan Cache",
    description:
      "Revalidasi menyeluruh cache tata letak aplikasi, rute publik, dan data sesi tampilan.",
    buttonLabel: "Jalankan Revalidasi Cache",
    icon: RefreshCw,
  },
  STORAGE_LINK: {
    title: "Perbaiki Storage Link",
    description:
      "Verifikasi ketersediaan direktori unggahan statis public/uploads dan izin baca/tulis peladen.",
    buttonLabel: "Verifikasi Direktori Storage",
    icon: FolderCheck,
  },
  MIGRATE: {
    title: "Verifikasi Skema Database",
    description:
      "Inspeksi kelengkapan 80 tabel skema PostgreSQL/PGlite aktif serta status seluruh fase sistem.",
    buttonLabel: "Periksa Integritas Skema DB",
    icon: Database,
  },
  BACKUP: {
    title: "Backup & Ekspor Sistem",
    description:
      "Unduh Backup Penuh 80 Tabel (transaksional + checksum SHA-256) atau Ekspor Konfigurasi Sistem (10 tabel). Pada produksi PostgreSQL 16, gunakan juga skrip pg_dump terjadwal.",
    buttonLabel: "Unduh Backup Penuh (80 Tabel)",
    icon: HardDriveDownload,
  },
};

function triggerJsonDownload(jsonPayload: string, filename: string) {
  const blob = new Blob([jsonPayload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function MaintenanceToolClient({
  taskType,
  logs,
  phases,
  dbTableCount,
  uploadsDir,
  uploadsExists,
  uploadsFileCount,
  pgliteFiles,
  tableStats,
}: {
  taskType: MaintenanceTaskKey;
  logs: LogRow[];
  phases: SystemPhase[];
  dbTableCount: number;
  uploadsDir: string;
  uploadsExists: boolean;
  uploadsFileCount: number;
  pgliteFiles: number;
  tableStats: TableStat[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const info = META[taskType];
  const Icon = info.icon;

  const handleResult = (res: SystemActionResult) => {
    if (!res.ok) {
      toast.error(res.message);
      return;
    }
    toast.success(res.message);
    if (res.jsonPayload && res.filename) {
      triggerJsonDownload(res.jsonPayload, res.filename);
    }
    router.refresh();
  };

  const onRun = () => {
    startTransition(async () => {
      let res: SystemActionResult;
      if (taskType === "CLEAR_CACHE") res = await runClearCacheAction();
      else if (taskType === "STORAGE_LINK") res = await runStorageLinkAction();
      else if (taskType === "MIGRATE") res = await runMigrationVerifyAction();
      else res = await runFullDatabaseSnapshotAction();
      handleResult(res);
    });
  };

  const onRunConfigExport = () => {
    startTransition(async () => {
      const res = await runSystemBackupAction();
      handleResult(res);
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Utilitas Pemeliharaan Sistem"
        title={info.title}
        description={info.description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {taskType === "BACKUP" && (
              <Button variant="outline" onClick={onRunConfigExport} disabled={isPending}>
                <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Ekspor Konfigurasi (10 Tabel)
              </Button>
            )}
            <Button onClick={onRun} disabled={isPending}>
              {isPending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Icon className="mr-1.5 h-4 w-4" aria-hidden="true" />
              )}
              {info.buttonLabel}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Tabel Skema Aktif
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{dbTableCount} tabel</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Fase Sistem Teraktifkan
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">
              {phases.filter((p) => p.isActive).length} / {phases.length} fase
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Status Direktori Uploads
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant={uploadsExists ? "default" : "secondary"}>
              {uploadsExists ? `Tersedia (${uploadsFileCount} file)` : "Belum Dibuat"}
            </Badge>
            <p className="mt-1 truncate font-mono text-[10px] text-muted-foreground">
              {uploadsDir}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Berkas Data Lokal
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{pgliteFiles} berkas</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Statistik Tabel Inti Database</CardTitle>
            <CardDescription>Jumlah baris langsung pada tabel operasional utama.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nama Tabel</TableHead>
                    <TableHead className="text-right">Jumlah Baris</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tableStats.map((st) => (
                    <TableRow key={st.name}>
                      <TableCell className="text-xs font-medium">{st.name}</TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {st.rows}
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
            <CardTitle className="text-base">Riwayat Eksekusi Pemeliharaan</CardTitle>
            <CardDescription>Catatan audit tindakan pemeliharaan oleh Super Admin.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tugas &amp; Ringkasan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Waktu</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="text-xs">
                        <div className="font-mono text-[11px] font-semibold">{l.taskType}</div>
                        <div className="text-muted-foreground">{l.summary}</div>
                        <div className="text-[10px] text-muted-foreground">Oleh: {l.executorName}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={l.status === "SUCCESS" ? "default" : "destructive"}>
                          <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden="true" />
                          {l.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-[11px] text-muted-foreground">
                        {formatDateTime(new Date(l.createdAt))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
