import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { canAccess, homeForActor } from "@/lib/nav";
import { getScopedSchools } from "@/lib/phase1-queries";
import { getScopedSchoolRows } from "@/lib/phase3-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { getFoundationInfo } from "@/lib/site-data";
import { BoardingReportClient } from "@/components/phase3/boarding-report-client";

export const dynamic = "force-dynamic";

export default async function BoardingReportSettingsPage() {
  const user = await requireUser();
  if (!canAccess(user, "/pesantren/pengaturan-rapor")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);

  const [foundation, schools, settings] = await Promise.all([
    getFoundationInfo(),
    getScopedSchools(user, activeScope),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) => db.select().from(schema.boardingReportSettings).where(eq(schema.boardingReportSettings.schoolId, sid)),
      () => db.select().from(schema.boardingReportSettings),
    ),
  ]);

  return (
    <BoardingReportClient
      schools={schools}
      settings={settings}
      defaultFoundationName={foundation.name}
    />
  );
}
