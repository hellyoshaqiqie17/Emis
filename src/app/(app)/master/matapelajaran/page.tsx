import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  SubjectsClient,
  type SubjectRow,
} from "@/components/phase1/subjects-client";

export const dynamic = "force-dynamic";

export default async function MasterMataPelajaranPage() {
  const user = await requirePageAccess("/master/matapelajaran");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, rows] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db
          .select()
          .from(schema.subjects)
          .where(eq(schema.subjects.schoolId, schoolId))
          .orderBy(asc(schema.subjects.id))
      : global
        ? db.select().from(schema.subjects).orderBy(asc(schema.subjects.id))
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const items: SubjectRow[] = rows.map((r) => ({
    ...r,
    schoolName: schoolMap.get(r.schoolId) ?? "—",
  }));

  return <SubjectsClient items={items} schools={schools} />;
}
