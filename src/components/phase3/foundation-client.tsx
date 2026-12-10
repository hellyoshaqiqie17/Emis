"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Building2, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { updateFoundationAction } from "@/actions/erapor-master";
import type { Foundation, School } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function FoundationClient({
  foundation,
  schools,
}: {
  foundation: Foundation;
  schools: Pick<School, "id" | "name" | "level" | "npsn" | "openTime" | "closeTime">[];
}) {
  const router = useRouter();
  const [name, setName] = React.useState(foundation.name);
  const [shortName, setShortName] = React.useState(foundation.shortName ?? "Smart Cendekia");
  const [systemName, setSystemName] = React.useState(
    foundation.systemName ?? "Sistem Manajemen Sekolah",
  );
  const [chairmanName, setChairmanName] = React.useState(foundation.chairmanName ?? "");
  const [phone, setPhone] = React.useState(foundation.phone ?? "");
  const [email, setEmail] = React.useState(foundation.email ?? "");
  const [address, setAddress] = React.useState(foundation.address ?? "");
  const [tagline, setTagline] = React.useState(foundation.tagline ?? "");
  const [isPending, startTransition] = React.useTransition();

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateFoundationAction({
        id: foundation.id,
        name,
        shortName,
        systemName,
        chairmanName,
        phone,
        email,
        address,
        tagline,
      });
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
        eyebrow="Data Institusi"
        title="Manajemen Yayasan"
        description="Kelola profil induk yayasan, identitas portal publik, serta pantau unit pendidikan yang dinaungi."
        actions={
          <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 rounded-lg text-xs">
            <Link href="/master/sekolah">
              Kelola Unit Sekolah
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={onSave}
          className="space-y-4 rounded-xl border border-border/80 bg-card p-6 ag-card-shadow lg:col-span-7"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Nama Lengkap Yayasan</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Nama Singkat Brand</Label>
              <Input
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Subjudul Sistem</Label>
              <Input
                value={systemName}
                onChange={(e) => setSystemName(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Ketua Yayasan / Pimpinan</Label>
              <Input
                value={chairmanName}
                onChange={(e) => setChairmanName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Telepon / WhatsApp Resmi</Label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Email Sekretariat</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Alamat Kantor Yayasan</Label>
            <Textarea
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              rows={2}
              className="text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Slogan / Ringkasan Publik</Label>
            <Textarea
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              rows={2}
              className="text-xs"
            />
          </div>

          <div className="flex justify-end border-t border-border/70 pt-4">
            <Button type="submit" size="sm" disabled={isPending} className="h-9 gap-1.5 rounded-lg text-xs">
              {isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Save className="size-3.5" aria-hidden="true" />
              )}
              Simpan Profil Yayasan
            </Button>
          </div>
        </form>

        <div className="space-y-3 rounded-xl border border-border/80 bg-card p-6 ag-card-shadow lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-foreground">
              Unit Pendidikan Terdaftar
            </h2>
            <Badge
              variant="secondary"
              className="bg-[#E6F7F0] font-mono text-[10px] text-[#065F46] dark:bg-[#052E16] dark:text-[#34D399]"
            >
              {schools.length} Unit
            </Badge>
          </div>
          <div className="space-y-2.5">
            {schools.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-xl border border-border/70 bg-background/70 p-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-[#E6F7F0] text-[#065F46] dark:bg-[#052E16] dark:text-[#34D399]">
                    <Building2 className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <div className="font-semibold text-foreground">{s.name}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      NPSN: {s.npsn ?? "-"} | {s.openTime}-{s.closeTime}
                    </div>
                  </div>
                </div>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {s.level}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
