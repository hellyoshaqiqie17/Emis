import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  SmartTarifClient,
  type StudentTarifOption,
} from "@/components/phase2/smart-tarif-client";

export const dynamic = "force-dynamic";

export default async function SmartTarifPage() {
  const user = await requirePageAccess("/keuangan/smart-tarif");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, fees, cats, matrix, students] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db.select().from(schema.feeCategories).where(eq(schema.feeCategories.schoolId, schoolId))
      : global
        ? db.select().from(schema.feeCategories)
        : Promise.resolve([]),
    schoolId
      ? db.select().from(schema.tarifCategories).where(eq(schema.tarifCategories.schoolId, schoolId))
      : global
        ? db.select().from(schema.tarifCategories)
        : Promise.resolve([]),
    schoolId
      ? db.select().from(schema.smartTarifMatrix).where(eq(schema.smartTarifMatrix.schoolId, schoolId))
      : global
        ? db.select().from(schema.smartTarifMatrix)
        : Promise.resolve([]),
    schoolId
      ? db
          .select({
            profileId: schema.studentProfiles.id,
            name: schema.users.name,
            nis: schema.studentProfiles.nis,
            schoolId: schema.studentProfiles.schoolId,
            tarifCategoryId: schema.studentProfiles.tarifCategoryId,
          })
          .from(schema.studentProfiles)
          .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
          .where(eq(schema.studentProfiles.schoolId, schoolId))
          .orderBy(asc(schema.users.name))
      : global
        ? db
            .select({
              profileId: schema.studentProfiles.id,
              name: schema.users.name,
              nis: schema.studentProfiles.nis,
              schoolId: schema.studentProfiles.schoolId,
              tarifCategoryId: schema.studentProfiles.tarifCategoryId,
            })
            .from(schema.studentProfiles)
            .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
            .orderBy(asc(schema.users.name))
        : Promise.resolve([]),
  ]);

  const studentOpts: StudentTarifOption[] = students;

  return (
    <SmartTarifClient
      schools={schools}
      feeCategories={fees}
      tarifCategories={cats}
      matrix={matrix}
      students={studentOpts}
    />
  );
}
