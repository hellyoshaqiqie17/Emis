"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { saveLetterFormatSettingsAction } from "@/actions/bk-eoffice";
import type { LetterFormatSetting, School } from "@/db/schema";
import { todayIsoDate } from "@/lib/phase1-constants";
import {
  formatLetterNumber,
  LETTER_HEADER_LAYOUTS,
  type LetterHeaderLayout,
  NUMBERING_TOKENS,
} from "@/lib/phase5-helpers";
import { BrandMark } from "@/components/brand-mark";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function EofficeFormatClient({
  schools,
  formatSettings,
}: {
  schools: School[];
  formatSettings: LetterFormatSetting[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [schoolId, setSchoolId] = React.useState(String(schools[0]?.id ?? ""));

  const getSetting = React.useCallback(
    (sid: number) => formatSettings.find((f) => f.schoolId === sid),
    [formatSettings],
  );

  const initial = getSetting(Number(schoolId));
  const [numberPattern, setNumberPattern] = React.useState(
    initial?.numberPattern ?? "{SEQ}/{CAT}/{UNIT}/{ROMAN_MONTH}/{YEAR}",
  );
  const [headerLayout, setHeaderLayout] = React.useState<LetterHeaderLayout>(
    (initial?.headerLayout as LetterHeaderLayout) ?? "LOGO_KIRI",
  );
  const [headerTitle, setHeaderTitle] = React.useState(
    initial?.headerTitle ?? schools[0]?.name ?? "YAYASAN PENDIDIKAN SMART CENDEKIA",
  );
  const [headerSubtitle, setHeaderSubtitle] = React.useState(
    initial?.headerSubtitle ?? schools[0]?.address ?? "Jakarta Selatan",
  );
  const [footerNote, setFooterNote] = React.useState(
    initial?.footerNote ?? "Dokumen resmi dicetak melalui Sistem Tata Usaha Smart Cendekia.",
  );

  const selectedSchool = schools.find((s) => s.id === Number(schoolId));

  const onSchoolChange = (val: string) => {
    setSchoolId(val);
    const sid = Number(val);
    const next = getSetting(sid);
    const sch = schools.find((s) => s.id === sid);
    setNumberPattern(next?.numberPattern ?? "{SEQ}/{CAT}/{UNIT}/{ROMAN_MONTH}/{YEAR}");
    setHeaderLayout((next?.headerLayout as LetterHeaderLayout) ?? "LOGO_KIRI");
    setHeaderTitle(next?.headerTitle ?? sch?.name ?? "YAYASAN PENDIDIKAN SMART CENDEKIA");
    setHeaderSubtitle(next?.headerSubtitle ?? sch?.address ?? "");
    setFooterNote(
      next?.footerNote ?? "Dokumen resmi dicetak melalui Sistem Tata Usaha Smart Cendekia.",
    );
  };

  const appendToken = (tok: string) => {
    setNumberPattern((prev) => (prev ? `${prev}/${tok}` : tok));
  };

  const sampleNo = formatLetterNumber(numberPattern, {
    seq: 12,
    catCode: "UND",
    unitCode: selectedSchool?.level ?? "SMA",
    dateIso: todayIsoDate(),
  });

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveLetterFormatSettingsAction({
        schoolId: Number(schoolId),
        numberPattern,
        headerLayout,
        headerTitle,
        headerSubtitle,
        footerNote,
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
        eyebrow="E-Office & Persuratan"
        title="Desain Kop Surat"
        description="Konfigurasi pola penomoran surat otomatis serta pilih satu dari empat tata letak kop resmi unit sekolah."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pengaturan Format Unit</CardTitle>
            <CardDescription>
              Klik token penyusun nomor untuk merangkai format kode surat keluar.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSave} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Unit Sekolah</Label>
                <Select value={schoolId} onValueChange={onSchoolChange}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {schools.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Pola Penomoran Otomatis</Label>
                <Input
                  value={numberPattern}
                  onChange={(e) => setNumberPattern(e.target.value)}
                  className="font-mono text-xs"
                  required
                />
                <div className="flex flex-wrap gap-1.5">
                  {NUMBERING_TOKENS.map((item) => (
                    <Button
                      key={item.token}
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-7 px-2 text-[11px]"
                      onClick={() => appendToken(item.token)}
                    >
                      + {item.label}
                    </Button>
                  ))}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-[11px]"
                    onClick={() => setNumberPattern("{SEQ}/{CAT}/{UNIT}/{ROMAN_MONTH}/{YEAR}")}
                  >
                    Reset Default
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Contoh nomor terbit:{" "}
                  <span className="font-mono font-semibold text-foreground">{sampleNo}</span>
                </p>
              </div>

              <div className="space-y-2">
                <Label>Preset Tata Letak Kop Surat</Label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {LETTER_HEADER_LAYOUTS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => setHeaderLayout(preset.value)}
                      className={`rounded-lg border p-3 text-left transition ${
                        headerLayout === preset.value
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-border hover:bg-muted/50"
                      }`}
                    >
                      <div className="text-xs font-semibold">{preset.label}</div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {preset.description}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Judul Utama Kop</Label>
                <Input
                  value={headerTitle}
                  onChange={(e) => setHeaderTitle(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label>Subjudul / Alamat Kop</Label>
                <Input
                  value={headerSubtitle}
                  onChange={(e) => setHeaderSubtitle(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Catatan Kaki (Footer)</Label>
                <Input
                  value={footerNote}
                  onChange={(e) => setFooterNote(e.target.value)}
                />
              </div>

              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-4 w-4" />
                )}
                Simpan Pengaturan Kop
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pratinjau Kop Surat Resmi</CardTitle>
            <CardDescription>Tampilan langsung dokumen hasil cetak pada ukuran A4/F4.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-xl border border-border bg-white p-6 text-slate-900 shadow-sm space-y-5">
              {headerLayout === "TENGAH_ATAS" ? (
                <div className="flex flex-col items-center border-b-2 border-slate-900 pb-4 text-center">
                  <BrandMark compact href="/e-office/settings/format" />
                  <div className="mt-2 text-base font-bold uppercase tracking-wide">
                    {headerTitle}
                  </div>
                  <div className="text-xs text-slate-600">{headerSubtitle}</div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-4">
                  {(headerLayout === "LOGO_KIRI" || headerLayout === "KIRI_KANAN") && (
                    <div className="shrink-0">
                      <BrandMark compact href="/e-office/settings/format" />
                    </div>
                  )}
                  <div className="flex-1 text-center">
                    <div className="text-sm font-bold uppercase tracking-wide">
                      {headerTitle}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600">{headerSubtitle}</div>
                  </div>
                  {(headerLayout === "LOGO_KANAN" || headerLayout === "KIRI_KANAN") && (
                    <div className="shrink-0">
                      <BrandMark compact href="/e-office/settings/format" />
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2 text-xs text-slate-700">
                <p>Nomor: {sampleNo}</p>
                <p>Hal: Surat Pemberitahuan Resmi</p>
                <div className="h-20 rounded border border-dashed border-slate-300 bg-slate-50/70 p-3 text-slate-400">
                  Isi naskah surat dari Templat Dokumen akan tampil di area ini.
                </div>
              </div>

              <div className="border-t border-slate-200 pt-2 text-[11px] text-slate-500">
                {footerNote}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
