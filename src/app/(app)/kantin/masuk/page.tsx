import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { canAccess, homeForActor } from "@/lib/nav";
import { getScopedSchools } from "@/lib/phase1-queries";
import { getScopedSchoolRows } from "@/lib/phase3-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import {
  CanteenPosClient,
  type PosStudent,
} from "@/components/phase4/canteen-pos-client";

export const dynamic = "force-dynamic";

export default async function PosKantinPage() {
  const user = await requireUser();
  if (!canAccess(user, "/kantin/masuk")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, stands, products, studentRows] = await Promise.all([
    getScopedSchools(user, activeScope),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) => db.select().from(schema.canteenStands).where(eq(schema.canteenStands.schoolId, sid)).orderBy(asc(schema.canteenStands.id)),
      () => db.select().from(schema.canteenStands).orderBy(asc(schema.canteenStands.id)),
    ),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) => db.select().from(schema.canteenProducts).where(eq(schema.canteenProducts.schoolId, sid)).orderBy(asc(schema.canteenProducts.name)),
      () => db.select().from(schema.canteenProducts).orderBy(asc(schema.canteenProducts.name)),
    ),
    schoolId
      ? db
          .select({
            profileId: schema.studentProfiles.id,
            schoolId: schema.studentProfiles.schoolId,
            name: schema.users.name,
            nis: schema.studentProfiles.nis,
            rfid: schema.users.rfid,
            savingsBalance: schema.studentProfiles.savingsBalance,
          })
          .from(schema.studentProfiles)
          .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
          .where(eq(schema.studentProfiles.schoolId, schoolId))
          .orderBy(asc(schema.users.name))
      : global
        ? db
            .select({
              profileId: schema.studentProfiles.id,
              schoolId: schema.studentProfiles.schoolId,
              name: schema.users.name,
              nis: schema.studentProfiles.nis,
              rfid: schema.users.rfid,
              savingsBalance: schema.studentProfiles.savingsBalance,
            })
            .from(schema.studentProfiles)
            .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
            .orderBy(asc(schema.users.name))
        : Promise.resolve([]),
  ]);

  const students: PosStudent[] = studentRows;

  return (
    <CanteenPosClient
      schools={schools}
      stands={stands}
      products={products}
      students={students}
    />
  );
}
