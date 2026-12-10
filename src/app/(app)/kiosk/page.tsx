import { and, desc, eq, isNotNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { todayIsoDate } from "@/lib/phase1-constants";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { KioskClient, type RecentScan } from "@/components/phase1/kiosk-client";

export const dynamic = "force-dynamic";

export default async function KioskPage() {
  const user = await requirePageAccess("/kiosk");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);
  const today = todayIsoDate();

  const [schools, attRows, rfidUsers] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db
          .select({
            att: schema.attendances,
            name: schema.users.name,
          })
          .from(schema.attendances)
          .innerJoin(schema.users, eq(schema.attendances.userId, schema.users.id))
          .where(
            and(
              eq(schema.attendances.schoolId, schoolId),
              eq(schema.attendances.date, today),
            ),
          )
          .orderBy(desc(schema.attendances.createdAt))
          .limit(15)
      : global
        ? db
            .select({
              att: schema.attendances,
              name: schema.users.name,
            })
            .from(schema.attendances)
            .innerJoin(schema.users, eq(schema.attendances.userId, schema.users.id))
            .where(eq(schema.attendances.date, today))
            .orderBy(desc(schema.attendances.createdAt))
            .limit(15)
        : Promise.resolve([]),
    schoolId
      ? db
          .select({
            name: schema.users.name,
            rfid: schema.users.rfid,
            role: schema.users.role,
          })
          .from(schema.users)
          .where(
            and(
              eq(schema.users.schoolId, schoolId),
              isNotNull(schema.users.rfid),
            ),
          )
          .limit(6)
      : global
        ? db
            .select({
              name: schema.users.name,
              rfid: schema.users.rfid,
              role: schema.users.role,
            })
            .from(schema.users)
            .where(isNotNull(schema.users.rfid))
            .limit(6)
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const recentScans: RecentScan[] = attRows.map((r) => {
    const t = r.att.checkOutTime ?? r.att.checkInTime ?? r.att.createdAt;
    return {
      id: r.att.id,
      name: r.name,
      schoolName: schoolMap.get(r.att.schoolId) ?? "—",
      status: r.att.status,
      time: new Intl.DateTimeFormat("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(t),
      isCheckOut: Boolean(r.att.checkOutTime),
    };
  });

  const quickRfids = rfidUsers.flatMap((u) =>
    u.rfid ? [{ name: u.name, rfid: u.rfid, role: u.role }] : [],
  );

  return <KioskClient recentScans={recentScans} quickRfids={quickRfids} />;
}
