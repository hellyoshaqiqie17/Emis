"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckSquare,
  CreditCard,
  Loader2,
  Pencil,
  Plus,
  Power,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import {
  createUserAction,
  deleteUserAction,
  toggleUserStatusAction,
  updateUserAction,
} from "@/actions/users";
import {
  buildGroupLabelMap,
  filterAssignablePermissionTree,
  PermissionTreePicker,
} from "@/components/roles/permission-tree-picker";
import type { School } from "@/db/schema";
import {
  extractAllowedBasePaths,
  filterPermissionEntriesByRestricted,
  summarizePermissionActions,
  type PermissionSectionOption,
} from "@/lib/nav";
import {
  isGlobalRole,
  ROLE_LABEL,
  ROLES,
  type Role,
} from "@/lib/roles";
import { cn } from "@/lib/utils";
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
  SelectGroup,
  SelectItem,
  SelectLabel,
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

export type CustomRoleOption = {
  id: number;
  name: string;
  code: string;
  scope: "GLOBAL" | "UNIT";
  schoolId: number | null;
};

export type SafeUserRow = {
  id: number;
  name: string;
  username: string;
  email: string | null;
  role: Role;
  customRoleId: number | null;
  customAllowedPaths: string[] | null;
  customRoleName: string | null;
  customRoleIsActive: boolean | null;
  schoolId: number | null;
  schoolName: string | null;
  rfid: string | null;
  phone: string | null;
  isActive: boolean;
};

type FormState = {
  name: string;
  username: string;
  email: string;
  password: string;
  accessMode: "role" | "custom_menus";
  roleSelection: string;
  customScope: "UNIT" | "GLOBAL";
  customAllowedPaths: string[];
  schoolId: string;
  rfid: string;
  phone: string;
  isActive: boolean;
};

