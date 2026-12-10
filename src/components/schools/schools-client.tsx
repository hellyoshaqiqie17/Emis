"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Clock,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  createSchoolAction,
  deleteSchoolAction,
  updateSchoolAction,
} from "@/actions/schools";
import type { School } from "@/db/schema";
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
import { SchoolMapPicker } from "@/components/schools/school-map-picker";

export type SchoolRow = School & { userCount: number };

type FormState = {
  name: string;
  level: SchoolRow["level"];
  npsn: string;
  address: string;
  openTime: string;
  closeTime: string;
  latitude: string;
  longitude: string;
  zoneRadiusM: string;
};

const EMPTY_FORM: FormState = {
  name: "",
  level: "SMP",
  npsn: "",
  address: "",
  openTime: "07:00",
  closeTime: "14:00",
  latitude: "",
  longitude: "",
  zoneRadiusM: "150",
};

export function SchoolsClient({
  schools,
  levelOptions,
  canCreateDelete,
  canEditAny,
  userSchoolId,
}: {
  schools: SchoolRow[];
  levelOptions: SchoolRow["level"][];
  canCreateDelete: boolean;
  canEditAny: boolean;
  userSchoolId: number | null;
}) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<SchoolRow | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<SchoolRow | null>(null);
  const [form, setForm] = React.useState<FormState>(EMPTY_FORM);
  const [isPending, startTransition] = React.useTransition();

  const selectableLevels = React.useMemo(() => {
    const filtered = levelOptions.filter((lvl) => lvl !== "PESANTREN");
    const base: SchoolRow["level"][] =
      filtered.length > 0 ? filtered : ["TK", "SD", "SMP", "SMA", "SMK"];
    if (editing && editing.level === "PESANTREN" && !base.includes("PESANTREN")) {
      return [...base, "PESANTREN"];
    }
    return base;
  }, [levelOptions, editing]);

  const handleMapPick = React.useCallback((lat: number, lng: number) => {
    setForm((prev) => ({
      ...prev,
      latitude: String(lat),
      longitude: String(lng),
    }));
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (row: SchoolRow) => {
    setEditing(row);
    setForm({
      name: row.name,
      level: row.level,
      npsn: row.npsn ?? "",
      address: row.address ?? "",
      openTime: row.openTime,
      closeTime: row.closeTime,
      latitude: row.latitude !== null ? String(row.latitude) : "",
      longitude: row.longitude !== null ? String(row.longitude) : "",
      zoneRadiusM: row.zoneRadiusM !== null ? String(row.zoneRadiusM) : "",
    });
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = editing
        ? await updateSchoolAction(editing.id, form)
        : await createSchoolAction(form);
      if (res.ok) {
        toast.success(res.message);
        setDialogOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    startTransition(async () => {
      const res = await deleteSchoolAction(deleteTarget.id);
      if (res.ok) {
        toast.success(res.message);
        setDeleteTarget(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border/70 pb-5 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <Badge variant="outline" className="font-mono text-[10px] uppercase">
            DATA INSTITUSI · MULTI-UNIT
          </Badge>
          <h1 className="font-display text-2xl font-semibold tracking-tight">
            Manajemen Lembaga
          </h1>
          <p className="text-xs text-muted-foreground">
            Kelola data unit sekolah (TK, SD, SMP, SMA, SMK), jam operasional,
            dan titik koordinat zonasi PPDB/presensi.
          </p>
        </div>

        {canCreateDelete && (
          <Button
            type="button"
            size="sm"
            onClick={openCreate}
            className="h-9 gap-1.5 rounded-lg text-xs"
          >
            <Plus className="size-4" aria-hidden="true" />
            Tambah Sekolah
          </Button>
        )}
      </div>

      {/* Info Banner matching reference */}
      <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-xs">
        <Building2
          className="mt-0.5 size-4 shrink-0 text-primary"
          aria-hidden="true"
        />
        <div className="space-y-0.5">
          <p className="font-medium text-foreground">Pengaturan Multi-Unit</p>
          <p className="text-muted-foreground">
            Setiap unit lembaga memiliki pengaturan jam operasional, koordinat
            geofencing, dan kuota PPDB masing-masing secara terisolasi.
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Nama Sekolah</TableHead>
              <TableHead className="text-xs">Jenjang</TableHead>
              <TableHead className="text-xs">Jam Operasional</TableHead>
              <TableHead className="text-xs">Lokasi Peta / Zonasi</TableHead>
              <TableHead className="text-xs">Akun</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {schools.map((row, idx) => {
              const allowEdit =
                canEditAny || (userSchoolId !== null && userSchoolId === row.id);
              const hasGeo = row.latitude !== null && row.longitude !== null;
              return (
                <TableRow key={row.id}>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {idx + 1}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-foreground">{row.name}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      NPSN {row.npsn ?? "—"}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="font-mono text-[11px]">
                      {row.level}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                      <Clock
                        className="size-3.5 text-muted-foreground"
                        aria-hidden="true"
                      />
                      {row.openTime} | {row.closeTime}
                    </span>
                  </TableCell>
                  <TableCell>
                    {hasGeo ? (
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs text-emerald-700 dark:text-emerald-300">
                        <MapPin className="size-3.5" aria-hidden="true" />
                        {row.latitude?.toFixed(4)}, {row.longitude?.toFixed(4)} (
                        {row.zoneRadiusM ?? 150}m)
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Belum Atur
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {row.userCount}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {allowEdit && (
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          aria-label={`Edit ${row.name}`}
                          onClick={() => openEdit(row)}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </Button>
                      )}
                      {canCreateDelete && (
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          aria-label={`Hapus ${row.name}`}
                          onClick={() => setDeleteTarget(row)}
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {schools.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada data unit lembaga.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit Lembaga: ${editing.name}` : "Tambah Unit Sekolah"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Lengkapi identitas unit, jam operasional masuk/pulang, dan tentukan titik
              lokasi sekolah langsung pada peta.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="school-name" className="text-xs">
                  Nama Sekolah / Unit *
                </Label>
                <Input
                  id="school-name"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Contoh: SMA NEGERI 1"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="school-level" className="text-xs">
                  Jenjang *
                </Label>
                <Select
                  value={form.level}
                  onValueChange={(v) =>
                    setForm({ ...form, level: v as SchoolRow["level"] })
                  }
                >
                  <SelectTrigger id="school-level" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {selectableLevels.map((lvl) => (
                      <SelectItem key={lvl} value={lvl}>
                        {lvl}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="school-npsn" className="text-xs">
                  NPSN
                </Label>
                <Input
                  id="school-npsn"
                  value={form.npsn}
                  onChange={(e) => setForm({ ...form, npsn: e.target.value })}
                  placeholder="20100001"
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="school-open" className="text-xs">
                  Jam Masuk *
                </Label>
                <Input
                  id="school-open"
                  type="time"
                  required
                  value={form.openTime}
                  onChange={(e) =>
                    setForm({ ...form, openTime: e.target.value })
                  }
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="school-close" className="text-xs">
                  Jam Pulang *
                </Label>
                <Input
                  id="school-close"
                  type="time"
                  required
                  value={form.closeTime}
                  onChange={(e) =>
                    setForm({ ...form, closeTime: e.target.value })
                  }
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="school-address" className="text-xs">
                Alamat Lengkap
              </Label>
              <Input
                id="school-address"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Jl. Pendidikan..."
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="school-lat" className="text-xs">
                  Latitude Peta
                </Label>
                <Input
                  id="school-lat"
                  type="number"
                  step="any"
                  value={form.latitude}
                  onChange={(e) =>
                    setForm({ ...form, latitude: e.target.value })
                  }
                  placeholder="-6.2088"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="school-lng" className="text-xs">
                  Longitude Peta
                </Label>
                <Input
                  id="school-lng"
                  type="number"
                  step="any"
                  value={form.longitude}
                  onChange={(e) =>
                    setForm({ ...form, longitude: e.target.value })
                  }
                  placeholder="106.8456"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="school-radius" className="text-xs">
                  Radius Zona (m)
                </Label>
                <Input
                  id="school-radius"
                  type="number"
                  min={10}
                  value={form.zoneRadiusM}
                  onChange={(e) =>
                    setForm({ ...form, zoneRadiusM: e.target.value })
                  }
                  placeholder="150"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            {dialogOpen && (
              <SchoolMapPicker
                key={editing ? `edit-${editing.id}` : "create-school"}
                latitude={form.latitude}
                longitude={form.longitude}
                zoneRadiusM={form.zoneRadiusM}
                onPick={handleMapPick}
              />
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending && (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                )}
                {editing ? "Simpan Perubahan" : "Simpan Sekolah"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Unit Lembaga?</DialogTitle>
            <DialogDescription className="text-xs">
              Anda yakin ingin menghapus{" "}
              <strong className="text-foreground">{deleteTarget?.name}</strong>?
              Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={handleDelete}
              className="gap-1.5"
            >
              {isPending && (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              )}
              Ya, Hapus Lembaga
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
