import { Mail, MapPin, Phone } from "lucide-react";
import { getCurrentUser } from "@/lib/session";
import { getFoundationInfo, getPublishedCmsLinks } from "@/lib/site-data";
import { PublicFooter, PublicHeader } from "@/components/public/public-chrome";
import { Badge } from "@/components/ui/badge";
import { homeForActor } from "@/lib/nav";

export const dynamic = "force-dynamic";

export default async function HubungiKamiPage() {
  const [user, f, cmsLinks] = await Promise.all([
    getCurrentUser(),
    getFoundationInfo(),
    getPublishedCmsLinks(),
  ]);
  const portalHref = user ? homeForActor(user) : "/login";

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader
        isLoggedIn={Boolean(user)}
        homeHref={portalHref}
        foundation={f}
      />
      <main className="mx-auto max-w-6xl border-x border-border/60 px-4 py-14 sm:px-8">
        <Badge variant="outline" className="font-mono text-[11px]">
          KONTAK SEKRETARIAT
        </Badge>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight">
          Hubungi {f.name}
        </h1>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-border/80 bg-card p-5 ag-card-shadow">
            <MapPin className="size-4 text-primary" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-semibold">Alamat Sekretariat</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {f.address ?? "Alamat belum dikonfigurasi"}
            </p>
          </div>
          <div className="rounded-xl border border-border/80 bg-card p-5 ag-card-shadow">
            <Phone className="size-4 text-primary" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-semibold">Telepon / WhatsApp</h2>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {f.phone ?? "Belum tersedia"}
            </p>
          </div>
          <div className="rounded-xl border border-border/80 bg-card p-5 ag-card-shadow">
            <Mail className="size-4 text-primary" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-semibold">Email Resmi</h2>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {f.email ?? "Belum tersedia"}
            </p>
          </div>
        </div>
      </main>
      <PublicFooter
        foundation={f}
        cmsLinks={cmsLinks}
        isLoggedIn={Boolean(user)}
        homeHref={portalHref}
      />
    </div>
  );
}
