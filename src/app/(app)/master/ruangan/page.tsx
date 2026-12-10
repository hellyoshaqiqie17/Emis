import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { RoomsClient, type RoomRow } from "@/components/phase1/rooms-client";

export const dynamic = "force-dynamic";

export default async function MasterRuanganPage() {
  const user = await requirePageAccess("/master/ruangan");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, rows] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db
          .select()
          .from(schema.rooms)
          .where(eq(schema.rooms.schoolId, schoolId))
          .orderBy(asc(schema.rooms.id))
      : global
        ? db.select().from(schema.rooms).orderBy(asc(schema.rooms.id))
        : Promise.resolve([]),
  ]);

  const schoolNameMap = new Map(schools.map((s) => [s.id, s.name]));
  const items: RoomRow[] = rows.map((r) => ({
    ...r,
    schoolName: schoolNameMap.get(r.schoolId) ?? "—",
  }));

  return <RoomsClient items={items} schools={schools} />;
}
