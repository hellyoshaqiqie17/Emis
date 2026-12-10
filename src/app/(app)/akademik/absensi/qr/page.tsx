import { and, asc, desc, eq, isNotNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { todayIsoDate } from "@/lib/phase1-constants";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import type { RecentScan } from "@/components/phase1/kiosk-client";
import type {
  AttendanceRow,
  AttendanceUserOption,
} from "@/components/phase1/manual-attendance-client";
import {
  QrAttendanceControlClient,
  type QrSessionListItem,
} from "@/components/phase1/qr-attendance-control-client";

export const dynamic = "force-dynamic";

export default async function AbsensiQrPage() {
  const user = await requirePageAccess("/akademik/absensi/qr");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);
  const today = todayIsoDate();

  const [schools, classrooms, sessionRows, attRows, rfidUsers, unitUsers] =
    await Promise.all([
      getScopedSchools(user, activeScope),
      schoolId
        ? db
            .select({
              id: schema.classrooms.id,
              schoolId: schema.classrooms.schoolId,
              name: schema.classrooms.name,
              gradeLevel: schema.classrooms.gradeLevel,
            })
            .from(schema.classrooms)
            .where(eq(schema.classrooms.schoolId, schoolId))
            .orderBy(asc(schema.classrooms.name))
        : global
          ? db
              .select({
                id: schema.classrooms.id,
                schoolId: schema.classrooms.schoolId,
                name: schema.classrooms.name,
                gradeLevel: schema.classrooms.gradeLevel,
              })
              .from(schema.classrooms)
              .orderBy(asc(schema.classrooms.name))
          : Promise.resolve([]),
      schoolId
        ? db
            .select({
              session: schema.qrAttendanceSessions,
              creatorName: schema.users.name,
            })
            .from(schema.qrAttendanceSessions)
            .innerJoin(
              schema.users,
              eq(schema.qrAttendanceSessions.createdByUserId, schema.users.id),
            )
            .where(eq(schema.qrAttendanceSessions.schoolId, schoolId))
            .orderBy(desc(schema.qrAttendanceSessions.createdAt))
            .limit(25)
        : global
          ? db
              .select({
                session: schema.qrAttendanceSessions,
                creatorName: schema.users.name,
              })
              .from(schema.qrAttendanceSessions)
              .innerJoin(
                schema.users,
                eq(schema.qrAttendanceSessions.createdByUserId, schema.users.id),
              )
              .orderBy(desc(schema.qrAttendanceSessions.createdAt))
              .limit(25)
          : Promise.resolve([]),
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
            .limit(200)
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
              .limit(200)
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
  const classMap = new Map(classrooms.map((c) => [c.id, c.name]));

  const sessions: QrSessionListItem[] = sessionRows.map(({ session, creatorName }) => ({
    id: session.id,
    schoolId: session.schoolId,
    schoolName: schoolMap.get(session.schoolId) ?? "Lembaga",
    classroomId: session.classroomId,
    classroomName: session.classroomId ? (classMap.get(session.classroomId) ?? null) : null,
    creatorName,
    date: session.date,
    sessionCode: session.sessionCode,
    title: session.title,
    mode: session.mode,
    rotationSeconds: session.rotationSeconds,
    lateAfterTime: session.lateAfterTime,
    enforceSchedule: session.enforceSchedule,
    preventMultiAccountDevice: session.preventMultiAccountDevice,
    requireGps: session.requireGps,
    status: session.status,
  }));

  const fmtWib = (d: Date | null) =>
    d
      ? new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(d)
      : null;

  const recentRfidScans: RecentScan[] = attRows
    .filter((r) => r.att.date === today)
    .slice(0, 15)
    .map((r) => {
      const t = r.att.checkOutTime ?? r.att.checkInTime ?? r.att.createdAt;
      return {
        id: r.att.id,
        name: r.name,
        schoolName: schoolMap.get(r.att.schoolId) ?? "-",
        status: r.att.status,
        time: fmtWib(t) ?? "-",
        isCheckOut: Boolean(r.att.checkOutTime),
      };
    });

  const quickRfids = rfidUsers.flatMap((u) =>
    u.rfid ? [{ name: u.name, rfid: u.rfid, role: u.role }] : [],
  );

  const manualItems: AttendanceRow[] = attRows.map((r) => ({
    id: r.att.id,
    userId: r.att.userId,
    userName: r.name,
    userRole: r.role,
    schoolName: schoolMap.get(r.att.schoolId) ?? "-",
    date: r.att.date,
    timeIn: fmtWib(r.att.checkInTime),
    status: r.att.status,
    source: r.att.source,
    notes: r.att.notes,
  }));

  const manualUsers: AttendanceUserOption[] = unitUsers.map((u) => ({
    id: u.id,
    name: u.name,
    role: u.role,
    schoolName: u.schoolId ? (schoolMap.get(u.schoolId) ?? "-") : "Global",
  }));

  return (
    <QrAttendanceControlClient
      todayIso={today}
      schools={schools.map((s) => ({
        id: s.id,
        name: s.name,
        openTime: s.openTime,
      }))}
      classrooms={classrooms}
      initialSessions={sessions}
      recentRfidScans={recentRfidScans}
      quickRfids={quickRfids}
      manualItems={manualItems}
      manualUsers={manualUsers}
    />
  );
}
