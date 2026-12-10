import { asc, desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { canAccess, homeForActor } from "@/lib/nav";
import { getScopedRoster, getScopedSchoolRows } from "@/lib/phase3-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import {
  GuardiansClient,
  type GuardianLinkRow,
} from "@/components/phase3/guardians-client";

export const dynamic = "force-dynamic";

export default async function WaliMuridPage() {
  const user = await requireUser();
  if (!canAccess(user, "/admin/erapor/wali-murid")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);

  const [{ schools, studentRows }, links, guardianUsers] = await Promise.all([
    getScopedRoster(user, activeScope),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) => db.select().from(schema.studentGuardians).where(eq(schema.studentGuardians.schoolId, sid)).orderBy(desc(schema.studentGuardians.id)),
      () => db.select().from(schema.studentGuardians).orderBy(desc(schema.studentGuardians.id)),
    ),
    db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        username: schema.users.username,
        schoolId: schema.users.schoolId,
      })
      .from(schema.users)
      .where(eq(schema.users.role, "ORANG_TUA"))
      .orderBy(asc(schema.users.name)),
  ]);

  const schoolIds = new Set(schools.map((s) => s.id));
  const scopedGuardians = guardianUsers.filter(
    (g) => g.schoolId === null || schoolIds.has(g.schoolId),
  );

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const studentMap = new Map(studentRows.map((s) => [s.profileId, s]));
  const guardianMap = new Map(guardianUsers.map((g) => [g.id, g]));

  const rows: GuardianLinkRow[] = links.map((l) => {
    const st = studentMap.get(l.studentProfileId);
    const gr = guardianMap.get(l.guardianUserId);
    return {
      id: l.id,
      studentName: st?.name ?? "-",
      studentNis: st?.nis ?? "-",
      guardianName: gr?.name ?? "-",
      guardianUsername: gr?.username ?? "-",
      schoolName: schoolMap.get(l.schoolId) ?? "-",
      relationship: l.relationship,
      isPrimary: l.isPrimary,
    };
  });

  return (
    <GuardiansClient
      links={rows}
      students={studentRows}
      guardianUsers={scopedGuardians}
    />
  );
}
