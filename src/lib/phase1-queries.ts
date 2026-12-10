import { asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { resolveQuerySchoolId } from "./scope-guard";
import type { CurrentUser } from "./session";

export async function getScopedSchools(
  user: CurrentUser,
  activeScope: number | null,
) {
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);
  if (schoolId) {
    return db
      .select()
      .from(schema.schools)
      .where(eq(schema.schools.id, schoolId))
      .orderBy(asc(schema.schools.id));
  }
  if (global) {
    return db.select().from(schema.schools).orderBy(asc(schema.schools.id));
  }
  return [];
}

export async function getScopedTeachers(
  user: CurrentUser,
  activeScope: number | null,
) {
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);
  const teacherRoles = ["GURU", "USTADZ", "WALI_KELAS", "KEPALA_SEKOLAH"] as const;

  if (schoolId) {
    return db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        schoolId: schema.users.schoolId,
        role: schema.users.role,
      })
      .from(schema.users)
      .where(eq(schema.users.schoolId, schoolId))
      .orderBy(asc(schema.users.name))
      .then((rows) =>
        rows.filter((r) => (teacherRoles as readonly string[]).includes(r.role)),
      );
  }
  if (global) {
    return db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        schoolId: schema.users.schoolId,
        role: schema.users.role,
      })
      .from(schema.users)
      .where(inArray(schema.users.role, [...teacherRoles]))
      .orderBy(asc(schema.users.name));
  }
  return [];
}
