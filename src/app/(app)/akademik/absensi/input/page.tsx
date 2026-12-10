import { asc, desc, eq, isNotNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  ManualAttendanceClient,
  type AttendanceRow,
  type AttendanceUserOption,
} from "@/components/phase1/manual-attendance-client";

export const dynamic = "force-dynamic";

export default async function InputPresensiPage() {
  const user = await requirePageAccess("/akademik/absensi/input");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, attRows, unitUsers] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db
          .select({
            att: schema.attendances,
            name: schema.users.name,
            role: schema.users.role,
          })
          .from(schema.attendances)
          .innerJoin(schema.users, eq(schema.attendances.userId, schema.users.id))
          .where(eq(schema.attendances.schoolId, schoolId))
          .orderBy(desc(schema.attendances.date), desc(schema.attendances.createdAt))
      : global
        ? db
            .select({
              att: schema.attendances,
              name: schema.users.name,
              role: schema.users.role,
            })
            .from(schema.attendances)
            .innerJoin(schema.users, eq(schema.attendances.userId, schema.users.id))
            .orderBy(desc(schema.attendances.date), desc(schema.attendances.createdAt))
        : Promise.resolve([]),
    schoolId
      ? db
          .select({
            id: schema.users.id,
            name: schema.users.name,
            role: schema.users.role,
            schoolId: schema.users.schoolId,
          })
          .from(schema.users)
          .where(eq(schema.users.schoolId, schoolId))
          .orderBy(asc(schema.users.name))
      : global
        ? db
            .select({
              id: schema.users.id,
              name: schema.users.name,
              role: schema.users.role,
              schoolId: schema.users.schoolId,
            })
            .from(schema.users)
            .where(isNotNull(schema.users.schoolId))
            .orderBy(asc(schema.users.name))
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));

  const items: AttendanceRow[] = attRows.map((r) => ({
    id: r.att.id,
    userId: r.att.userId,
    userName: r.name,
    userRole: r.role,
    schoolName: schoolMap.get(r.att.schoolId) ?? "—",
    date: r.att.date,
    timeIn: r.att.checkInTime
      ? new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(r.att.checkInTime)
      : null,
    status: r.att.status,
    source: r.att.source,
    notes: r.att.notes,
  }));

  const userOpts: AttendanceUserOption[] = unitUsers.map((u) => ({
    id: u.id,
    name: u.name,
    role: u.role,
    schoolName: u.schoolId ? (schoolMap.get(u.schoolId) ?? "—") : "Global",
  }));

  return <ManualAttendanceClient items={items} users={userOpts} />;
}
