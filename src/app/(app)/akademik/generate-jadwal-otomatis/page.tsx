import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  AutoTimetableClient,
  type SchoolPrereq,
} from "@/components/phase1/auto-timetable-client";

export const dynamic = "force-dynamic";

export default async function GenerateJadwalOtomatisPage() {
  const user = await requirePageAccess("/akademik/generate-jadwal-otomatis");
  const activeScope = await getActiveSchoolScope(user);
  const schools = await getScopedSchools(user, activeScope);

  const [years, slots, assignments, schedules] = await Promise.all([
    db.select().from(schema.academicYears).where(eq(schema.academicYears.isActive, true)),
    db.select().from(schema.timeSlots).where(eq(schema.timeSlots.isBreak, false)),
    db.select().from(schema.teachingAssignments),
    db.select().from(schema.schedules),
  ]);

  const items: SchoolPrereq[] = schools.map((s) => {
    const ay = years.find((y) => y.schoolId === s.id);
    return {
      id: s.id,
      name: s.name,
      level: s.level,
      activeYearLabel: ay ? `${ay.name} (${ay.semester})` : null,
      slotCount: slots.filter((sl) => sl.schoolId === s.id).length,
      assignmentCount: assignments.filter(
        (a) => a.schoolId === s.id && (!ay || a.academicYearId === ay.id),
      ).length,
      scheduleCount: schedules.filter(
        (sc) => sc.schoolId === s.id && (!ay || sc.academicYearId === ay.id),
      ).length,
    };
  });

  return <AutoTimetableClient schools={items} />;
}
