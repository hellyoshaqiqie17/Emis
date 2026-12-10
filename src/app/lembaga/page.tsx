import { asc } from "drizzle-orm";
import { Award, Building2, Clock, MapPin, Users } from "lucide-react";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/lib/session";
import {
  getFoundationInfo,
  getPublishedCmsLinks,
  getPublishedPrograms,
  getPublishedTeams,
} from "@/lib/site-data";
import { PublicFooter, PublicHeader } from "@/components/public/public-chrome";
import { Badge } from "@/components/ui/badge";
import { homeForActor } from "@/lib/nav";

export const dynamic = "force-dynamic";

export default async function LembagaPublicPage() {
  const [user, foundation, cmsLinks, schools, programs, teams] = await Promise.all([
    getCurrentUser(),
    getFoundationInfo(),
    getPublishedCmsLinks(),
    db.select().from(schema.schools).orderBy(asc(schema.schools.id)),
    getPublishedPrograms(),
    getPublishedTeams(),
  ]);

  const portalHref = user ? homeForActor(user) : "/login";

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader
        isLoggedIn={Boolean(user)}
        homeHref={portalHref}
        foundation={foundation}
      />
      <main className="mx-auto max-w-6xl border-x border-border/60 px-4 py-14 sm:px-8">
        <div className="max-w-2xl space-y-2">
          <Badge variant="outline" className="font-mono text-[11px]">
            DIREKTORI LEMBAGA
          </Badge>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            Unit Pendidikan di Bawah Naungan Yayasan
          </h1>
          <p className="text-sm text-muted-foreground">
            Daftar jenjang sekolah formal dan non-formal yang terhubung secara
            terpusat di dalam sistem {foundation.shortName}.
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {schools.map((s) => (
            <div
              key={s.id}
              className="rounded-xl border border-border/80 bg-card p-6 ag-card-shadow"
            >
              <div className="flex items-center justify-between">
                <Badge variant="secondary" className="font-mono text-xs">
                  {s.level}
                </Badge>
                <span className="font-mono text-xs text-muted-foreground">
                  NPSN {s.npsn ?? "—"}
                </span>
              </div>
              <h2 className="mt-3 flex items-center gap-2 font-display text-lg font-semibold">
                <Building2 className="size-4 text-primary" aria-hidden="true" />
                {s.name}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {s.address ?? "Alamat belum dikonfigurasi."}
              </p>
              <div className="mt-4 space-y-1.5 border-t border-border/60 pt-3 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <Clock className="size-3.5 text-primary" aria-hidden="true" />
                  <span>
                    Jam Operasional:{" "}
                    <strong className="font-mono text-foreground">
                      {s.openTime} – {s.closeTime}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="size-3.5 text-primary" aria-hidden="true" />
                  <span>
                    Zonasi:{" "}
                    {s.latitude != null && s.longitude != null
                      ? `${s.latitude.toFixed(4)}, ${s.longitude.toFixed(4)}`
                      : "Belum diatur"}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {programs.length > 0 && (
          <section className="mt-14 border-t border-border/70 pt-10">
            <div className="max-w-2xl space-y-1.5">
              <Badge variant="outline" className="font-mono text-[11px]">
                PROGRAM UNGGULAN
              </Badge>
              <h2 className="font-display text-2xl font-semibold tracking-tight">
                Program Akademik &amp; Pembinaan Karakter
              </h2>
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {programs.map((prog) => (
                <div
                  key={prog.id}
                  className="rounded-xl border border-border/80 bg-card p-5 ag-card-shadow"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-primary">
                      <Award className="size-3.5" aria-hidden="true" />
                      {prog.category}
                    </span>
                    {prog.highlightMetric && (
                      <Badge variant="secondary" className="font-mono text-[10px]">
                        {prog.highlightMetric}
                      </Badge>
                    )}
                  </div>
                  <h3 className="mt-2.5 font-display text-base font-semibold">
                    {prog.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    {prog.description}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {teams.length > 0 && (
          <section className="mt-14 border-t border-border/70 pt-10">
            <div className="max-w-2xl space-y-1.5">
              <Badge variant="outline" className="font-mono text-[11px]">
                STRUKTUR ORGANISASI
              </Badge>
              <h2 className="font-display text-2xl font-semibold tracking-tight">
                Pimpinan Yayasan &amp; Kepala Unit Sekolah
              </h2>
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {teams.map((member) => (
                <div
                  key={member.id}
                  className="rounded-xl border border-border/80 bg-card p-5 ag-card-shadow"
                >
                  <div className="flex items-center gap-2 text-primary">
                    <Users className="size-4" aria-hidden="true" />
                    <span className="font-mono text-[10px] uppercase">
                      {member.division.replaceAll("_", " ")}
                    </span>
                  </div>
                  <h3 className="mt-2.5 font-display text-sm font-semibold text-foreground">
                    {member.fullName}
                  </h3>
                  <p className="text-xs font-medium text-primary">
                    {member.roleTitle}
                  </p>
                  {member.bio && (
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      {member.bio}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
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
