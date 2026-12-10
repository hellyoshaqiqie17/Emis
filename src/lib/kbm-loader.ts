import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentDayOfWeekId, todayIsoDate } from "@/lib/phase1-constants";
import { getScopedSchools, getScopedTeachers } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { type JournalRow } from "@/components/phase1/kbm-monitor-client";

export const dynamic = "force-dynamic";

export async function loadKbmMonitorData() {
  const user = await requireUser();
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);
  const today = todayIsoDate();
  const dayId = currentDayOfWeekId();

  const [schools, teachers, classrooms, subjects, journals, schedules] =
    await Promise.all([
      getScopedSchools(user, activeScope),
      getScopedTeachers(user, activeScope),
      schoolId
        ? db.select().from(schema.classrooms).where(eq(schema.classrooms.schoolId, schoolId))
        : global
          ? db.select().from(schema.classrooms)
          : Promise.resolve([]),
      schoolId
        ? db.select().from(schema.subjects).where(eq(schema.subjects.schoolId, schoolId))
        : global
          ? db.select().from(schema.subjects)
          : Promise.resolve([]),
      schoolId
        ? db
            .select()
            .from(schema.teachingJournals)
            .where(
              and(
                eq(schema.teachingJournals.schoolId, schoolId),
                eq(schema.teachingJournals.date, today),
              ),
            )
            .orderBy(desc(schema.teachingJournals.checkInAt))
            .limit(200)
        : global
          ? db
              .select()
              .from(schema.teachingJournals)
              .where(eq(schema.teachingJournals.date, today))
              .orderBy(desc(schema.teachingJournals.checkInAt))
              .limit(200)
          : Promise.resolve([]),
      schoolId
        ? db
            .select()
            .from(schema.schedules)
            .where(
              and(
                eq(schema.schedules.schoolId, schoolId),
                eq(schema.schedules.dayOfWeek, dayId),
              ),
            )
        : global
          ? db
              .select()
              .from(schema.schedules)
              .where(eq(schema.schedules.dayOfWeek, dayId))
          : Promise.resolve([]),
    ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t.name]));
  const classMap = new Map(classrooms.map((c) => [c.id, c.name]));
  const subMap = new Map(subjects.map((s) => [s.id, s.name]));

  const fmt = (d: Date) =>
    new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);

  const rows: JournalRow[] = journals.map((j) => ({
    id: j.id,
    teacherName: teacherMap.get(j.teacherId) ?? "Guru",
    schoolName: schoolMap.get(j.schoolId) ?? "—",
    classroomName: classMap.get(j.classroomId) ?? "—",
    subjectName: subMap.get(j.subjectId) ?? "—",
    topic: j.topic,
    notes: j.notes,
    timeIn: fmt(j.checkInAt),
    timeOut: j.checkOutAt ? fmt(j.checkOutAt) : null,
    status: j.status,
  }));

  return {
    schools,
    teachers,
    classrooms,
    subjects,
    rows,
    todayScheduledCount: schedules.length,
  };
}
