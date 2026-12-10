import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { todayIsoDate } from "@/lib/phase1-constants";
import { getScopedSchools } from "@/lib/phase1-queries";
import { ROLE_LABEL } from "@/lib/roles";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { type GlobalAttRow } from "@/components/phase1/attendance-report-client";

export const dynamic = "force-dynamic";

export async function loadGlobalAttendanceData() {
  const user = await requireUser();
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, classrooms, studentProfs, academicYearRows, attRows] =
    await Promise.all([
      getScopedSchools(user, activeScope),
      schoolId
        ? db
            .select()
            .from(schema.classrooms)
            .where(eq(schema.classrooms.schoolId, schoolId))
            .orderBy(asc(schema.classrooms.name))
        : global
          ? db.select().from(schema.classrooms).orderBy(asc(schema.classrooms.name))
          : Promise.resolve([]),
      schoolId
        ? db
            .select()
            .from(schema.studentProfiles)
            .where(eq(schema.studentProfiles.schoolId, schoolId))
        : global
          ? db.select().from(schema.studentProfiles)
          : Promise.resolve([]),
      schoolId
        ? db
            .select({
              name: schema.academicYears.name,
              semester: schema.academicYears.semester,
              isActive: schema.academicYears.isActive,
            })
            .from(schema.academicYears)
            .where(eq(schema.academicYears.schoolId, schoolId))
            .orderBy(desc(schema.academicYears.isActive), desc(schema.academicYears.name))
        : global
          ? db
              .select({
                name: schema.academicYears.name,
                semester: schema.academicYears.semester,
                isActive: schema.academicYears.isActive,
              })
              .from(schema.academicYears)
              .orderBy(desc(schema.academicYears.isActive), desc(schema.academicYears.name))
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
    ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const classMap = new Map(classrooms.map((c) => [c.id, c.name]));
  const studentProfMap = new Map(
    studentProfs.map((sp) => [
      sp.userId,
      { classroomId: sp.classroomId, nis: sp.nis },
    ]),
  );

  const fmtTimeWib = (d: Date | null) =>
    d
      ? new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(d)
      : null;

  const items: GlobalAttRow[] = attRows.map((r) => {
    const sp = studentProfMap.get(r.att.userId);
    const clsId = sp?.classroomId ?? null;
    const clsName = clsId ? classMap.get(clsId) : null;
    const durationMin =
      r.att.checkInTime && r.att.checkOutTime
        ? Math.max(
            0,
            Math.round(
              (r.att.checkOutTime.getTime() - r.att.checkInTime.getTime()) / 60000,
            ),
          )
        : null;

    return {
      id: r.att.id,
      userId: r.att.userId,
      nis: sp?.nis ?? null,
      date: r.att.date,
      userName: r.name,
      userRole: r.role,
      schoolId: r.att.schoolId,
      schoolName: schoolMap.get(r.att.schoolId) ?? "-",
      classroomId: clsId,
      detailLabel: clsName ? `Kelas ${clsName}` : ROLE_LABEL[r.role],
      inTime: fmtTimeWib(r.att.checkInTime),
      outTime: fmtTimeWib(r.att.checkOutTime),
      durationMin,
      status: r.att.status,
      source: r.att.source,
      notes: r.att.notes,
    };
  });

  const academicYearNames = Array.from(
    new Set(academicYearRows.map((ay) => ay.name).filter(Boolean)),
  );

  return {
    todayIso: todayIsoDate(),
    schools,
    classrooms,
    academicYearNames,
    items,
  };
}
