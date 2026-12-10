import { and, asc, desc, eq, isNull, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { canAccess } from "@/lib/nav";
import { todayIsoDate } from "@/lib/phase1-constants";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  KalenderClient,
  type CalendarParticipant,
  type TeamLeaveRow,
} from "@/components/phase1/kalender-client";

export const dynamic = "force-dynamic";

function toInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default async function KalenderPage() {
  const user = await requirePageAccess("/kalender");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);
  const canViewTeam = canAccess(user, "/akademik/absensi/monitoring-izin");
  const canQueryScope = Boolean(schoolId || global);

  // For SISWA, resolve their classroomId so we can display their weekly class timetable
  const studentClassroomId =
    user.role === "SISWA"
      ? (
          await db
            .select({ classroomId: schema.studentProfiles.classroomId })
            .from(schema.studentProfiles)
            .where(eq(schema.studentProfiles.userId, user.id))
            .limit(1)
        )[0]?.classroomId ?? null
      : null;

  const [
    memos,
    holidays,
    myLeaves,
    teamLeavesRaw,
    staffRaw,
    schedules,
    classrooms,
    subjects,
    slots,
  ] = await Promise.all([
    db
      .select()
      .from(schema.calendarMemos)
      .where(eq(schema.calendarMemos.userId, user.id))
      .orderBy(asc(schema.calendarMemos.date)),
    schoolId
      ? db
          .select()
          .from(schema.holidays)
          .where(
            or(
              isNull(schema.holidays.schoolId),
              eq(schema.holidays.schoolId, schoolId),
            ),
          )
          .orderBy(asc(schema.holidays.startDate))
      : global
        ? db.select().from(schema.holidays).orderBy(asc(schema.holidays.startDate))
        : db
            .select()
            .from(schema.holidays)
            .where(isNull(schema.holidays.schoolId))
            .orderBy(asc(schema.holidays.startDate)),
    db
      .select()
      .from(schema.leaveRequests)
      .where(eq(schema.leaveRequests.userId, user.id))
      .orderBy(desc(schema.leaveRequests.createdAt))
      .limit(100),
    canViewTeam && canQueryScope
      ? db
          .select({
            id: schema.leaveRequests.id,
            userId: schema.leaveRequests.userId,
            type: schema.leaveRequests.type,
            startDate: schema.leaveRequests.startDate,
            endDate: schema.leaveRequests.endDate,
            reason: schema.leaveRequests.reason,
            status: schema.leaveRequests.status,
            userName: schema.users.name,
            userRole: schema.users.role,
          })
          .from(schema.leaveRequests)
          .innerJoin(schema.users, eq(schema.leaveRequests.userId, schema.users.id))
          .where(
            schoolId
              ? eq(schema.leaveRequests.schoolId, schoolId)
              : undefined,
          )
          .orderBy(desc(schema.leaveRequests.createdAt))
          .limit(150)
      : Promise.resolve([]),
    canViewTeam && canQueryScope
      ? db
          .select({
            userId: schema.users.id,
            name: schema.users.name,
            role: schema.users.role,
          })
          .from(schema.staffProfiles)
          .innerJoin(
            schema.users,
            and(
              eq(schema.staffProfiles.userId, schema.users.id),
              eq(schema.users.isActive, true),
            ),
          )
          .where(
            schoolId
              ? eq(schema.staffProfiles.schoolId, schoolId)
              : undefined,
          )
          .orderBy(asc(schema.users.name))
          .limit(30)
      : Promise.resolve([]),
    studentClassroomId
      ? db
          .select()
          .from(schema.schedules)
          .where(eq(schema.schedules.classroomId, studentClassroomId))
      : db
          .select()
          .from(schema.schedules)
          .where(eq(schema.schedules.teacherId, user.id)),
    schoolId
      ? db
          .select()
          .from(schema.classrooms)
          .where(eq(schema.classrooms.schoolId, schoolId))
      : global
        ? db.select().from(schema.classrooms)
        : Promise.resolve([]),
    schoolId
      ? db
          .select()
          .from(schema.subjects)
          .where(eq(schema.subjects.schoolId, schoolId))
      : global
        ? db.select().from(schema.subjects)
        : Promise.resolve([]),
    schoolId
      ? db
          .select()
          .from(schema.timeSlots)
          .where(eq(schema.timeSlots.schoolId, schoolId))
      : global
        ? db.select().from(schema.timeSlots)
        : Promise.resolve([]),
  ]);

  const classMap = new Map(classrooms.map((c) => [c.id, c.name]));
  const subMap = new Map(subjects.map((s) => [s.id, s.name]));
  const slotMap = new Map(slots.map((sl) => [sl.id, sl]));

  const mySchedules = schedules.map((sc) => {
    const sl = slotMap.get(sc.timeSlotId);
    return {
      id: sc.id,
      dayOfWeek: sc.dayOfWeek,
      startTime: sl?.startTime ?? "00:00",
      endTime: sl?.endTime ?? "00:00",
      subjectName: subMap.get(sc.subjectId) ?? "—",
      classroomName: classMap.get(sc.classroomId) ?? "—",
    };
  });

  const teamLeaves: TeamLeaveRow[] = teamLeavesRaw.map((l) => ({
    id: l.id,
    userId: l.userId,
    userName: l.userName,
    userRole: l.userRole,
    type: l.type,
    startDate: l.startDate,
    endDate: l.endDate,
    reason: l.reason,
    status: l.status,
  }));

  const participants: CalendarParticipant[] = staffRaw.map((s) => ({
    userId: s.userId,
    name: s.name,
    role: s.role,
    initials: toInitials(s.name),
  }));

  return (
    <KalenderClient
      todayIso={todayIsoDate()}
      currentUserId={user.id}
      currentUserName={user.name}
      memos={memos}
      holidays={holidays}
      myLeaves={myLeaves}
      teamLeaves={teamLeaves}
      participants={participants}
      mySchedules={mySchedules}
      hasSchoolId={Boolean(user.schoolId)}
      canViewTeam={canViewTeam}
    />
  );
}
