import { asc, count, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { isGlobalRole, SCHOOL_MANAGERS } from "@/lib/roles";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { getMasterOptions } from "@/lib/site-data";
import {
  SchoolsClient,
  type SchoolRow,
} from "@/components/schools/schools-client";

export const dynamic = "force-dynamic";

export default async function MasterSekolahPage() {
  const user = await requirePageAccess("/master/sekolah");
  const scopeSchoolId = await getActiveSchoolScope(user);
  const global = isGlobalRole(user.role);

  const [schoolList, userCounts, levelOpts] = await Promise.all([
    global
      ? db.select().from(schema.schools).orderBy(asc(schema.schools.id))
      : scopeSchoolId
        ? db
            .select()
            .from(schema.schools)
            .where(eq(schema.schools.id, scopeSchoolId))
            .orderBy(asc(schema.schools.id))
        : Promise.resolve([]),
    db
      .select({ schoolId: schema.users.schoolId, total: count() })
      .from(schema.users)
      .groupBy(schema.users.schoolId),
    getMasterOptions("SCHOOL_LEVEL"),
  ]);

  const countMap = new Map(
    userCounts.map((c) => [c.schoolId, Number(c.total)]),
  );

  const rows: SchoolRow[] = schoolList.map((s) => ({
    ...s,
    userCount: countMap.get(s.id) ?? 0,
  }));

  const isGlobalManager = (SCHOOL_MANAGERS as readonly string[]).includes(
    user.role,
  );

  return (
    <SchoolsClient
      schools={rows}
      levelOptions={levelOpts
        .map((l) => l.code as SchoolRow["level"])
        .filter((lvl) => lvl !== "PESANTREN")}
      canCreateDelete={isGlobalManager}
      canEditAny={isGlobalManager}
      userSchoolId={user.schoolId}
    />
  );
}
