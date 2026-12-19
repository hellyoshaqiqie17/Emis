import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getLocaleFromCookie } from "@/lib/phase7-queries";
import { ROLE_LABEL } from "@/lib/roles";
import { sanitizeRelativeNextPath } from "@/lib/security";
import { getFoundationInfo } from "@/lib/site-data";
import { BrandMark } from "@/components/brand-mark";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { LoginForm, type DemoAccountOption } from "@/components/auth/login-form";

export const dynamic = "force-dynamic";

const SHOWCASE_ROLE_ORDER = [
  "SUPER_ADMIN",
  "ADMIN_YAYASAN",
  "KEPALA_SEKOLAH",
  "BENDAHARA_LEMBAGA",
  "ADMIN_LEMBAGA",
  "GURU",
  "SISWA",
  "ORANG_TUA",
] as const;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const showDemoAccounts =
    process.env.ENABLE_DEMO_LOGIN === "true" && process.env.NODE_ENV !== "production";

  const [{ next }, foundation, activeLocale] = await Promise.all([
    searchParams,
    getFoundationInfo(),
    getLocaleFromCookie(),
  ]);

  let demoAccounts: DemoAccountOption[] = [];
  if (showDemoAccounts) {
    const activeUsers = await db
      .select({
        username: schema.users.username,
        role: schema.users.role,
        schoolName: schema.schools.name,
        nis: schema.studentProfiles.nis,
      })
      .from(schema.users)
      .leftJoin(schema.schools, eq(schema.users.schoolId, schema.schools.id))
      .leftJoin(
        schema.studentProfiles,
        eq(schema.studentProfiles.userId, schema.users.id),
      )
      .where(eq(schema.users.isActive, true))
      .orderBy(asc(schema.users.id));

    demoAccounts = SHOWCASE_ROLE_ORDER.map((r): DemoAccountOption | null => {
      const match = activeUsers.find((u) => u.role === r);
      if (!match) return null;
      return {
        username: match.username,
        label: ROLE_LABEL[match.role],
        unitTag: match.schoolName ?? "Yayasan",
        role: match.role,
        nis: match.nis ?? null,
      };
    }).filter((x): x is DemoAccountOption => x !== null);
  }

  const safeNext = sanitizeRelativeNextPath(next) ?? undefined;

  return (
    <div className="relative flex min-h-screen flex-col justify-between bg-background">
      <header className="flex items-center justify-between px-4 py-4 sm:px-8">
        <Link
          href="/"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border/80 bg-card px-3.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Kembali ke Beranda
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher activeLocale={activeLocale} />
          <ThemeToggle className="size-10 rounded-xl bg-card" />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-col justify-center px-4 py-8">
        <div className="rounded-2xl border border-border/80 bg-card p-6 sm:p-8 ag-card-shadow">
          <BrandMark
            variant="emerald"
            href="/"
            title={foundation.shortName}
            subtitle={foundation.systemName}
          />

          <div className="mt-6 space-y-1">
            <h1 className="font-display text-xl font-semibold tracking-tight">
              Masuk {foundation.shortName}
            </h1>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Gunakan akun pimpinan yayasan, kepala sekolah, guru, siswa, atau
              orang tua yang terdaftar.
            </p>
          </div>

          <div className="ag-dashed-x my-5" />

          <LoginForm nextPath={safeNext} demoAccounts={demoAccounts} />
        </div>
      </main>

      <footer className="py-5 text-center text-xs text-muted-foreground">
        {foundation.name} · {foundation.systemName}
      </footer>
    </div>
  );
}
