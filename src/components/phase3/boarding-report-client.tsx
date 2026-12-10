"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { saveBoardingReportSettingsAction } from "@/actions/erapor-master";
import type { BoardingReportSetting, School } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function BoardingReportClient({
  schools,
  settings,
  defaultFoundationName,
}: {
  schools: Pick<School, "id" | "name" | "level" | "address">[];
  settings: BoardingReportSetting[];
  defaultFoundationName: string;
}) {
  const router = useRouter();
  const [schoolId, setSchoolId] = React.useState(schools[0] ? String(schools[0].id) : "");

  const currentSchool = schools.find((s) => String(s.id) === schoolId);
  const currentSetting = React.useMemo(
    () => settings.find((s) => String(s.schoolId) === schoolId) ?? null,
    [settings, schoolId],
  );

  const [foundationTitle, setFoundationTitle] = React.useState(defaultFoundationName);
  const [madrasahName, setMadrasahName] = React.useState("");
  const [nsm, setNsm] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [contact, setContact] = React.useState("");
  const [headmasterName, setHeadmasterName] = React.useState("");
  const [headmasterNip, setHeadmasterNip] = React.useState("");
  const [arabicTitle, setArabicTitle] = React.useState("كشف الدرجات");
  const [labelNumber, setLabelNumber] = React.useState("الرقم");
  const [labelWord, setLabelWord] = React.useState("اللفظ");
  const [labelTotal, setLabelTotal] = React.useState("الجملة");
  const [labelAverage, setLabelAverage] = React.useState("المتوسط");
  const [isPending, startTransition] = React.useTransition();

  React.useEffect(() => {
    setFoundationTitle(currentSetting?.foundationTitle ?? defaultFoundationName);
    setMadrasahName(
      currentSetting?.madrasahName ?? `Madrasah Diniyah ${currentSchool?.name ?? ""}`,
    );
    setNsm(currentSetting?.nsm ?? "");
    setAddress(currentSetting?.address ?? currentSchool?.address ?? "");
    setContact(currentSetting?.contact ?? "");
    setHeadmasterName(currentSetting?.headmasterName ?? "");
    setHeadmasterNip(currentSetting?.headmasterNip ?? "");
    setArabicTitle(currentSetting?.arabicTitle ?? "كشف الدرجات");
    setLabelNumber(currentSetting?.labelNumber ?? "الرقم");
    setLabelWord(currentSetting?.labelWord ?? "اللفظ");
    setLabelTotal(currentSetting?.labelTotal ?? "الجملة");
    setLabelAverage(currentSetting?.labelAverage ?? "المتوسط");
  }, [currentSetting, currentSchool, defaultFoundationName, schoolId]);

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveBoardingReportSettingsAction({
        schoolId: Number(schoolId),
        foundationTitle,
        madrasahName,
        nsm,
        address,
        contact,
        headmasterName,
        headmasterNip,
        arabicTitle,
        labelNumber,
        labelWord,
        labelTotal,
        labelAverage,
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
        eyebrow="Konfigurasi Sistem"
        title="Pengaturan Cetak Rapor Diniyah"
        description="Sesuaikan identitas KOP Madrasah Pesantren dan istilah bahasa Arab pada format cetak rapor Diniyah."
      />

      <div className="flex flex-wrap gap-2">
        {schools.map((s) => (
          <Button
            key={s.id}
            type="button"
            variant={String(s.id) === schoolId ? "default" : "outline"}
            size="sm"
            onClick={() => setSchoolId(String(s.id))}
            className="h-9 rounded-lg text-xs"
          >
            {s.name}
          </Button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={onSave}
          className="space-y-4 rounded-xl border border-border/80 bg-card p-6 ag-card-shadow lg:col-span-7"
        >
          <h2 className="font-display text-sm font-semibold text-foreground">
            Identitas KOP &amp; Label Diniyah
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Nama Yayasan</Label>
              <Input
                value={foundationTitle}
                onChange={(e) => setFoundationTitle(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Nama Pondok / Madrasah</Label>
              <Input
                value={madrasahName}
                onChange={(e) => setMadrasahName(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Nomor Statistik Madrasah (NSM)</Label>
              <Input
                value={nsm}
                onChange={(e) => setNsm(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Kontak Madrasah</Label>
              <Input
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Alamat Lengkap</Label>
            <Textarea
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              rows={2}
              className="text-xs"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Kepala Madrasah / Pengasuh</Label>
              <Input
                value={headmasterName}
                onChange={(e) => setHeadmasterName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">NIP Kepala Madrasah</Label>
              <Input
                value={headmasterNip}
                onChange={(e) => setHeadmasterNip(e.target.value)}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          <div className="border-t border-border/70 pt-3">
            <div className="mb-2 text-xs font-semibold text-foreground">
              Istilah Header &amp; Kolom Bahasa Arab
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-[11px]">Judul Rapor</Label>
                <Input
                  dir="rtl"
                  value={arabicTitle}
                  onChange={(e) => setArabicTitle(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Label Angka</Label>
                <Input
                  dir="rtl"
                  value={labelNumber}
                  onChange={(e) => setLabelNumber(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Label Huruf</Label>
                <Input
                  dir="rtl"
                  value={labelWord}
                  onChange={(e) => setLabelWord(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Label Jumlah</Label>
                <Input
                  dir="rtl"
                  value={labelTotal}
                  onChange={(e) => setLabelTotal(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Label Rata-rata</Label>
                <Input
                  dir="rtl"
                  value={labelAverage}
                  onChange={(e) => setLabelAverage(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" size="sm" disabled={isPending} className="h-9 gap-1.5 rounded-lg text-xs">
              {isPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Save className="size-3.5" aria-hidden="true" />
              )}
              Simpan Pengaturan
            </Button>
          </div>
        </form>

        {/* Live KOP Preview */}
        <div className="rounded-xl border border-border/80 bg-card p-6 ag-card-shadow lg:col-span-5">
          <div className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Pratinjau KOP &amp; Tabel Rapor
          </div>
          <div className="mt-4 rounded-xl border border-border bg-background/70 p-5 text-center">
            <div className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              {foundationTitle}
            </div>
            <div className="mt-0.5 font-display text-base font-bold text-foreground">
              {madrasahName}
            </div>
            {nsm && (
              <div className="font-mono text-[11px] text-muted-foreground">
                NSM: {nsm}
              </div>
            )}
            <div className="mt-1 text-[11px] text-muted-foreground">
              {address} {contact ? `(${contact})` : ""}
            </div>

            <div className="my-4 border-t-2 border-foreground/70" />

            <div dir="rtl" className="font-display text-lg font-bold text-foreground">
              {arabicTitle}
            </div>
            <div
              dir="rtl"
              className="mt-3 grid grid-cols-4 gap-1 rounded-lg border border-border bg-card p-2 text-xs font-semibold"
            >
              <span>{labelNumber}</span>
              <span>{labelWord}</span>
              <span>{labelTotal}</span>
              <span>{labelAverage}</span>
            </div>

            <div className="mt-6 text-right text-xs">
              <div className="text-muted-foreground">Kepala Madrasah</div>
              <div className="mt-6 font-semibold text-foreground">
                {headmasterName || "Nama Pimpinan"}
              </div>
              {headmasterNip && (
                <div className="font-mono text-[11px] text-muted-foreground">
                  NIP. {headmasterNip}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
