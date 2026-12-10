import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools, getScopedTeachers } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  AssignmentsClient,
  type AssignmentRow,
} from "@/components/phase1/assignments-client";

export const dynamic = "force-dynamic";

export default async function MasterTugasMengajarPage() {
  const user = await requirePageAccess("/master/tugas-mengajar");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, teachers, subjects, classrooms, rows] = await Promise.all([
    getScopedSchools(user, activeScope),
    getScopedTeachers(user, activeScope),
    schoolId
      ? db.select().from(schema.subjects).where(eq(schema.subjects.schoolId, schoolId))
      : global
        ? db.select().from(schema.subjects)
        : Promise.resolve([]),
    schoolId
      ? db.select().from(schema.classrooms).where(eq(schema.classrooms.schoolId, schoolId))
      : global
        ? db.select().from(schema.classrooms)
        : Promise.resolve([]),
    schoolId
      ? db
          .select()
          .from(schema.teachingAssignments)
          .where(eq(schema.teachingAssignments.schoolId, schoolId))
          .orderBy(asc(schema.teachingAssignments.id))
      : global
        ? db
            .select()
            .from(schema.teachingAssignments)
            .orderBy(asc(schema.teachingAssignments.id))
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t.name]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s.name]));
  const classMap = new Map(classrooms.map((c) => [c.id, c.name]));

  const items: AssignmentRow[] = rows.map((r) => ({
    id: r.id,
    schoolName: schoolMap.get(r.schoolId) ?? "—",
    teacherName: teacherMap.get(r.teacherId) ?? "—",
    subjectName: subjectMap.get(r.subjectId) ?? "—",
    classroomName: classMap.get(r.classroomId) ?? "—",
    weeklyHours: r.weeklyHours,
  }));

  return (
    <AssignmentsClient
      items={items}
      schools={schools}
      teachers={teachers}
      subjects={subjects}
      classrooms={classrooms}
    />
  );
}
