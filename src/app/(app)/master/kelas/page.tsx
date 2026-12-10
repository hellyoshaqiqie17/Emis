import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools, getScopedTeachers } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  ClassroomsClient,
  type ClassroomRow,
} from "@/components/phase1/classrooms-client";

export const dynamic = "force-dynamic";

export default async function MasterKelasPage() {
  const user = await requirePageAccess("/master/kelas");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, teachers, rooms, classes] = await Promise.all([
    getScopedSchools(user, activeScope),
    getScopedTeachers(user, activeScope),
    schoolId
      ? db.select().from(schema.rooms).where(eq(schema.rooms.schoolId, schoolId))
      : global
        ? db.select().from(schema.rooms)
        : Promise.resolve([]),
    schoolId
      ? db
          .select()
          .from(schema.classrooms)
          .where(eq(schema.classrooms.schoolId, schoolId))
          .orderBy(asc(schema.classrooms.id))
      : global
        ? db.select().from(schema.classrooms).orderBy(asc(schema.classrooms.id))
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t.name]));
  const roomMap = new Map(rooms.map((r) => [r.id, r.name]));

  const items: ClassroomRow[] = classes.map((c) => ({
    ...c,
    schoolName: schoolMap.get(c.schoolId) ?? "—",
    teacherName: c.homeroomTeacherId
      ? (teacherMap.get(c.homeroomTeacherId) ?? null)
      : null,
    roomName: c.roomId ? (roomMap.get(c.roomId) ?? null) : null,
  }));

  return (
    <ClassroomsClient
      items={items}
      schools={schools}
      teachers={teachers}
      rooms={rooms}
    />
  );
}
