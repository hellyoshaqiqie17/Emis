import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { getMasterOptions } from "@/lib/site-data";
import { StaffClient, type StaffRow } from "@/components/phase1/staff-client";

export const dynamic = "force-dynamic";

export default async function MasterGuruPage() {
  const user = await requirePageAccess("/master/guru");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, rows, positionOpts] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db
          .select({
            profile: schema.staffProfiles,
            name: schema.users.name,
            email: schema.users.email,
            phone: schema.users.phone,
            rfid: schema.users.rfid,
            isActive: schema.users.isActive,
          })
          .from(schema.staffProfiles)
          .innerJoin(schema.users, eq(schema.staffProfiles.userId, schema.users.id))
          .where(eq(schema.staffProfiles.schoolId, schoolId))
          .orderBy(asc(schema.staffProfiles.id))
      : global
        ? db
            .select({
              profile: schema.staffProfiles,
              name: schema.users.name,
              email: schema.users.email,
              phone: schema.users.phone,
              rfid: schema.users.rfid,
              isActive: schema.users.isActive,
            })
            .from(schema.staffProfiles)
            .innerJoin(schema.users, eq(schema.staffProfiles.userId, schema.users.id))
            .orderBy(asc(schema.staffProfiles.id))
        : Promise.resolve([]),
    getMasterOptions("STAFF_POSITION"),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const items: StaffRow[] = rows.map((r) => ({
    ...r.profile,
    name: r.name,
    email: r.email,
    phone: r.phone,
    rfid: r.rfid,
    isActive: r.isActive,
    schoolName: schoolMap.get(r.profile.schoolId) ?? "—",
  }));

  return (
    <StaffClient
      items={items}
      schools={schools}
      positionOptions={positionOpts.map((p) => p.label)}
    />
  );
}
