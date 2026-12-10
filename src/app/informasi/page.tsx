import { Bell, BookOpenText, Calendar, Newspaper } from "lucide-react";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { formatShortDate } from "@/lib/format";
import { getCurrentUser } from "@/lib/session";
import {
  getApprovedMadingSubmissions,
  getFoundationInfo,
  getPublishedCmsLinks,
} from "@/lib/site-data";
import { PublicFooter, PublicHeader } from "@/components/public/public-chrome";
import { Badge } from "@/components/ui/badge";
import { homeForActor } from "@/lib/nav";

export const dynamic = "force-dynamic";

const CATEGORY_ICON: Record<string, typeof Bell> = {
  PENGUMUMAN: Bell,
  AGENDA: Calendar,
  BERITA: Newspaper,
};

export default async function InformasiPublicPage() {
  const [user, foundation, cmsLinks, posts, schools, madingItems] =
    await Promise.all([
      getCurrentUser(),
      getFoundationInfo(),
      getPublishedCmsLinks(),
      db
        .select()
        .from(schema.publicPosts)
        .where(eq(schema.publicPosts.isPublished, true))
        .orderBy(
          desc(schema.publicPosts.publishedDate),
          desc(schema.publicPosts.id),
        )
        .limit(60),
      db
        .select({ id: schema.schools.id, name: schema.schools.name })
        .from(schema.schools),
      getApprovedMadingSubmissions(),
    ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const portalHref = user ? homeForActor(user) : "/login";

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader
        isLoggedIn={Boolean(user)}
        homeHref={portalHref}
        foundation={foundation}
      />
      <main className="mx-auto max-w-6xl border-x border-border/60 px-4 py-14 sm:px-8">
        <Badge variant="outline" className="font-mono text-[11px]">
          PUSAT INFORMASI &amp; AGENDA
        </Badge>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight">
          Berita, Agenda &amp; Pengumuman {foundation.shortName}
        </h1>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {posts.map((post) => {
            const Icon = CATEGORY_ICON[post.category] ?? Newspaper;
            const unitLabel = post.schoolId ? schoolMap.get(post.schoolId) : null;
            return (
              <article
                key={post.id}
                className="flex flex-col justify-between rounded-xl border border-border/80 bg-card p-6 ag-card-shadow"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-primary">
                      <Icon className="size-3.5" aria-hidden="true" />
                      {post.category}
                    </span>
                    <span className="font-mono text-[11px]">
                      {formatShortDate(post.publishedDate)}
                    </span>
                  </div>
                  <h2 className="mt-3 font-display text-base font-semibold leading-snug">
                    {post.title}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {post.summary}
                  </p>
                </div>
                {unitLabel && (
                  <div className="mt-4 border-t border-border/60 pt-3 font-mono text-[10px] text-muted-foreground">
                    Unit: {unitLabel}
                  </div>
                )}
              </article>
            );
          })}
          {posts.length === 0 && (
            <div className="col-span-3 rounded-xl border border-dashed border-border p-10 text-center text-xs text-muted-foreground">
              Belum ada pengumuman atau berita yang dipublikasikan.
            </div>
          )}
        </div>

        {madingItems.length > 0 && (
          <section className="mt-14 border-t border-border/70 pt-10">
            <Badge variant="outline" className="font-mono text-[11px]">
              MADING KARYA SISWA
            </Badge>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight">
              Karya Literasi &amp; Prestasi Terkurasi
            </h2>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {madingItems.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col justify-between rounded-xl border border-border/80 bg-card p-5 ag-card-shadow"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-primary">
                        <BookOpenText className="size-3.5" aria-hidden="true" />
                        {item.category.replaceAll("_", " ")}
                      </span>
                      {item.classroomLabel && (
                        <span className="font-mono text-[10px]">
                          Kelas {item.classroomLabel}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2.5 font-display text-base font-semibold leading-snug">
                      {item.title}
                    </h3>
                    <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-muted-foreground">
                      {item.content}
                    </p>
                  </div>
                  <div className="mt-4 border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
                    Oleh <strong className="text-foreground">{item.authorName}</strong>
                    {item.schoolName ? ` · ${item.schoolName}` : ""}
                  </div>
                </article>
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
