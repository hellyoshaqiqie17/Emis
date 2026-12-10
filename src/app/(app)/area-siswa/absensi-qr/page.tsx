import { and, asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { todayIsoDate } from "@/lib/phase1-constants";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  StudentQrScannerClient,
  type PreviewStudentOption,
  type StudentRecentAttRow,
  type TodayAttendanceSummary,
} from "@/components/phase6/student-qr-scanner-client";

export const dynamic = "force-dynamic";

function formatWibTime(date: Date | null): string | null {
  if (!date) return null;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export default async function StudentQrAbsensiPage() {
  const user = await requirePageAccess("/area-siswa/absensi-qr");
  const today = todayIsoDate();
  const isStudent = user.role === "SISWA";
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId: scopedSchoolId } = resolveQuerySchoolId(user, activeScope);

  const [
    schoolRow,
    studentProfile,
    todayAttRow,
    recentAttRows,
    activeSessions,
    previewStudents,
  ] = await Promise.all([
    user.schoolId
      ? db
          .select({ id: schema.schools.id, name: schema.schools.name })
          .from(schema.schools)
          .where(eq(schema.schools.id, user.schoolId))
          .limit(1)
      : Promise.resolve([]),
    isStudent
      ? db
          .select({
            nis: schema.studentProfiles.nis,
            classroomId: schema.studentProfiles.classroomId,
            classroomName: schema.classrooms.name,
          })
          .from(schema.studentProfiles)
          .leftJoin(
            schema.classrooms,
            eq(schema.studentProfiles.classroomId, schema.classrooms.id),
          )
          .where(eq(schema.studentProfiles.userId, user.id))
          .limit(1)
      : Promise.resolve([]),
    isStudent && user.schoolId
      ? db
          .select()
          .from(schema.attendances)
          .where(
            and(
              eq(schema.attendances.schoolId, user.schoolId),
              eq(schema.attendances.userId, user.id),
              eq(schema.attendances.date, today),
            ),
          )
          .limit(1)
      : Promise.resolve([]),
    isStudent && user.schoolId
      ? db
          .select()
          .from(schema.attendances)
          .where(
            and(
              eq(schema.attendances.schoolId, user.schoolId),
              eq(schema.attendances.userId, user.id),
            ),
          )
          .orderBy(desc(schema.attendances.date))
          .limit(7)
      : Promise.resolve([]),
    user.schoolId
      ? db
          .select({
            id: schema.qrAttendanceSessions.id,
            title: schema.qrAttendanceSessions.title,
            mode: schema.qrAttendanceSessions.mode,
            classroomId: schema.qrAttendanceSessions.classroomId,
            requireGps: schema.qrAttendanceSessions.requireGps,
          })
          .from(schema.qrAttendanceSessions)
          .where(
            and(
              eq(schema.qrAttendanceSessions.schoolId, user.schoolId),
              eq(schema.qrAttendanceSessions.date, today),
              eq(schema.qrAttendanceSessions.status, "ACTIVE"),
            ),
          )
          .orderBy(desc(schema.qrAttendanceSessions.createdAt))
      : Promise.resolve([]),
    !isStudent
      ? scopedSchoolId
        ? db
            .select({
              userId: schema.users.id,
              name: schema.users.name,
              nis: schema.studentProfiles.nis,
              classroomName: schema.classrooms.name,
              schoolName: schema.schools.name,
            })
            .from(schema.users)
            .innerJoin(
              schema.studentProfiles,
              eq(schema.studentProfiles.userId, schema.users.id),
            )
            .innerJoin(schema.schools, eq(schema.users.schoolId, schema.schools.id))
            .leftJoin(
              schema.classrooms,
              eq(schema.studentProfiles.classroomId, schema.classrooms.id),
            )
            .where(
              and(
                eq(schema.users.role, "SISWA"),
                eq(schema.users.isActive, true),
                eq(schema.users.schoolId, scopedSchoolId),
              ),
            )
            .orderBy(asc(schema.users.name))
            .limit(40)
        : global
          ? db
              .select({
                userId: schema.users.id,
                name: schema.users.name,
                nis: schema.studentProfiles.nis,
                classroomName: schema.classrooms.name,
                schoolName: schema.schools.name,
              })
              .from(schema.users)
              .innerJoin(
                schema.studentProfiles,
                eq(schema.studentProfiles.userId, schema.users.id),
              )
              .innerJoin(schema.schools, eq(schema.users.schoolId, schema.schools.id))
              .leftJoin(
                schema.classrooms,
                eq(schema.studentProfiles.classroomId, schema.classrooms.id),
              )
              .where(
                and(eq(schema.users.role, "SISWA"), eq(schema.users.isActive, true)),
              )
              .orderBy(asc(schema.users.name))
              .limit(40)
          : Promise.resolve([])
      : Promise.resolve([]),
  ]);

  const profile = studentProfile[0] ?? null;
  const eligibleActiveSessions = activeSessions.filter(
    (s) => !isStudent || s.classroomId === null || s.classroomId === profile?.classroomId,
  );

  const todayAtt: TodayAttendanceSummary | null = todayAttRow[0]
    ? {
        status: todayAttRow[0].status,
        source: todayAttRow[0].source,
        checkInWib: formatWibTime(todayAttRow[0].checkInTime),
        checkOutWib: formatWibTime(todayAttRow[0].checkOutTime),
        notes: todayAttRow[0].notes,
      }
    : null;

  const recentRows: StudentRecentAttRow[] = recentAttRows.map((a) => ({
    id: a.id,
    date: a.date,
    status: a.status,
    source: a.source,
    checkInWib: formatWibTime(a.checkInTime),
    checkOutWib: formatWibTime(a.checkOutTime),
  }));

  const previewList: PreviewStudentOption[] = previewStudents.map((s) => ({
    userId: s.userId,
    name: s.name,
    nis: s.nis,
    classroomName: s.classroomName ?? null,
    schoolName: s.schoolName,
  }));

  return (
    <StudentQrScannerClient
      todayIso={today}
      isStudentSelf={isStudent}
      studentName={user.name}
      nis={profile?.nis ?? null}
      schoolName={schoolRow[0]?.name ?? (isStudent ? "Sekolah" : "Mode Pratinjau Admin")}
      classroomName={profile?.classroomName ?? null}
      activeSessionCount={eligibleActiveSessions.length}
      anySessionRequiresGps={eligibleActiveSessions.some((s) => s.requireGps)}
      initialTodayAtt={todayAtt}
      recentAttendances={recentRows}
      previewStudents={previewList}
    />
  );
}
