"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { deleteMadingAction, moderateMadingAction } from "@/actions/cms";
import type { MadingSubmission, School } from "@/db/schema";
import { MADING_STATUSES, type MadingStatus } from "@/lib/phase6-helpers";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

export function CmsMadingClient({
  schools,
  submissions,
}: {
  schools: School[];
  submissions: MadingSubmission[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [statusTab, setStatusTab] = React.useState<"ALL" | MadingStatus>("ALL");

  const [reviewing, setReviewing] = React.useState<MadingSubmission | null>(null);
  const [note, setNote] = React.useState("");

  const schoolMap = React.useMemo(() => new Map(schools.map((s) => [s.id, s.name])), [schools]);

  const filtered = React.useMemo(
    () =>
      submissions.filter((m) => statusTab === "ALL" || m.status === statusTab),
    [submissions, statusTab],
  );

  const decide = (id: number, status: MadingStatus, moderatorNote?: string) => {
    startTransition(async () => {
      const res = await moderateMadingAction({ id, status, moderatorNote });
      if (!res.ok) toast.error(res.message);
      else {
        toast.success(res.message);
        setReviewing(null);
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Portal Website (CMS)"
        title="Moderasi Mading Siswa"
        description="Tinjau, setujui, atau beri catatan perbaikan pada tulisan opini, puisi, dan dokumentasi prestasi karya siswa."
      />

      <Tabs
        value={statusTab}
        onValueChange={(v) => setStatusTab(v as "ALL" | MadingStatus)}
      >
        <TabsList>
          <TabsTrigger value="ALL">Semua ({submissions.length})</TabsTrigger>
          {MADING_STATUSES.map((st) => (
            <TabsTrigger key={st} value={st}>
              {st} ({submissions.filter((m) => m.status === st).length})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filtered.length === 0 ? (
          <Card className="col-span-full">
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Tidak ada karya mading pada status ini.
            </CardContent>
          </Card>
        ) : (
          filtered.map((m) => (
            <Card key={m.id} className="flex flex-col justify-between">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline">{m.category}</Badge>
                  <Badge
                    variant={
                      m.status === "APPROVED"
                        ? "default"
                        : m.status === "REJECTED"
                          ? "destructive"
                          : "secondary"
                    }
                  >
                    {m.status}
                  </Badge>
                </div>
                <CardTitle className="pt-1 text-base leading-snug">{m.title}</CardTitle>
                <CardDescription className="text-xs">
                  {m.authorName} {m.classroomLabel ? `(${m.classroomLabel})` : ""} -{" "}
                  {schoolMap.get(m.schoolId) ?? "-"}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                  {m.content}
                </p>
                {m.moderatorNote && (
                  <div className="rounded bg-muted/50 px-2.5 py-1.5 text-[11px] text-muted-foreground">
                    Catatan moderator: {m.moderatorNote}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setReviewing(m);
                      setNote(m.moderatorNote ?? "");
                    }}
                  >
                    Tinjau &amp; Putuskan
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-destructive"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        const r = await deleteMadingAction(m.id);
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
          ))
        )}
      </div>

      <Dialog open={Boolean(reviewing)} onOpenChange={(o) => !o && setReviewing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{reviewing?.title}</DialogTitle>
            <DialogDescription>
              Oleh {reviewing?.authorName} ({reviewing?.classroomLabel ?? "Siswa"})
            </DialogDescription>
          </DialogHeader>
          {reviewing && (
            <div className="space-y-4">
              <p className="max-h-56 overflow-y-auto whitespace-pre-line rounded-lg border border-border bg-muted/30 p-3 text-sm leading-relaxed">
                {reviewing.content}
              </p>
              <div className="space-y-1.5">
                <Label>Catatan Moderator (Opsional)</Label>
                <Textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Masukan atau alasan penolakan / apresiasi..."
                />
              </div>
              <DialogFooter className="gap-2 sm:justify-between">
                <Button
                  variant="destructive"
                  disabled={isPending}
                  onClick={() => decide(reviewing.id, "REJECTED", note)}
                >
                  <XCircle className="mr-1.5 h-4 w-4" />
                  Tolak / Revisi
                </Button>
                <Button
                  disabled={isPending}
                  onClick={() => decide(reviewing.id, "APPROVED", note)}
                >
                  {isPending ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="mr-1.5 h-4 w-4" />
                  )}
                  Setujui &amp; Terbitkan
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
