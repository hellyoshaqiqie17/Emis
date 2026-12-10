"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { saveAppIdentitySettingsAction } from "@/actions/cms";
import type { FoundationInfo } from "@/lib/site-data";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function CmsIdentityClient({
  foundation,
}: {
  foundation: FoundationInfo;
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();

  const [name, setName] = React.useState(foundation.name);
  const [shortName, setShortName] = React.useState(foundation.shortName);
  const [systemName, setSystemName] = React.useState(foundation.systemName);
  const [tagline, setTagline] = React.useState(foundation.tagline);
  const [heroTitle, setHeroTitle] = React.useState(foundation.heroTitle);
  const [heroSubtitle, setHeroSubtitle] = React.useState(foundation.heroSubtitle);
  const [versionTag, setVersionTag] = React.useState(foundation.versionTag);
  const [address, setAddress] = React.useState(foundation.address ?? "");
  const [phone, setPhone] = React.useState(foundation.phone ?? "");
  const [email, setEmail] = React.useState(foundation.email ?? "");
  const [chairmanName, setChairmanName] = React.useState(foundation.chairmanName ?? "");

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveAppIdentitySettingsAction({
        name,
        shortName,
        systemName,
        tagline,
        heroTitle,
        heroSubtitle,
        versionTag,
        address,
        phone,
        email,
        chairmanName,
      });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Konfigurasi Sistem & CMS"
        title="Identitas Aplikasi"
        description="Perbarui nama institusi, slogan, teks hero landing page, kontak sekretariat, serta nama Ketua Yayasan."
      />

      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle className="text-base">Identitas Yayasan &amp; Portal Publik</CardTitle>
          <CardDescription>
            Perubahan langsung memperbarui beranda publik, footer, dan halaman Hubungi Kami.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nama Lengkap Yayasan</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Nama Singkat / Merek Portal</Label>
                <Input value={shortName} onChange={(e) => setShortName(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Subnama Sistem</Label>
                <Input value={systemName} onChange={(e) => setSystemName(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Tag Tahun Ajaran / Label</Label>
                <Input value={versionTag} onChange={(e) => setVersionTag(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Judul Hero Halaman Utama</Label>
              <Input value={heroTitle} onChange={(e) => setHeroTitle(e.target.value)} required />
            </div>

            <div className="space-y-1.5">
              <Label>Subjudul Hero</Label>
              <Textarea rows={2} value={heroSubtitle} onChange={(e) => setHeroSubtitle(e.target.value)} />
            </div>

            <div className="space-y-1.5">
              <Label>Tagline Yayasan</Label>
              <Textarea rows={2} value={tagline} onChange={(e) => setTagline(e.target.value)} />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Ketua Yayasan</Label>
                <Input value={chairmanName} onChange={(e) => setChairmanName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Telepon / WhatsApp Resmi</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Email Sekretariat</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Alamat Yayasan</Label>
                <Input value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
            </div>

            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-4 w-4" />
              )}
              Simpan Identitas Aplikasi
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
