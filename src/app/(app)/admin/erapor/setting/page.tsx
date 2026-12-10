import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { canAccess, homeForActor } from "@/lib/nav";
import { getScopedSchools } from "@/lib/phase1-queries";
import { getScopedSchoolRows } from "@/lib/phase3-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { EraporSettingsClient } from "@/components/phase3/erapor-settings-client";

export const dynamic = "force-dynamic";

export default async function EraporSettingPage() {
  const user = await requireUser();
  if (!canAccess(user, "/admin/erapor/setting")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);

  const [schools, academicYears, settings] = await Promise.all([
    getScopedSchools(user, activeScope),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) => db.select().from(schema.academicYears).where(eq(schema.academicYears.schoolId, sid)).orderBy(asc(schema.academicYears.name)),
      () => db.select().from(schema.academicYears).orderBy(asc(schema.academicYears.name)),
    ),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) => db.select().from(schema.eraporSettings).where(eq(schema.eraporSettings.schoolId, sid)),
      () => db.select().from(schema.eraporSettings),
    ),
  ]);

  return (
    <EraporSettingsClient
      schools={schools}
      academicYears={academicYears}
      settings={settings}
    />
  );
}
