import { asc, eq, isNull, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { todayIsoDate } from "@/lib/phase1-constants";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { HolidaysClient } from "@/components/phase1/holidays-client";

export const dynamic = "force-dynamic";

export default async function HariLiburPage() {
  const user = await requirePageAccess("/harilibur");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, rows] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db
          .select()
          .from(schema.holidays)
          .where(
            or(
              isNull(schema.holidays.schoolId),
              eq(schema.holidays.schoolId, schoolId),
            ),
          )
          .orderBy(asc(schema.holidays.startDate))
      : global
        ? db.select().from(schema.holidays).orderBy(asc(schema.holidays.startDate))
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const items = rows.map((r) => ({
    ...r,
    schoolName: r.schoolId ? (schoolMap.get(r.schoolId) ?? "Unit") : "Semua Unit",
  }));

  return (
    <HolidaysClient
      items={items}
      schools={schools}
      todayIso={todayIsoDate()}
    />
  );
}
