import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  LeaveMonitoringClient,
  type LeaveRow,
} from "@/components/phase1/leave-monitoring-client";

export const dynamic = "force-dynamic";

export default async function MonitoringIzinPage() {
  const user = await requirePageAccess("/akademik/absensi/monitoring-izin");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, rows] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db
          .select({
            req: schema.leaveRequests,
            userName: schema.users.name,
          })
          .from(schema.leaveRequests)
          .innerJoin(schema.users, eq(schema.leaveRequests.userId, schema.users.id))
          .where(eq(schema.leaveRequests.schoolId, schoolId))
          .orderBy(desc(schema.leaveRequests.createdAt))
      : global
        ? db
            .select({
              req: schema.leaveRequests,
              userName: schema.users.name,
            })
            .from(schema.leaveRequests)
            .innerJoin(schema.users, eq(schema.leaveRequests.userId, schema.users.id))
            .orderBy(desc(schema.leaveRequests.createdAt))
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const items: LeaveRow[] = rows.map((r) => ({
    ...r.req,
    userName: r.userName,
    schoolName: schoolMap.get(r.req.schoolId) ?? "—",
  }));

  return <LeaveMonitoringClient items={items} />;
}