export function UsersClient({
  users,
  schools,
  customRoles,
  permissionTree,
  restrictedPaths,
  currentUserId,
  currentUserRole,
  currentUserSchoolId,
}: {
  users: SafeUserRow[];
  schools: Pick<School, "id" | "name" | "level">[];
  customRoles: CustomRoleOption[];
  permissionTree: PermissionSectionOption[];
  restrictedPaths: string[];
  currentUserId: number;
  currentUserRole: Role;
  currentUserSchoolId: number | null;
}) {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState<string>("ALL");
  const [schoolFilter, setSchoolFilter] = React.useState<string>("ALL");

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<SafeUserRow | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<SafeUserRow | null>(null);
  const [isPending, startTransition] = React.useTransition();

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

  const assignableRoles = React.useMemo(() => {
    const generalRoles = ROLES.filter((r) => r !== "ADMIN_PESANTREN" && r !== "USTADZ");
    if (currentUserRole === "SUPER_ADMIN") return generalRoles;
    if (currentUserRole === "ADMIN_YAYASAN") {
      return generalRoles.filter((r) => r !== "SUPER_ADMIN");
    }
    return generalRoles.filter((r) => !isGlobalRole(r));
  }, [currentUserRole]);

  const customRoleMap = React.useMemo(
    () => new Map(customRoles.map((r) => [r.id, r])),
    [customRoles],
  );

  const defaultUnitSchoolId = React.useMemo(() => {
    if (currentUserRole === "ADMIN_LEMBAGA" && currentUserSchoolId) {
      return String(currentUserSchoolId);
    }
    return schools[0] ? String(schools[0].id) : "";
  }, [currentUserRole, currentUserSchoolId, schools]);

  const makeInitialForm = React.useCallback((): FormState => {
    return {
      name: "",
      username: "",
      email: "",
      password: "",
      accessMode: "role",
      roleSelection: "BUILTIN:GURU",
      customScope: "UNIT",
      customAllowedPaths: [],
      schoolId: defaultUnitSchoolId,
      rfid: "",
      phone: "",
      isActive: true,
    };
  }, [defaultUnitSchoolId]);

  const [form, setForm] = React.useState<FormState>(makeInitialForm);

  const parsedSelection = React.useMemo(() => {
    if (form.roleSelection.startsWith("CUSTOM:")) {
      const id = Number(form.roleSelection.slice("CUSTOM:".length));
      const matched = customRoleMap.get(id);
      if (matched) {
        return {
          kind: "custom" as const,
          customRole: matched,
          role: (matched.scope === "GLOBAL" ? "DIREKTUR" : "TATA_USAHA") as Role,
          customRoleId: matched.id,
          isGlobal: matched.scope === "GLOBAL",
          lockedSchoolId: matched.schoolId,
        };
      }
      if (editing && editing.customRoleId === id) {
        return {
          kind: "custom" as const,
          customRole: null,
          role: editing.role,
          customRoleId: id,
          isGlobal: isGlobalRole(editing.role),
          lockedSchoolId: editing.schoolId,
        };
      }
    }
    const builtInRole = (
      form.roleSelection.startsWith("BUILTIN:")
        ? form.roleSelection.slice("BUILTIN:".length)
        : "GURU"
    ) as Role;
    return {
      kind: "builtin" as const,
      customRole: null,
      role: builtInRole,
      customRoleId: null as number | null,
      isGlobal: isGlobalRole(builtInRole),
      lockedSchoolId: null as number | null,
    };
  }, [form.roleSelection, customRoleMap, editing]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "ALL") {
        if (roleFilter === "DIRECT_CUSTOM") {
          if (!Array.isArray(u.customAllowedPaths)) return false;
        } else if (roleFilter.startsWith("CUSTOM:")) {
          if (String(u.customRoleId ?? "") !== roleFilter.slice("CUSTOM:".length)) {
            return false;
          }
        } else if (
          u.role !== roleFilter ||
          u.customRoleId !== null ||
          Array.isArray(u.customAllowedPaths)
        ) {
          return false;
        }
      }
      if (schoolFilter === "GLOBAL" && u.schoolId !== null) return false;
      if (
        schoolFilter !== "ALL" &&
        schoolFilter !== "GLOBAL" &&
        String(u.schoolId) !== schoolFilter
      ) {
        return false;
      }
      if (!q) return true;
      const directLabel = Array.isArray(u.customAllowedPaths)
        ? "akses khusus"
        : "";
      return (
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.email ?? "").toLowerCase().includes(q) ||
        (u.rfid ?? "").toLowerCase().includes(q) ||
        (u.customRoleName ?? "").toLowerCase().includes(q) ||
        directLabel.includes(q)
      );
    });
  }, [users, search, roleFilter, schoolFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(makeInitialForm());
    setDialogOpen(true);
  };

  const openEdit = (row: SafeUserRow) => {
    setEditing(row);
    const hasDirectMenus = Array.isArray(row.customAllowedPaths);
    setForm({
      name: row.name,
      username: row.username,
      email: row.email ?? "",
      password: "",
      accessMode: hasDirectMenus ? "custom_menus" : "role",
      roleSelection: row.customRoleId
        ? `CUSTOM:${row.customRoleId}`
        : `BUILTIN:${row.role}`,
      customScope: hasDirectMenus
        ? isGlobalRole(row.role)
          ? "GLOBAL"
          : "UNIT"
        : "UNIT",
      customAllowedPaths: hasDirectMenus
        ? filterPermissionEntriesByRestricted(
            row.customAllowedPaths ?? [],
            restrictedSet,
          )
        : [],
      schoolId: row.schoolId ? String(row.schoolId) : defaultUnitSchoolId,
      rfid: row.rfid ?? "",
      phone: row.phone ?? "",
      isActive: row.isActive,
    });
    setDialogOpen(true);
  };

  const switchAccessMode = (nextMode: "role" | "custom_menus") => {
    if (editing?.id === currentUserId) return;
    setForm((prev) => ({
      ...prev,
      accessMode: nextMode,
      schoolId:
        nextMode === "custom_menus"
          ? prev.customScope === "GLOBAL"
            ? ""
            : prev.schoolId || defaultUnitSchoolId
          : isGlobalRole(parsedSelection.role)
            ? ""
            : prev.schoolId || defaultUnitSchoolId,
    }));
  };

  const handleRoleSelectionChange = (nextVal: string) => {
    if (nextVal.startsWith("CUSTOM:")) {
      const id = Number(nextVal.slice("CUSTOM:".length));
      const cr = customRoleMap.get(id);
      if (cr) {
        const nextSchoolId =
          cr.scope === "GLOBAL"
            ? ""
            : cr.schoolId !== null
              ? String(cr.schoolId)
              : form.schoolId || defaultUnitSchoolId;
        setForm((prev) => ({
          ...prev,
          roleSelection: nextVal,
          schoolId: nextSchoolId,
        }));
        return;
      }
    }

    const builtIn = nextVal.startsWith("BUILTIN:")
      ? (nextVal.slice("BUILTIN:".length) as Role)
      : ("GURU" as Role);
    const nextSchoolId = isGlobalRole(builtIn)
      ? ""
      : form.schoolId || defaultUnitSchoolId;

    setForm((prev) => ({
      ...prev,
      roleSelection: nextVal,
      schoolId: nextSchoolId,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      form.accessMode === "custom_menus" &&
      form.customAllowedPaths.length === 0
    ) {
      toast.error("Pilih minimal 1 menu atau sub-bagian yang dapat diakses.");
      return;
    }

    startTransition(async () => {
      const isChecklist = form.accessMode === "custom_menus";
      const effectiveCustomScope =
        currentUserRole === "ADMIN_LEMBAGA" ? "UNIT" : form.customScope;
      const payload = {
        name: form.name,
        username: form.username,
        email: form.email,
        password: form.password,
        accessMode: form.accessMode,
        customScope: effectiveCustomScope,
        customAllowedPaths: isChecklist ? form.customAllowedPaths : null,
        role: isChecklist
          ? effectiveCustomScope === "GLOBAL"
            ? ("DIREKTUR" as Role)
            : ("TATA_USAHA" as Role)
          : parsedSelection.role,
        customRoleId: isChecklist ? null : parsedSelection.customRoleId,
        schoolId: isChecklist
          ? effectiveCustomScope === "GLOBAL"
            ? null
            : form.schoolId
          : parsedSelection.isGlobal
            ? null
            : parsedSelection.lockedSchoolId !== null
              ? String(parsedSelection.lockedSchoolId)
              : form.schoolId,
        rfid: form.rfid,
        phone: form.phone,
        isActive: form.isActive,
      };
      const res = editing
        ? await updateUserAction(editing.id, payload)
        : await createUserAction(payload);

      if (res.ok) {
        toast.success(res.message);
        setDialogOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const handleToggle = (row: SafeUserRow) => {
    startTransition(async () => {
      const res = await toggleUserStatusAction(row.id);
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
      const res = await deleteUserAction(deleteTarget.id);
      if (res.ok) {
        toast.success(res.message);
        setDeleteTarget(null);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const isChecklistMode = form.accessMode === "custom_menus";
  const selectedRoleIsGlobal = isChecklistMode
    ? form.customScope === "GLOBAL"
    : parsedSelection.isGlobal;
  const schoolLockedByCustomRole =
    !isChecklistMode &&
    parsedSelection.kind === "custom" &&
    parsedSelection.lockedSchoolId !== null;

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border/70 pb-5 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <Badge variant="outline" className="font-mono text-[10px] uppercase">
            OTORISASI AKSES · ROLE &amp; CHECKLIST MENU
          </Badge>
          <h1 className="font-display text-2xl font-semibold tracking-tight">
            Manajemen User
          </h1>
          <p className="text-xs text-muted-foreground">
            Kelola akun pengguna lintas unit, pilih peran bawaan / role khusus,
            atau centang langsung menu yang dapat diakses oleh pengguna baru.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 rounded-lg text-xs"
          >
            <Link href="/roles">
              <Shield className="size-3.5" aria-hidden="true" />
              Kelola Role Khusus
            </Link>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={openCreate}
            className="h-9 gap-1.5 rounded-lg text-xs"
          >
            <Plus className="size-4" aria-hidden="true" />
            Tambah User
          </Button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="grid gap-3 rounded-xl border border-border/80 bg-card p-3.5 sm:grid-cols-12 ag-card-shadow">
        <div className="relative sm:col-span-5">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Cari nama, username, email, atau RFID"
            placeholder="Cari nama, username, email, RFID, atau role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pl-8 text-xs"
          />
        </div>

        <div className="sm:col-span-4">
          <Select value={roleFilter} onValueChange={setRoleFilter}>
            <SelectTrigger aria-label="Filter role" className="h-9 text-xs">
              <SelectValue placeholder="-- Semua Role --" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">-- Semua Role --</SelectItem>
              <SelectItem value="DIRECT_CUSTOM">
                Akses Khusus (Checklist per User)
              </SelectItem>
              {customRoles.length > 0 && (
                <SelectGroup>
                  <SelectLabel>Role Khusus (Template)</SelectLabel>
                  {customRoles.map((cr) => (
                    <SelectItem key={`filter-cr-${cr.id}`} value={`CUSTOM:${cr.id}`}>
                      {cr.name} (Khusus)
                    </SelectItem>
                  ))}
                </SelectGroup>
              )}
              <SelectGroup>
                <SelectLabel>Role Bawaan Sistem</SelectLabel>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div className="sm:col-span-3">
          <Select value={schoolFilter} onValueChange={setSchoolFilter}>
            <SelectTrigger aria-label="Filter lembaga" className="h-9 text-xs">
              <SelectValue placeholder="-- Semua Lembaga --" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">-- Semua Lembaga --</SelectItem>
              <SelectItem value="GLOBAL">Global (Yayasan)</SelectItem>
              {schools.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Users Table */}
      <div className="overflow-x-auto rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="w-12 text-xs">No</TableHead>
              <TableHead className="text-xs">Pengguna</TableHead>
              <TableHead className="text-xs">RFID (Kartu)</TableHead>
              <TableHead className="text-xs">Role / Hak Akses</TableHead>
              <TableHead className="text-xs">Lembaga</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-right text-xs">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((row, idx) => {
              const isSelf = row.id === currentUserId;
              const lockedSuper =
                row.role === "SUPER_ADMIN" && currentUserRole !== "SUPER_ADMIN";
              const directSummary = Array.isArray(row.customAllowedPaths)
                ? summarizePermissionActions(row.customAllowedPaths)
                : null;
              const directGroupBadges = Array.isArray(row.customAllowedPaths)
                ? Array.from(
                    new Set(
                      extractAllowedBasePaths(row.customAllowedPaths)
                        .map((p) => groupMetaByHref.get(p))
                        .filter((x): x is string => Boolean(x)),
                    ),
                  )
                : [];

              return (
                <TableRow key={row.id}>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {idx + 1}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-foreground">{row.name}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      @{row.username}
                      {row.email ? ` · ${row.email}` : ""}
                    </div>
                  </TableCell>
                  <TableCell>
                    {row.rfid ? (
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-border/80 bg-muted/40 px-2 py-0.5 font-mono text-[11px]">
                        <CreditCard
                          className="size-3 text-primary"
                          aria-hidden="true"
                        />
                        {row.rfid}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {Array.isArray(row.customAllowedPaths) ? (
                      <div className="flex flex-wrap items-center gap-1">
                        <Badge
                          variant={isGlobalRole(row.role) ? "default" : "secondary"}
                          className="text-[11px]"
                        >
                          Akses Khusus
                        </Badge>
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {directSummary
                            ? `${directSummary.modules} modul (V:${directSummary.view}·U:${directSummary.update}·D:${directSummary.del})`
                            : "0 modul"}
                        </Badge>
                        {directGroupBadges.slice(0, 2).map((grpName) => (
                          <Badge
                            key={grpName}
                            variant="secondary"
                            className="text-[10px] font-normal"
                          >
                            {grpName}
                          </Badge>
                        ))}
                        {directGroupBadges.length > 2 && (
                          <span className="text-[10px] text-muted-foreground">
                            +{directGroupBadges.length - 2} grup
                          </span>
                        )}
                      </div>
                    ) : row.customRoleId && row.customRoleName ? (
                      <div className="flex flex-wrap items-center gap-1">
                        <Badge
                          variant={isGlobalRole(row.role) ? "default" : "secondary"}
                          className="text-[11px]"
                        >
                          {row.customRoleName}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          Khusus
                        </Badge>
                        {row.customRoleIsActive === false && (
                          <Badge variant="destructive" className="text-[10px]">
                            Role Nonaktif
                          </Badge>
                        )}
                      </div>
                    ) : (
                      <Badge
                        variant={isGlobalRole(row.role) ? "default" : "secondary"}
                        className="text-[11px]"
                      >
                        {ROLE_LABEL[row.role]}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    {row.schoolName ?? (
                      <span className="font-mono text-[11px] text-muted-foreground">
                        -- Global --
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {row.isActive ? (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                        <UserCheck className="size-3.5" aria-hidden="true" />
                        Aktif
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                        <UserX className="size-3.5" aria-hidden="true" />
                        Nonaktif
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {!lockedSuper && (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            aria-label={`Edit ${row.name}`}
                            onClick={() => openEdit(row)}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                          </Button>
                          {!isSelf && (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="icon-sm"
                                aria-label={
                                  row.isActive
                                    ? `Nonaktifkan ${row.name}`
                                    : `Aktifkan ${row.name}`
                                }
                                onClick={() => handleToggle(row)}
                                disabled={isPending}
                              >
                                <Power
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="icon-sm"
                                aria-label={`Hapus ${row.name}`}
                                onClick={() => setDeleteTarget(row)}
                                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              >
                                <Trash2
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              </Button>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  Tidak ada akun yang sesuai dengan filter saat ini.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          className={cn(
            "max-h-[90vh] overflow-y-auto",
            isChecklistMode ? "sm:max-w-3xl" : "sm:max-w-lg",
          )}
        >
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit Akun: ${editing.username}` : "Tambah Pengguna Baru"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Tentukan peran akses bawaan / role khusus atau centang langsung
              menu dan sub-bagian yang dapat dibuka pengguna ini.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="u-name" className="text-xs">
                  Nama Lengkap *
                </Label>
                <Input
                  id="u-name"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Nama lengkap"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="u-username" className="text-xs">
                  Username *
                </Label>
                <Input
                  id="u-username"
                  required
                  value={form.username}
                  onChange={(e) =>
                    setForm({ ...form, username: e.target.value })
                  }
                  placeholder="mis. staf_jadwal"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="u-email" className="text-xs">
                  Email
                </Label>
                <Input
                  id="u-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="nama@eduroomapp.com"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="u-password" className="text-xs">
                  {editing
                    ? "Kata Sandi Baru (Kosongkan jika tetap)"
                    : "Kata Sandi *"}
                </Label>
                <Input
                  id="u-password"
                  type="password"
                  required={!editing}
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                  placeholder={editing ? "••••••••" : "Minimal 6 karakter"}
                />
              </div>
            </div>

            {/* Segmented Access Mode Switcher */}
            <div className="space-y-2">
              <Label className="text-xs">Metode Penentuan Hak Akses *</Label>
              <div
                role="tablist"
                aria-label="Metode hak akses pengguna"
                className="grid grid-cols-2 gap-1 rounded-xl border border-border/80 bg-muted/50 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isChecklistMode}
                  disabled={editing?.id === currentUserId}
                  onClick={() => switchAccessMode("role")}
                  className={cn(
                    "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50",
                    !isChecklistMode
                      ? "bg-card font-semibold text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Shield className="size-3.5" aria-hidden="true" />
                  Pilih Role (Bawaan / Template)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isChecklistMode}
                  disabled={editing?.id === currentUserId}
                  onClick={() => switchAccessMode("custom_menus")}
                  className={cn(
                    "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50",
                    isChecklistMode
                      ? "bg-card font-semibold text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <CheckSquare className="size-3.5 text-primary" aria-hidden="true" />
                  Checklist Menu Akses
                </button>
              </div>
            </div>

            {!isChecklistMode ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="u-role" className="text-xs">
                    Role / Hak Akses *
                  </Label>
                  <Select
                    value={form.roleSelection}
                    disabled={editing?.id === currentUserId}
                    onValueChange={handleRoleSelectionChange}
                  >
                    <SelectTrigger id="u-role" className="w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {editing?.customRoleId &&
                        editing.customRoleName &&
                        !customRoleMap.has(editing.customRoleId) && (
                          <SelectGroup>
                            <SelectLabel>Role Khusus Saat Ini (Nonaktif)</SelectLabel>
                            <SelectItem value={`CUSTOM:${editing.customRoleId}`}>
                              {editing.customRoleName} (Nonaktif)
                            </SelectItem>
                          </SelectGroup>
                        )}
                      {customRoles.length > 0 && (
                        <SelectGroup>
                          <SelectLabel>Role Khusus (Custom)</SelectLabel>
                          {customRoles.map((cr) => (
                            <SelectItem key={`cr-${cr.id}`} value={`CUSTOM:${cr.id}`}>
                              {cr.name} ({cr.scope === "GLOBAL" ? "Global" : "Unit"})
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      )}
                      <SelectGroup>
                        <SelectLabel>Role Bawaan Sistem</SelectLabel>
                        {assignableRoles.map((r) => (
                          <SelectItem key={r} value={`BUILTIN:${r}`}>
                            {ROLE_LABEL[r]}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="u-school" className="text-xs">
                    Unit Lembaga
                  </Label>
                  <Select
                    value={selectedRoleIsGlobal ? "GLOBAL" : form.schoolId}
                    disabled={
                      selectedRoleIsGlobal ||
                      currentUserRole === "ADMIN_LEMBAGA" ||
                      schoolLockedByCustomRole
                    }
                    onValueChange={(v) => setForm({ ...form, schoolId: v })}
                  >
                    <SelectTrigger id="u-school" className="w-full text-xs">
                      <SelectValue placeholder="-- Pilih Lembaga --" />
                    </SelectTrigger>
                    <SelectContent>
                      {selectedRoleIsGlobal && (
                        <SelectItem value="GLOBAL">Global (Yayasan)</SelectItem>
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
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="u-custom-scope" className="text-xs">
                      Cakupan Data Akun *
                    </Label>
                    <Select
                      value={
                        currentUserRole === "ADMIN_LEMBAGA"
                          ? "UNIT"
                          : form.customScope
                      }
                      disabled={currentUserRole === "ADMIN_LEMBAGA"}
                      onValueChange={(v) => {
                        const nextScope = v as "UNIT" | "GLOBAL";
                        setForm((prev) => ({
                          ...prev,
                          customScope: nextScope,
                          schoolId:
                            nextScope === "GLOBAL"
                              ? ""
                              : prev.schoolId || defaultUnitSchoolId,
                        }));
                      }}
                    >
                      <SelectTrigger id="u-custom-scope" className="w-full text-xs">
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
                    <Label htmlFor="u-school" className="text-xs">
                      Unit Lembaga
                    </Label>
                    <Select
                      value={selectedRoleIsGlobal ? "GLOBAL" : form.schoolId}
                      disabled={
                        selectedRoleIsGlobal ||
                        currentUserRole === "ADMIN_LEMBAGA"
                      }
                      onValueChange={(v) => setForm({ ...form, schoolId: v })}
                    >
                      <SelectTrigger id="u-school" className="w-full text-xs">
                        <SelectValue placeholder="-- Pilih Lembaga --" />
                      </SelectTrigger>
                      <SelectContent>
                        {selectedRoleIsGlobal && (
                          <SelectItem value="GLOBAL">Global (Yayasan)</SelectItem>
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

                <PermissionTreePicker
                  permissionTree={permissionTree}
                  restrictedPaths={restrictedPaths}
                  selectedPaths={form.customAllowedPaths}
                  onChange={(nextPaths) =>
                    setForm((prev) => ({ ...prev, customAllowedPaths: nextPaths }))
                  }
                  maxHeightClassName="max-h-[300px]"
                />
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="u-rfid" className="text-xs">
                  UID Kartu RFID (Opsional)
                </Label>
                <Input
                  id="u-rfid"
                  value={form.rfid}
                  onChange={(e) => setForm({ ...form, rfid: e.target.value })}
                  placeholder="Tap / ketik nomor UID kartu"
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="u-phone" className="text-xs">
                  No. WhatsApp / Telepon
                </Label>
                <Input
                  id="u-phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="0812xxxxxxxx"
                  className="font-mono text-xs"
                />
              </div>
            </div>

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
                {editing ? "Simpan Perubahan" : "Buat Akun"}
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
            <DialogTitle>Hapus Akun Pengguna?</DialogTitle>
            <DialogDescription className="text-xs">
              Akun <strong className="text-foreground">{deleteTarget?.name}</strong>{" "}
              (@{deleteTarget?.username}) akan dihapus permanen.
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
              Ya, Hapus Akun
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
