import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/lib/session";
import { getFoundationInfo, getPublishedCmsLinks } from "@/lib/site-data";
import { PublicFooter, PublicHeader } from "@/components/public/public-chrome";
import { Badge } from "@/components/ui/badge";
import { homeForActor } from "@/lib/nav";

export const dynamic = "force-dynamic";

export default async function ProfilSubPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const [user, foundation, cmsLinks, pageRows] = await Promise.all([
    getCurrentUser(),
    getFoundationInfo(),
    getPublishedCmsLinks(),
    db
      .select()
      .from(schema.cmsPages)
      .where(
        and(eq(schema.cmsPages.slug, slug), eq(schema.cmsPages.isPublished, true)),
      )
      .limit(1),
  ]);

  const page = pageRows[0];
  if (!page) notFound();
  const portalHref = user ? homeForActor(user) : "/login";

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader
        isLoggedIn={Boolean(user)}
        homeHref={portalHref}
        foundation={foundation}
      />
      <main className="mx-auto max-w-4xl border-x border-border/60 px-4 py-14 sm:px-8">
        <Badge variant="outline" className="font-mono text-[11px] uppercase">
          {page.eyebrow}
        </Badge>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight">
          {page.title}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{page.subtitle}</p>
        <div className="mt-8 rounded-2xl border border-border/80 bg-card p-6 text-sm leading-relaxed text-foreground ag-card-shadow">
          <p className="whitespace-pre-line">{page.body}</p>
          {slug === "sambutan-ketua" && foundation.chairmanName && (
            <p className="mt-6 border-t border-border/60 pt-4 font-semibold">
              {foundation.chairmanName}
            </p>
          )}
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
