import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools, getScopedTeachers } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  SchedulesClient,
  type ScheduleRow,
} from "@/components/phase1/schedules-client";

export const dynamic = "force-dynamic";

export default async function JadwalPelajaranPage() {
  const user = await requirePageAccess("/akademik/jadwal");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, classrooms, subjects, teachers, rooms, timeSlots, schedules] =
    await Promise.all([
      getScopedSchools(user, activeScope),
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
      getScopedTeachers(user, activeScope),
      schoolId
        ? db.select().from(schema.rooms).where(eq(schema.rooms.schoolId, schoolId))
        : global
          ? db.select().from(schema.rooms)
          : Promise.resolve([]),
      schoolId
        ? db
            .select()
            .from(schema.timeSlots)
            .where(eq(schema.timeSlots.schoolId, schoolId))
            .orderBy(asc(schema.timeSlots.dayOfWeek), asc(schema.timeSlots.slotNumber))
        : global
          ? db
              .select()
              .from(schema.timeSlots)
              .orderBy(asc(schema.timeSlots.dayOfWeek), asc(schema.timeSlots.slotNumber))
          : Promise.resolve([]),
      schoolId
        ? db
            .select()
            .from(schema.schedules)
            .where(eq(schema.schedules.schoolId, schoolId))
            .orderBy(asc(schema.schedules.dayOfWeek))
        : global
          ? db.select().from(schema.schedules).orderBy(asc(schema.schedules.dayOfWeek))
          : Promise.resolve([]),
    ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const classMap = new Map(classrooms.map((c) => [c.id, c.name]));
  const subMap = new Map(subjects.map((s) => [s.id, s.name]));
  const teaMap = new Map(teachers.map((t) => [t.id, t.name]));
  const roomMap = new Map(rooms.map((r) => [r.id, r.name]));
  const slotMap = new Map(timeSlots.map((sl) => [sl.id, sl]));

  const items: ScheduleRow[] = schedules
    .map((sc) => {
      const slot = slotMap.get(sc.timeSlotId);
      return {
        id: sc.id,
        schoolId: sc.schoolId,
        schoolName: schoolMap.get(sc.schoolId) ?? "—",
        classroomId: sc.classroomId,
        classroomName: classMap.get(sc.classroomId) ?? "—",
        subjectName: subMap.get(sc.subjectId) ?? "—",
        teacherName: teaMap.get(sc.teacherId) ?? "—",
        roomName: sc.roomId ? (roomMap.get(sc.roomId) ?? null) : null,
        dayOfWeek: sc.dayOfWeek,
        slotNumber: slot?.slotNumber ?? 0,
        startTime: slot?.startTime ?? "00:00",
        endTime: slot?.endTime ?? "00:00",
      };
    })
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.slotNumber - b.slotNumber);

  return (
    <SchedulesClient
      items={items}
      schools={schools}
      classrooms={classrooms}
      subjects={subjects}
      teachers={teachers}
      rooms={rooms}
      timeSlots={timeSlots}
    />
  );
}
