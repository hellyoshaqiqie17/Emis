"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageSquare, Send, Wifi } from "lucide-react";
import { toast } from "sonner";
import { sendWaBroadcastAction } from "@/actions/whatsapp";
import type { Classroom, School } from "@/db/schema";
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
import { Textarea } from "@/components/ui/textarea";

export function BroadcastClient({
  foundationName = "EduRoom",
  gatewayConnected,
  providerName,
  totalActiveStudents,
  totalClassrooms,
  schools,
  classrooms,
  previewSample,
  logs,
}: {
  foundationName?: string;
  gatewayConnected: boolean;
  providerName: string;
  totalActiveStudents: number;
  totalClassrooms: number;
  schools: Pick<School, "id" | "name">[];
  classrooms: Pick<Classroom, "id" | "name" | "schoolId">[];
  previewSample: {
    studentName: string;
    guardianName: string;
    arrearsLabel: string;
  };
  logs: Array<{
    id: number;
    recipientName: string;
    recipientPhone: string;
    targetAudience: string;
    status: string;
    timeLabel: string;
  }>;
}) {
  const router = useRouter();
  const [schoolId, setSchoolId] = React.useState(
    schools.length === 1 ? String(schools[0].id) : "ALL",
  );
  const [target, setTarget] = React.useState<
    "ALL_PARENTS" | "CLASSROOM" | "ARREARS_ONLY"
  >("ALL_PARENTS");
  const [classroomId, setClassroomId] = React.useState("ALL");
  const [message, setMessage] = React.useState(
    "Assalamu'alaikum {nama_wali}, kami informasikan tagihan sekolah ananda {nama_siswa} saat ini sebesar {tagihan}. Terima kasih.",
  );
  const [isPending, startTransition] = React.useTransition();

  const unitClasses =
    schoolId === "ALL"
      ? classrooms
      : classrooms.filter((c) => String(c.schoolId) === schoolId);

  const insertTag = (tag: string) => {
    setMessage((prev) => `${prev}${prev.endsWith(" ") ? "" : " "}${tag}`);
  };

  const previewText = message
    .replaceAll("{nama_siswa}", previewSample.studentName)
    .replaceAll("{nama_wali}", previewSample.guardianName)
    .replaceAll("{tagihan}", previewSample.arrearsLabel);

  const onSend = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await sendWaBroadcastAction({
        schoolId,
        target,
        classroomId,
        message,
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
        eyebrow="E-OFFICE & PERSURATAN · COMMAND CENTER"
        title="Siaran Komunikasi (WA Broadcast)"
        description="Pusat pengiriman pengumuman massal & pengingat tagihan SPP ke wali murid secara tersegmen."
        actions={
          <Badge
            variant={gatewayConnected ? "default" : "destructive"}
            className="gap-1.5 font-mono text-[11px]"
          >
            <Wifi className="size-3.5" aria-hidden="true" />
            {gatewayConnected
              ? `Gateway Connected (${providerName})`
              : "Gateway Terputus"}
          </Badge>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="gap-1 py-4 ag-card-shadow">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Kontak Siswa Aktif
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 font-mono text-xl font-semibold">
            {totalActiveStudents} Orang
          </CardContent>
        </Card>
        <Card className="gap-1 py-4 ag-card-shadow">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Rombel / Kelas
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 font-mono text-xl font-semibold">
            {totalClassrooms} Kelas
          </CardContent>
        </Card>
        <Card className="gap-1 py-4 ag-card-shadow">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Sistem Anti-Banned
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400">
            Auto-Delay Aktif (2s/pesan)
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="gap-4 py-5 ag-card-shadow lg:col-span-7">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="font-display text-base">Composer Pesan</CardTitle>
            <CardDescription className="text-xs">
              Pilih audiens target dan gunakan placeholder dinamis.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5">
            <form onSubmit={onSend} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {schools.length > 1 && (
                  <div className="space-y-1.5">
                    <Label htmlFor="bc-sch" className="text-xs">Unit Lembaga</Label>
                    <Select value={schoolId} onValueChange={(v) => { setSchoolId(v); setClassroomId("ALL"); }}>
                      <SelectTrigger id="bc-sch"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">Semua Lembaga</SelectItem>
                        {schools.map((s) => (
                          <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="bc-tgt" className="text-xs">Target Penerima *</Label>
                  <Select value={target} onValueChange={(v) => setTarget(v as typeof target)}>
                    <SelectTrigger id="bc-tgt"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL_PARENTS">Semua Wali Murid</SelectItem>
                      <SelectItem value="CLASSROOM">Pilih Kelas Tertentu...</SelectItem>
                      <SelectItem value="ARREARS_ONLY">Hanya Penunggak SPP</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {target === "CLASSROOM" && (
                <div className="space-y-1.5">
                  <Label htmlFor="bc-cls" className="text-xs">Pilih Kelas Target</Label>
                  <Select value={classroomId} onValueChange={setClassroomId}>
                    <SelectTrigger id="bc-cls"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">-- Semua Kelas --</SelectItem>
                      {unitClasses.map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="bc-msg" className="text-xs">Teks Pengumuman *</Label>
                  <div className="flex flex-wrap gap-1">
                    {["{nama_siswa}", "{nama_wali}", "{tagihan}"].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => insertTag(tag)}
                        className="rounded border border-border/80 bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] hover:border-primary/40 hover:text-primary"
                      >
                        +{tag}
                      </button>
                    ))}
                  </div>
                </div>
                <Textarea
                  id="bc-msg"
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="min-h-[120px]"
                />
                <div className="text-right font-mono text-[10px] text-muted-foreground">
                  {message.length} Karakter
                </div>
              </div>

              <Button type="submit" disabled={isPending} className="gap-1.5">
                {isPending ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="size-3.5" aria-hidden="true" />
                )}
                Mulai Broadcast
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Live WhatsApp Bubble Preview */}
        <Card className="gap-3 py-5 ag-card-shadow lg:col-span-5">
          <CardHeader className="px-5 pb-0">
            <CardTitle className="flex items-center gap-2 font-display text-sm font-semibold">
              <MessageSquare className="size-4 text-emerald-500" aria-hidden="true" />
              Preview WhatsApp Real-time
            </CardTitle>
            <CardDescription className="text-xs">
              {foundationName} · Akun Bisnis Resmi
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5">
            <div className="rounded-xl border border-border/80 bg-muted/40 p-4">
              <div className="ml-auto max-w-[90%] rounded-2xl rounded-tr-xs border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs leading-relaxed text-foreground">
                <p className="whitespace-pre-wrap">{previewText}</p>
                <div className="mt-1.5 text-right font-mono text-[10px] text-muted-foreground">
                  Hari ini · Terkirim ✓✓
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Dispatch Logs */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card ag-card-shadow">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="text-xs">Penerima</TableHead>
              <TableHead className="text-xs">Nomor WA</TableHead>
              <TableHead className="text-xs">Target</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-right text-xs">Waktu</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="text-xs font-medium">{l.recipientName}</TableCell>
                <TableCell className="font-mono text-xs">{l.recipientPhone}</TableCell>
                <TableCell className="font-mono text-[11px] text-muted-foreground">
                  {l.targetAudience}
                </TableCell>
                <TableCell>
                  <Badge variant={l.status === "SENT" ? "default" : "destructive"} className="text-[10px]">
                    {l.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right font-mono text-[11px] text-muted-foreground">
                  {l.timeLabel}
                </TableCell>
              </TableRow>
            ))}
            {logs.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                  Belum ada riwayat pengiriman broadcast.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
