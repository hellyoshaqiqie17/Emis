import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  TimeSlotsClient,
  type TimeSlotRow,
} from "@/components/phase1/time-slots-client";

export const dynamic = "force-dynamic";

export default async function MasterJamPelajaranPage() {
  const user = await requirePageAccess("/master/jam-pelajaran");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, rows] = await Promise.all([
    getScopedSchools(user, activeScope),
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
            .orderBy(
              asc(schema.timeSlots.schoolId),
              asc(schema.timeSlots.dayOfWeek),
              asc(schema.timeSlots.slotNumber),
            )
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const items: TimeSlotRow[] = rows.map((r) => ({
    ...r,
    schoolName: schoolMap.get(r.schoolId) ?? "—",
  }));

  return <TimeSlotsClient items={items} schools={schools} />;
}
