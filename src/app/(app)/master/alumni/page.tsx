import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { AlumniClient, type AlumniRow } from "@/components/phase1/alumni-client";

export const dynamic = "force-dynamic";

export default async function MasterAlumniPage() {
  const user = await requirePageAccess("/master/alumni");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, rows] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db
          .select()
          .from(schema.alumni)
          .where(eq(schema.alumni.schoolId, schoolId))
          .orderBy(asc(schema.alumni.id))
      : global
        ? db.select().from(schema.alumni).orderBy(asc(schema.alumni.id))
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const items: AlumniRow[] = rows.map((r) => ({
    ...r,
    schoolName: schoolMap.get(r.schoolId) ?? "—",
  }));

  return <AlumniClient items={items} schools={schools} />;
}
