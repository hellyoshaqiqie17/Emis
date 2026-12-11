"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Languages, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteTranslationAction,
  upsertTranslationAction,
} from "@/actions/system-admin";
import type { CustomTranslation } from "@/db/schema";
import {
  slugifyTranslationKey,
  TRANSLATION_GROUP_LABEL,
  TRANSLATION_GROUPS,
} from "@/lib/phase7-helpers";
import { PageHeader } from "@/components/page-header";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function TranslationsClient({
  rows,
}: {
  rows: CustomTranslation[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [search, setSearch] = React.useState("");
  const [groupFilter, setGroupFilter] = React.useState("ALL");

  const [open, setOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<number | undefined>();
  const [keyCode, setKeyCode] = React.useState("");
  const [keyManuallyEdited, setKeyManuallyEdited] = React.useState(false);
  const [groupName, setGroupName] =
    React.useState<(typeof TRANSLATION_GROUPS)[number]>("CUSTOM");
  const [valueId, setValueId] = React.useState("");
  const [valueEn, setValueEn] = React.useState("");
  const [valuePt, setValuePt] = React.useState("");
  const [valueTet, setValueTet] = React.useState("");

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (groupFilter !== "ALL" && r.groupName !== groupFilter) return false;
      if (
        q &&
        !r.keyCode.toLowerCase().includes(q) &&
        !r.valueId.toLowerCase().includes(q) &&
        !r.valueEn.toLowerCase().includes(q) &&
        !r.valuePt.toLowerCase().includes(q) &&
        !r.valueTet.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [rows, groupFilter, search]);

  const openCreate = () => {
    setEditingId(undefined);
    setKeyCode("");
    setKeyManuallyEdited(false);
    setGroupName("CUSTOM");
    setValueId("");
    setValueEn("");
    setValuePt("");
    setValueTet("");
    setOpen(true);
  };

  const openEdit = (r: CustomTranslation) => {
    setEditingId(r.id);
    setKeyCode(r.keyCode);
    setKeyManuallyEdited(true);
    setGroupName(
      (TRANSLATION_GROUPS.includes(r.groupName as (typeof TRANSLATION_GROUPS)[number])
        ? r.groupName
        : "CUSTOM") as (typeof TRANSLATION_GROUPS)[number],
    );
    setValueId(r.valueId);
    setValueEn(r.valueEn);
    setValuePt(r.valuePt);
    setValueTet(r.valueTet);
    setOpen(true);
  };

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await upsertTranslationAction({
        id: editingId,
        keyCode,
        groupName,
        valueId,
        valueEn,
        valuePt,
        valueTet,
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
        eyebrow="Konfigurasi Bahasa (i18n)"
        title="Custom Translations"
        description="Kelola kamus label antarmuka 4 bahasa (Indonesia, English, Portugues, Tetun) yang aktif langsung di pengalih bahasa topbar."
        actions={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Kunci Bahasa
          </Button>
        }
      />

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Input
              placeholder="Cari key atau teks terjemahan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-sm"
            />
            <Select value={groupFilter} onValueChange={setGroupFilter}>
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Grup</SelectItem>
                {TRANSLATION_GROUPS.map((g) => (
                  <SelectItem key={g} value={g}>
                    {g}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div
            data-no-translate="true"
            className="overflow-x-auto rounded-lg border border-border"
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Key &amp; Grup</TableHead>
                  <TableHead>Indonesia (ID)</TableHead>
                  <TableHead>English (EN)</TableHead>
                  <TableHead>Portugues (PT)</TableHead>
                  <TableHead>Tetun (TET)</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-mono text-xs font-semibold">{r.keyCode}</div>
                      <Badge variant="outline" className="mt-1 text-[10px]">
                        {r.groupName}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">{r.valueId}</TableCell>
                    <TableCell className="text-xs">{r.valueEn}</TableCell>
                    <TableCell className="text-xs">{r.valuePt}</TableCell>
                    <TableCell className="text-xs">{r.valueTet}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => openEdit(r)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-destructive"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await deleteTranslationAction(r.id);
                              if (res.ok) toast.success(res.message);
                              else toast.error(res.message);
                              router.refresh();
                            })
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Languages className="h-4 w-4 text-primary" />
              {editingId ? "Edit Terjemahan" : "Tambah Kunci Terjemahan"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Cukup isi teks Bahasa Indonesia dan terjemahannya. Key Kode akan dibuat otomatis, dan label menu yang cocok akan langsung terterjemah saat ganti bahasa.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSave} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tr-id" className="text-xs">Bahasa Indonesia (ID) *</Label>
                <Input
                  id="tr-id"
                  value={valueId}
                  onChange={(e) => {
                    const next = e.target.value;
                    setValueId(next);
                    if (!keyManuallyEdited) {
                      setKeyCode(next.trim() ? slugifyTranslationKey(groupName, next) : "");
                    }
                  }}
                  placeholder="Contoh: Rombel / Kelas"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tr-en" className="text-xs">English (EN) *</Label>
                <Input
                  id="tr-en"
                  value={valueEn}
                  onChange={(e) => setValueEn(e.target.value)}
                  placeholder="Contoh: Class"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tr-pt" className="text-xs">Portugues (PT) *</Label>
                <Input
                  id="tr-pt"
                  value={valuePt}
                  onChange={(e) => setValuePt(e.target.value)}
                  placeholder="Contoh: Clase"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tr-tet" className="text-xs">Tetun (TET) *</Label>
                <Input
                  id="tr-tet"
                  value={valueTet}
                  onChange={(e) => setValueTet(e.target.value)}
                  placeholder="Contoh: Klase"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-lg border border-border/70 bg-muted/20 p-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tr-key" className="text-xs">
                  Key Kode <span className="font-normal text-muted-foreground">(Otomatis)</span>
                </Label>
                <Input
                  id="tr-key"
                  value={keyCode}
                  onChange={(e) => {
                    setKeyManuallyEdited(true);
                    setKeyCode(e.target.value);
                  }}
                  placeholder="Otomatis dari teks Indonesia"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tr-group" className="text-xs">Grup</Label>
                <Select
                  value={groupName}
                  onValueChange={(v) => {
                    const nextGrp = v as (typeof TRANSLATION_GROUPS)[number];
                    setGroupName(nextGrp);
                    if (!keyManuallyEdited && valueId.trim()) {
                      setKeyCode(slugifyTranslationKey(nextGrp, valueId));
                    }
                  }}
                >
                  <SelectTrigger id="tr-group" className="w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TRANSLATION_GROUPS.map((g) => (
                      <SelectItem key={g} value={g}>
                        {TRANSLATION_GROUP_LABEL[g]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Simpan Terjemahan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
