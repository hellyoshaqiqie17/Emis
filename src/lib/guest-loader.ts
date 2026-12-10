import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import type { GuestRow } from "@/components/phase1/satpam-client";

export async function loadGuestLogData() {
  const user = await requireUser();
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, rows] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db
          .select()
          .from(schema.guestLogs)
          .where(eq(schema.guestLogs.schoolId, schoolId))
          .orderBy(desc(schema.guestLogs.checkInAt))
          .limit(300)
      : global
        ? db
            .select()
            .from(schema.guestLogs)
            .orderBy(desc(schema.guestLogs.checkInAt))
            .limit(300)
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const fmt = (d: Date) =>
    new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);

  const items: GuestRow[] = rows.map((r) => ({
    ...r,
    schoolName: schoolMap.get(r.schoolId) ?? "—",
    checkInLabel: fmt(r.checkInAt),
    checkOutLabel: r.checkOutAt ? fmt(r.checkOutAt) : null,
  }));

  return { schools, items };
}
