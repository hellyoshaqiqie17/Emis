"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteCmsTeamAction,
  toggleCmsTeamAction,
  upsertCmsTeamAction,
} from "@/actions/cms";
import type { CmsTeam, School } from "@/db/schema";
import { CMS_TEAM_DIVISIONS } from "@/lib/phase6-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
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
import { Textarea } from "@/components/ui/textarea";

export function CmsTeamsClient({
  schools,
  teams,
}: {
  schools: School[];
  teams: CmsTeam[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [open, setOpen] = React.useState(false);

  const allowGlobal = schools.length > 1;
  const defaultSchoolVal = allowGlobal ? "NONE" : String(schools[0]?.id ?? "NONE");

  const [editingId, setEditingId] = React.useState<number | undefined>();
  const [schoolId, setSchoolId] = React.useState(defaultSchoolVal);
  const [fullName, setFullName] = React.useState("");
  const [roleTitle, setRoleTitle] = React.useState("");
  const [division, setDivision] = React.useState<string>(CMS_TEAM_DIVISIONS[0]);
  const [bio, setBio] = React.useState("");
  const [sortOrder, setSortOrder] = React.useState("1");

  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);

  const openCreate = () => {
    setEditingId(undefined);
    setSchoolId(defaultSchoolVal);
    setFullName("");
    setRoleTitle("");
    setDivision(CMS_TEAM_DIVISIONS[0]);
    setBio("");
    setSortOrder(String(teams.length + 1));
    setOpen(true);
  };

  const openEdit = (t: CmsTeam) => {
    setEditingId(t.id);
    setSchoolId(t.schoolId ? String(t.schoolId) : defaultSchoolVal);
    setFullName(t.fullName);
    setRoleTitle(t.roleTitle);
    setDivision(t.division);
    setBio(t.bio ?? "");
    setSortOrder(String(t.sortOrder));
    setOpen(true);
  };

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await upsertCmsTeamAction({
        id: editingId,
        schoolId: schoolId !== "NONE" ? Number(schoolId) : null,
        fullName,
        roleTitle,
        division,
        bio,
        sortOrder: Number(sortOrder) || 1,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setOpen(false);
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Portal Website (CMS)"
        title="Struktur Organisasi Web"
        description="Kelola profil pimpinan yayasan, kepala sekolah unit, dan pengurus komite pada website lembaga."
        actions={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Pengurus
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {teams.map((t) => (
          <Card key={t.id} className="flex flex-col justify-between">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="outline">{t.division}</Badge>
                <Badge variant={t.isActive ? "default" : "secondary"}>
                  {t.isActive ? "Tampil" : "Sembunyi"}
                </Badge>
              </div>
              <CardTitle className="pt-1 text-base">{t.fullName}</CardTitle>
              <CardDescription className="text-xs font-medium text-primary">
                {t.roleTitle}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="line-clamp-3 text-xs text-muted-foreground">
                {t.bio ?? (t.schoolId ? schoolMap.get(t.schoolId) : "Yayasan Pendidikan Smart Cendekia")}
              </p>
              <div className="flex justify-end gap-1">
                <Button size="icon" variant="ghost" onClick={() => openEdit(t)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      const r = await toggleCmsTeamAction(t.id);
                      if (r.ok) toast.success(r.message);
                      else toast.error(r.message);
                      router.refresh();
                    })
                  }
                >
                  <Power className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="text-destructive"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      const r = await deleteCmsTeamAction(t.id);
                      if (r.ok) toast.success(r.message);
                      else toast.error(r.message);
                      router.refresh();
                    })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Pengurus" : "Tambah Pengurus Baru"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={onSave} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Divisi</Label>
                <Select value={division} onValueChange={setDivision}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CMS_TEAM_DIVISIONS.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Unit Sekolah</Label>
                <Select value={schoolId} onValueChange={setSchoolId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {allowGlobal && <SelectItem value="NONE">Yayasan (Pusat)</SelectItem>}
                    {schools.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Nama Lengkap &amp; Gelar</Label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5 col-span-2">
                <Label>Jabatan</Label>
                <Input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Urutan</Label>
                <Input
                  type="number"
                  min={1}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Biografi Singkat</Label>
              <Textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Simpan Pengurus
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
