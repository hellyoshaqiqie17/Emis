import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  AcademicYearsClient,
  type AcademicYearRow,
} from "@/components/phase1/academic-years-client";

export const dynamic = "force-dynamic";

export default async function TahunAjaranPage() {
  const user = await requirePageAccess("/master/tahun-ajaran");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, rows] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db
          .select()
          .from(schema.academicYears)
          .where(eq(schema.academicYears.schoolId, schoolId))
          .orderBy(asc(schema.academicYears.id))
      : global
        ? db
            .select()
            .from(schema.academicYears)
            .orderBy(asc(schema.academicYears.id))
        : Promise.resolve([]),
  ]);

  const schoolNameMap = new Map(schools.map((s) => [s.id, s.name]));
  const items: AcademicYearRow[] = rows.map((r) => ({
    ...r,
    schoolName: schoolNameMap.get(r.schoolId) ?? "—",
  }));

  return <AcademicYearsClient items={items} schools={schools} />;
}
