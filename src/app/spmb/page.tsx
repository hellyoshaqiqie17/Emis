import Link from "next/link";
import { ArrowRight, CalendarCheck, CheckCircle2, FileText } from "lucide-react";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/lib/session";
import { getFoundationInfo, getPublishedCmsLinks } from "@/lib/site-data";
import { PublicFooter, PublicHeader } from "@/components/public/public-chrome";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { homeForActor } from "@/lib/nav";

export const dynamic = "force-dynamic";

export default async function SpmbPublicPage() {
  const [user, foundation, cmsLinks, schools, activeYears, classrooms] = await Promise.all([
    getCurrentUser(),
    getFoundationInfo(),
    getPublishedCmsLinks(),
    db.select().from(schema.schools).orderBy(asc(schema.schools.id)),
    db.select().from(schema.academicYears).where(eq(schema.academicYears.isActive, true)),
    db.select({ id: schema.classrooms.id, schoolId: schema.classrooms.schoolId }).from(schema.classrooms),
  ]);

  const yearBySchool = new Map(activeYears.map((y) => [y.schoolId, y.name]));
  const portalHref = user ? homeForActor(user) : "/login";

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader
        isLoggedIn={Boolean(user)}
        homeHref={portalHref}
        foundation={foundation}
      />
      <main className="mx-auto max-w-6xl border-x border-border/60 px-4 py-14 sm:px-8">
        <div className="flex flex-col justify-between gap-6 border-b border-border/70 pb-10 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-2.5">
            <Badge className="font-mono text-[11px]">SPMB / PPDB ONLINE</Badge>
            <h1 className="font-display text-3xl font-semibold tracking-tight">
              Sistem Penerimaan Murid Baru Terpadu
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Pendaftaran online lintas jenjang untuk {schools.length} unit pendidikan di bawah {foundation.name}.
            </p>
          </div>
          <Button asChild size="lg" className="gap-2 rounded-lg">
            <Link href={portalHref}>
              {user ? "Buka Portal Anda" : "Masuk Portal Calon Siswa"}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {schools.map((s) => {
            const unitRooms = classrooms.filter((c) => c.schoolId === s.id).length;
            const ayName = yearBySchool.get(s.id) ?? "Aktif";
            return (
              <div
                key={s.id}
                className="rounded-xl border border-border/80 bg-card p-6 ag-card-shadow"
              >
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="font-mono">
                    {s.level}
                  </Badge>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    TA {ayName}
                  </span>
                </div>
                <h2 className="mt-3 font-display text-lg font-semibold">{s.name}</h2>
                <ul className="mt-4 space-y-2 text-xs text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <CalendarCheck className="size-3.5 text-primary" aria-hidden="true" />
                    Jam Layanan: {s.openTime} – {s.closeTime} ({unitRooms} Rombel aktif)
                  </li>
                  <li className="flex items-center gap-2">
                    <FileText className="size-3.5 text-primary" aria-hidden="true" />
                    NPSN {s.npsn ?? "—"} · Verifikasi Berkas Digital
                  </li>
                </ul>
                <Button asChild variant="outline" size="sm" className="mt-5 w-full rounded-lg">
                  <Link href={portalHref}>
                    {user ? "Buka Portal" : "Login / Daftar via Portal"}
                  </Link>
                </Button>
              </div>
            );
          })}
        </div>
      </main>
      <PublicFooter
        foundation={foundation}
        cmsLinks={cmsLinks}
        isLoggedIn={Boolean(user)}
        homeHref={portalHref}
      />
    </div>
  );
}
