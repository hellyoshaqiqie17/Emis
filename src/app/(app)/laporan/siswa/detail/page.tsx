import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { todayIsoDate } from "@/lib/phase1-constants";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  StudentAttendanceRecapClient,
  type StudentAttEvent,
  type StudentRecapProfile,
} from "@/components/phase1/student-attendance-recap-client";

export const dynamic = "force-dynamic";

export default async function DetailPresensiSiswaPage() {
  const user = await requirePageAccess("/laporan/siswa/detail");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, classrooms, academicYears, students, atts] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db
          .select({
            id: schema.classrooms.id,
            schoolId: schema.classrooms.schoolId,
            name: schema.classrooms.name,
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
            })
            .from(schema.classrooms)
            .orderBy(asc(schema.classrooms.name))
        : Promise.resolve([]),
    schoolId
      ? db
          .select({
            name: schema.academicYears.name,
            isActive: schema.academicYears.isActive,
          })
          .from(schema.academicYears)
          .where(eq(schema.academicYears.schoolId, schoolId))
          .orderBy(desc(schema.academicYears.isActive), desc(schema.academicYears.name))
      : global
        ? db
            .select({
              name: schema.academicYears.name,
              isActive: schema.academicYears.isActive,
            })
            .from(schema.academicYears)
            .orderBy(desc(schema.academicYears.isActive), desc(schema.academicYears.name))
        : Promise.resolve([]),
    schoolId
      ? db
          .select({
            sp: schema.studentProfiles,
            name: schema.users.name,
          })
          .from(schema.studentProfiles)
          .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
          .where(eq(schema.studentProfiles.schoolId, schoolId))
          .orderBy(asc(schema.users.name))
      : global
        ? db
            .select({
              sp: schema.studentProfiles,
              name: schema.users.name,
            })
            .from(schema.studentProfiles)
            .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
            .orderBy(asc(schema.users.name))
        : Promise.resolve([]),
    schoolId
      ? db
          .select({
            userId: schema.attendances.userId,
            schoolId: schema.attendances.schoolId,
            date: schema.attendances.date,
            status: schema.attendances.status,
            source: schema.attendances.source,
          })
          .from(schema.attendances)
          .where(eq(schema.attendances.schoolId, schoolId))
      : global
        ? db
            .select({
              userId: schema.attendances.userId,
              schoolId: schema.attendances.schoolId,
              date: schema.attendances.date,
              status: schema.attendances.status,
              source: schema.attendances.source,
            })
            .from(schema.attendances)
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const classMap = new Map(classrooms.map((c) => [c.id, c.name]));

  const studentList: StudentRecapProfile[] = students.map((s) => ({
    profileId: s.sp.id,
    userId: s.sp.userId,
    name: s.name,
    nis: s.sp.nis,
    schoolId: s.sp.schoolId,
    schoolName: schoolMap.get(s.sp.schoolId) ?? "-",
    classroomId: s.sp.classroomId,
    classroomName: s.sp.classroomId ? (classMap.get(s.sp.classroomId) ?? null) : null,
  }));

  const attEvents: StudentAttEvent[] = atts.map((a) => ({
    userId: a.userId,
    schoolId: a.schoolId,
    date: a.date,
    status: a.status,
    source: a.source,
  }));

  const academicYearNames = Array.from(
    new Set(academicYears.map((ay) => ay.name).filter(Boolean)),
  );

  return (
    <StudentAttendanceRecapClient
      todayIso={todayIsoDate()}
      schools={schools.map((s) => ({ id: s.id, name: s.name }))}
      classrooms={classrooms}
      academicYearNames={academicYearNames}
      students={studentList}
      attendances={attEvents}
    />
  );
}
