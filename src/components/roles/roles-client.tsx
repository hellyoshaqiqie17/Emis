"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckSquare,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Power,
  Search,
  Shield,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  createCustomRoleAction,
  deleteCustomRoleAction,
  toggleCustomRoleStatusAction,
  updateCustomRoleAction,
  type CustomRoleRow,
} from "@/actions/roles";
import {
  buildGroupLabelMap,
  filterAssignablePermissionTree,
  PermissionTreePicker,
} from "@/components/roles/permission-tree-picker";
import {
  extractAllowedBasePaths,
  filterPermissionEntriesByRestricted,
  summarizePermissionActions,
  type PermissionSectionOption,
} from "@/lib/nav";
import type { Role } from "@/lib/roles";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type SchoolOption = {
  id: number;
  name: string;
  level: string;
};

type RoleFormState = {
  name: string;
  code: string;
  description: string;
  scope: "GLOBAL" | "UNIT";
  schoolId: string;
  isActive: boolean;
};

function slugifyCode(name: string): string {
  return name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
}

export function RolesClient({
  roles,
  schools,
  permissionTree,
  restrictedPaths,
  currentUserRole,
  currentUserSchoolId,
}: {
  roles: CustomRoleRow[];
  schools: SchoolOption[];
  permissionTree: PermissionSectionOption[];
  restrictedPaths: string[];
  currentUserRole: Role;
  currentUserSchoolId: number | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [search, setSearch] = React.useState("");
  const [scopeFilter, setScopeFilter] = React.useState<"ALL" | "UNIT" | "GLOBAL">("ALL");

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CustomRoleRow | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<CustomRoleRow | null>(null);
  const [codeManuallyEdited, setCodeManuallyEdited] = React.useState(false);

  const [selectedPaths, setSelectedPaths] = React.useState<string[]>([]);

  const restrictedSet = React.useMemo(
    () => new Set(restrictedPaths),
    [restrictedPaths],
  );

  const visibleTree = React.useMemo(
    () => filterAssignablePermissionTree(permissionTree, restrictedPaths),
    [permissionTree, restrictedPaths],
  );

  const groupMetaByHref = React.useMemo(
    () => buildGroupLabelMap(visibleTree),
    [visibleTree],
  );

  const makeInitialForm = React.useCallback((): RoleFormState => {
    return {
      name: "",
      code: "",
      description: "",
      scope: "UNIT",
      schoolId:
        currentUserRole === "ADMIN_LEMBAGA" && currentUserSchoolId
          ? String(currentUserSchoolId)
          : schools[0]
            ? String(schools[0].id)
            : "ALL_UNIT_TEMPLATE",
      isActive: true,
    };
  }, [currentUserRole, currentUserSchoolId, schools]);

  const [form, setForm] = React.useState<RoleFormState>(makeInitialForm);

  const openCreate = () => {
    setEditing(null);
    setCodeManuallyEdited(false);
    setForm(makeInitialForm());
    setSelectedPaths([]);
    setDialogOpen(true);
  };

  const openEdit = (row: CustomRoleRow) => {
    setEditing(row);
    setCodeManuallyEdited(true);
    setForm({
      name: row.name,
      code: row.code,
      description: row.description ?? "",
      scope: row.scope,
      schoolId: row.schoolId ? String(row.schoolId) : "ALL_UNIT_TEMPLATE",
      isActive: row.isActive,
    });
    setSelectedPaths(
      filterPermissionEntriesByRestricted(row.allowedPaths, restrictedSet),
    );
    setDialogOpen(true);
  };

  const filteredRoles = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return roles.filter((r) => {
      if (scopeFilter !== "ALL" && r.scope !== scopeFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        (r.description ?? "").toLowerCase().includes(q) ||
        (r.schoolName ?? "").toLowerCase().includes(q)
      );
    });
  }, [roles, search, scopeFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPaths.length === 0) {
      toast.error("Pilih minimal 1 modul atau sub-halaman akses.");
      return;
    }

    startTransition(async () => {
      const payload = {
        name: form.name,
        code: form.code || slugifyCode(form.name),
        description: form.description,
        scope: currentUserRole === "ADMIN_LEMBAGA" ? "UNIT" : form.scope,
        schoolId:
          form.scope === "GLOBAL"
            ? null
            : form.schoolId === "ALL_UNIT_TEMPLATE"
              ? null
              : form.schoolId,
        allowedPaths: selectedPaths,
        isActive: form.isActive,
      };

      const res = editing
        ? await updateCustomRoleAction(editing.id, payload)
        : await createCustomRoleAction(payload);

      if (res.ok) {
        toast.success(res.message);
        setDialogOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const handleToggle = (row: CustomRoleRow) => {
    startTransition(async () => {
      const res = await toggleCustomRoleStatusAction(row.id);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    startTransition(async () => {
      const res = await deleteCustomRoleAction(deleteTarget.id);
      if (res.ok) {
        toast.success(res.message);
        setDeleteTarget(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const activeCount = roles.filter((r) => r.isActive).length;
  const totalAssignedUsers = roles.reduce((acc, r) => acc + r.assignedCount, 0);

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border/70 pb-5 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <Badge variant="outline" className="font-mono text-[10px] uppercase">
            OTORISASI AKSES DINAMIS
          </Badge>
          <h1 className="font-display text-2xl font-semibold tracking-tight">
            Manajemen Role &amp; Hak Akses
          </h1>
          <p className="text-xs text-muted-foreground">
            Buat role khusus lintas modul tanpa mengganggu 20 role bawaan sistem.
            Centang satu grup (misalnya Jadwal &amp; Presensi) untuk membuka
            seluruh sub-bagian di dalamnya secara otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 rounded-lg text-xs">
            <Link href="/users">
              <Users className="size-3.5" aria-hidden="true" />
              Kelola User
            </Link>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={openCreate}
            className="h-9 gap-1.5 rounded-lg text-xs"
          >
            <Plus className="size-4" aria-hidden="true" />
            Buat Role Khusus
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="py-4 ag-card-shadow">
          <CardContent className="flex items-center justify-between px-4">
            <div className="space-y-0.5">
              <p className="text-xs text-muted-foreground">Total Role Khusus</p>
              <p className="font-display text-2xl font-semibold tabular-nums">
                {roles.length}
              </p>
            </div>
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Shield className="size-5" aria-hidden="true" />
            </div>
          </CardContent>
        </Card>
        <Card className="py-4 ag-card-shadow">
          <CardContent className="flex items-center justify-between px-4">
            <div className="space-y-0.5">
              <p className="text-xs text-muted-foreground">Role Aktif</p>
              <p className="font-display text-2xl font-semibold tabular-nums">
                {activeCount}
              </p>
            </div>
            <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckSquare className="size-5" aria-hidden="true" />
            </div>
          </CardContent>
        </Card>
        <Card className="py-4 ag-card-shadow">
          <CardContent className="flex items-center justify-between px-4">
            <div className="space-y-0.5">
              <p className="text-xs text-muted-foreground">Akun Terpasang</p>
              <p className="font-display text-2xl font-semibold tabular-nums">
                {totalAssignedUsers}
              </p>
            </div>
            <div className="flex size-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300">
              <Layers className="size-5" aria-hidden="true" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Toolbar */}
      <div className="grid gap-3 rounded-xl border border-border/80 bg-card p-3.5 sm:grid-cols-12 ag-card-shadow">
        <div className="relative sm:col-span-8">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Cari nama, kode, deskripsi, atau lembaga"
            placeholder="Cari nama role, kode, atau unit lembaga..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pl-8 text-xs"
          />
        </div>
        <div className="sm:col-span-4">
          <Select
            value={scopeFilter}
            onValueChange={(v) => setScopeFilter(v as "ALL" | "UNIT" | "GLOBAL")}
          >
            <SelectTrigger aria-label="Filter cakupan role" className="h-9 text-xs">
              <SelectValue placeholder="-- Semua Cakupan --" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">-- Semua Cakupan --</SelectItem>
              <SelectItem value="UNIT">Unit Lembaga</SelectItem>
              <SelectItem value="GLOBAL">Global (Yayasan)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">Role Khusus</TableHead>
              <TableHead className="text-xs">Cakupan</TableHead>
              <TableHead className="text-xs">Hak Akses</TableHead>
              <TableHead className="text-xs">Pengguna</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredRoles.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Belum ada role khusus yang cocok. Klik &quot;Buat Role Khusus&quot;
                  untuk menambah matriks akses baru.
                </TableCell>
              </TableRow>
            ) : (
              filteredRoles.map((row) => {
                const basePaths = extractAllowedBasePaths(row.allowedPaths);
                const permSummary = summarizePermissionActions(row.allowedPaths);
                const groupBadges = Array.from(
                  new Set(
                    basePaths
                      .map((p) => groupMetaByHref.get(p))
                      .filter((x): x is string => Boolean(x)),
                  ),
                );
                return (
                  <TableRow key={row.id}>
                    <TableCell className="min-w-[200px]">
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold text-foreground">
                          {row.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {row.code}
                          </code>
                          {row.description && (
                            <span className="line-clamp-1 text-[11px] text-muted-foreground">
                              {row.description}
                            </span>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="space-y-0.5">
                        <Badge
                          variant={row.scope === "GLOBAL" ? "default" : "secondary"}
                          className="text-[10px]"
                        >
                          {row.scope === "GLOBAL" ? "Global Yayasan" : "Unit Lembaga"}
                        </Badge>
                        <p className="text-[11px] text-muted-foreground">
                          {row.scope === "GLOBAL"
                            ? "Lintas Semua Unit"
                            : (row.schoolName ?? "Semua Unit (Template)")}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="min-w-[240px]">
                      <div className="flex flex-wrap items-center gap-1">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {permSummary.modules} modul (V:{permSummary.view} · U:{permSummary.update} · D:{permSummary.del})
                        </Badge>
                        {groupBadges.slice(0, 2).map((grpName) => (
                          <Badge
                            key={grpName}
                            variant="secondary"
                            className="text-[10px] font-normal"
                          >
                            {grpName}
                          </Badge>
                        ))}
                        {groupBadges.length > 2 && (
                          <span className="text-[10px] text-muted-foreground">
                            +{groupBadges.length - 2} grup
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">
                      {row.assignedCount} akun
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={row.isActive ? "outline" : "secondary"}
                        className={
                          row.isActive
                            ? "border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
                            : "text-[10px] text-muted-foreground"
                        }
                      >
                        {row.isActive ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          aria-label={`Edit role ${row.name}`}
                          onClick={() => openEdit(row)}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          aria-label={
                            row.isActive
                              ? `Nonaktifkan role ${row.name}`
                              : `Aktifkan role ${row.name}`
                          }
                          disabled={isPending}
                          onClick={() => handleToggle(row)}
                        >
                          <Power className="size-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          aria-label={`Hapus role ${row.name}`}
                          className="text-destructive hover:text-destructive"
                          disabled={isPending}
                          onClick={() => setDeleteTarget(row)}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-display">
              {editing ? "Edit Role Khusus" : "Buat Role Khusus Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Tentukan identitas role dan pilih bagian mana saja yang dapat
              dibuka. Mencabang grup induk otomatis mengizinkan seluruh
              sub-bagiannya.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="role-name" className="text-xs">
                  Nama Role *
                </Label>
                <Input
                  id="role-name"
                  required
                  value={form.name}
                  placeholder="Contoh: Koordinator Jadwal & Presensi"
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      name: nextName,
                      code:
                        !editing && !codeManuallyEdited
                          ? slugifyCode(nextName)
                          : prev.code,
                    }));
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="role-code" className="text-xs">
                  Kode Role (Unik) *
                </Label>
                <Input
                  id="role-code"
                  required
                  value={form.code}
                  placeholder="KOOR_JADWAL_PRESENSI"
                  className="font-mono text-xs uppercase"
                  onChange={(e) => {
                    setCodeManuallyEdited(true);
                    setForm((prev) => ({
                      ...prev,
                      code: e.target.value.toUpperCase(),
                    }));
                  }}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="role-desc" className="text-xs">
                  Deskripsi (Opsional)
                </Label>
                <Input
                  id="role-desc"
                  value={form.description}
                  placeholder="Keterangan singkat tugas atau tanggung jawab role ini..."
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Cakupan Role *</Label>
                <Select
                  value={form.scope}
                  disabled={currentUserRole === "ADMIN_LEMBAGA"}
                  onValueChange={(v) => {
                    const nextScope = v as "GLOBAL" | "UNIT";
                    setForm((prev) => ({
                      ...prev,
                      scope: nextScope,
                      schoolId:
                        nextScope === "GLOBAL"
                          ? "ALL_UNIT_TEMPLATE"
                          : prev.schoolId ||
                            (schools[0] ? String(schools[0].id) : "ALL_UNIT_TEMPLATE"),
                    }));
                  }}
                >
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="UNIT">
                      Unit Lembaga (Terikat Sekolah)
                    </SelectItem>
                    <SelectItem value="GLOBAL">
                      Global Yayasan (Lintas Semua Unit)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Unit Lembaga</Label>
                <Select
                  value={
                    form.scope === "GLOBAL" ? "ALL_UNIT_TEMPLATE" : form.schoolId
                  }
                  disabled={
                    form.scope === "GLOBAL" || currentUserRole === "ADMIN_LEMBAGA"
                  }
                  onValueChange={(v) =>
                    setForm((prev) => ({ ...prev, schoolId: v }))
                  }
                >
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue placeholder="Pilih unit lembaga" />
                  </SelectTrigger>
                  <SelectContent>
                    {currentUserRole !== "ADMIN_LEMBAGA" && (
                      <SelectItem value="ALL_UNIT_TEMPLATE">
                        Semua Unit (Template Fleksibel)
                      </SelectItem>
                    )}
                    {schools.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.name} ({s.level})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border/80 bg-muted/25 px-3.5 py-2.5">
              <div className="space-y-0.5">
                <p className="text-xs font-medium">Status Role Aktif</p>
                <p className="text-[11px] text-muted-foreground">
                  Jika dinonaktifkan, seluruh akun pemakai role ini langsung
                  dilogout dan diblokir.
                </p>
              </div>
              <Switch
                checked={form.isActive}
                aria-label="Status role aktif"
                onCheckedChange={(checked) =>
                  setForm((prev) => ({ ...prev, isActive: checked }))
                }
              />
            </div>

            {/* Hierarchical 3-Level Permission Selector */}
            <PermissionTreePicker
              permissionTree={permissionTree}
              restrictedPaths={restrictedPaths}
              selectedPaths={selectedPaths}
              onChange={setSelectedPaths}
            />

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
                {editing ? "Simpan Perubahan" : "Simpan Role"}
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
            <DialogTitle>Hapus Role Khusus?</DialogTitle>
            <DialogDescription className="text-xs">
              Role <strong className="text-foreground">{deleteTarget?.name}</strong>{" "}
              ({deleteTarget?.code}) akan dihapus permanen. Role yang masih
              digunakan akun aktif tidak dapat dihapus sebelum akun dipindahkan.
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
              Ya, Hapus Role
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
