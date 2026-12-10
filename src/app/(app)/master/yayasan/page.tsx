import { asc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { canAccess, homeForActor } from "@/lib/nav";
import { isGlobalRole } from "@/lib/roles";
import { requireUser } from "@/lib/session";
import { FoundationClient } from "@/components/phase3/foundation-client";

export const dynamic = "force-dynamic";

export default async function ManajemenYayasanPage() {
  const user = await requireUser();
  if (!canAccess(user, "/master/yayasan") || !isGlobalRole(user.role)) {
    redirect(homeForActor(user) + "?denied=1");
  }

  const [[foundation], schools] = await Promise.all([
    db.select().from(schema.foundations).limit(1),
    db
      .select({
        id: schema.schools.id,
        name: schema.schools.name,
        level: schema.schools.level,
        npsn: schema.schools.npsn,
        openTime: schema.schools.openTime,
        closeTime: schema.schools.closeTime,
      })
      .from(schema.schools)
      .orderBy(asc(schema.schools.id)),
  ]);

  if (!foundation) {
    redirect("/dashboard");
  }

  return <FoundationClient foundation={foundation} schools={schools} />;
}
