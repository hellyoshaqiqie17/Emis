import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { OperationalHoursClient } from "@/components/phase1/operational-hours-client";

export const dynamic = "force-dynamic";

export default async function JamOperasionalPage() {
  const user = await requirePageAccess("/pengaturan/jam-operasional");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, rules] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db
          .select()
          .from(schema.operationalRules)
          .where(eq(schema.operationalRules.schoolId, schoolId))
      : global
        ? db.select().from(schema.operationalRules)
        : Promise.resolve([]),
  ]);

  return <OperationalHoursClient rules={rules} schools={schools} />;
}
