"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, Send, ShieldCheck, Wifi } from "lucide-react";
import { toast } from "sonner";
import { testWaPingAction, updateWaGatewayAction } from "@/actions/whatsapp";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";

export type WaProviderOption = { name: string; defaultUrl: string };

export type SafeWaGatewayConfig = {
  id: number;
  providerName: string;
  apiUrl: string;
  isConnected: boolean;
  hasToken: boolean;
  maskedToken: string;
};

export function WaGatewayClient({
  config,
  providers,
  foundationName = "EduRoom",
  defaultPhone = "",
}: {
  config: SafeWaGatewayConfig | null;
  providers: WaProviderOption[];
  foundationName?: string;
  defaultPhone?: string;
}) {
  const router = useRouter();
  const [providerName, setProviderName] = React.useState(
    config?.providerName ?? providers[0]?.name ?? "",
  );
  const [apiUrl, setApiUrl] = React.useState(
    config?.apiUrl ?? providers[0]?.defaultUrl ?? "",
  );
  const [apiToken, setApiToken] = React.useState("");
  const [isConnected, setIsConnected] = React.useState(
    config?.isConnected ?? false,
  );

  const [testPhone, setTestPhone] = React.useState(defaultPhone);
  const [testMsg, setTestMsg] = React.useState(
    `Assalamu'alaikum, ini adalah pesan uji coba dari sistem *${foundationName}*. Koneksi Gateway Berhasil!`,
  );
  const [isPending, startTransition] = React.useTransition();

  const onSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateWaGatewayAction({
        providerName,
        apiUrl,
        apiToken,
        isConnected,
      });
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  const onTestPing = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await testWaPingAction({ phone: testPhone, message: testMsg });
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
        eyebrow="OTORISASI AKSES · WHATSAPP API"
        title="Konfigurasi WhatsApp Gateway"
        description="Integrasi otomatis ke Kiosk Absensi, Tagihan SPP, PPDB Online, dan Buku Tamu Digital."
        actions={
          <Badge variant={isConnected ? "default" : "outline"} className="gap-1.5 font-mono text-[11px]">
            <Wifi className="size-3.5" aria-hidden="true" />
            {isConnected ? "AKTIF" : "NONAKTIF"}
          </Badge>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="gap-4 py-5 ag-card-shadow lg:col-span-6">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="font-display text-base">
              Konfigurasi Server API
            </CardTitle>
            <CardDescription className="text-xs">
              Pilih vendor gateway atau masukkan URL webhook self-hosted Anda.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5">
            <form onSubmit={onSave} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="wa-prov" className="text-xs">Vendor / Provider API *</Label>
                <Select
                  value={providerName}
                  onValueChange={(v) => {
                    setProviderName(v);
                    const match = providers.find((p) => p.name === v);
                    if (match?.defaultUrl && !config?.apiUrl) {
                      setApiUrl(match.defaultUrl);
                    }
                  }}
                >
                  <SelectTrigger id="wa-prov"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {providers.map((p) => (
                      <SelectItem key={p.name} value={p.name}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wa-url" className="text-xs">Endpoint URL *</Label>
                <Input id="wa-url" type="url" required value={apiUrl} onChange={(e) => setApiUrl(e.target.value)} className="font-mono text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wa-tok" className="text-xs">
                  API Token (Bearer) {config?.hasToken ? "(Kosongkan jika tidak diubah)" : "*"}
                </Label>
                <Input
                  id="wa-tok"
                  type="password"
                  required={!config?.hasToken}
                  placeholder={
                    config?.hasToken
                      ? `Tersimpan (${config.maskedToken})`
                      : "Masukkan Bearer token gateway"
                  }
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/30 px-3.5 py-2.5">
                <Label htmlFor="wa-conn" className="text-xs font-medium">
                  Aktifkan Pengiriman Otomatis
                </Label>
                <Switch
                  id="wa-conn"
                  checked={isConnected}
                  onCheckedChange={setIsConnected}
                />
              </div>
              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Save className="size-3.5" aria-hidden="true" />}
                Simpan Perubahan
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-6">
          <Card className="gap-4 py-5 ag-card-shadow">
            <CardHeader className="px-5 pb-0">
              <CardTitle className="font-display text-base">
                Test Kirim Pesan (Ping)
              </CardTitle>
              <CardDescription className="text-xs">
                Token <code className="font-mono">demo-sandbox-token</code>{" "}
                berjalan di mode simulasi lokal tanpa mengirim ke jaringan luar.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-5">
              <form onSubmit={onTestPing} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="tp-no" className="text-xs">Nomor HP Tujuan (08 / 62) *</Label>
                  <Input id="tp-no" required value={testPhone} onChange={(e) => setTestPhone(e.target.value)} className="font-mono text-xs" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tp-msg" className="text-xs">Isi Pesan Uji Coba *</Label>
                  <Textarea id="tp-msg" required value={testMsg} onChange={(e) => setTestMsg(e.target.value)} />
                </div>
                <Button type="submit" variant="outline" disabled={isPending} className="gap-1.5">
                  {isPending ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Send className="size-3.5" aria-hidden="true" />}
                  Kirim Pesan Sekarang
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="gap-2 py-4 ag-card-shadow">
            <CardHeader className="px-5 pb-0">
              <CardTitle className="flex items-center gap-2 text-xs font-semibold">
                <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
                Modul Terintegrasi
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 text-xs text-muted-foreground">
              <ul className="list-disc space-y-1 pl-4">
                <li>Kiosk Absensi Gerbang (Laporan Masuk &amp; Pulang Siswa)</li>
                <li>Broadcast Tagihan SPP &amp; Pengumuman Wali Murid</li>
                <li>Buku Tamu Digital (Notifikasi ke Pimpinan) &amp; PPDB Online</li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
