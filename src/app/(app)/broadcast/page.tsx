import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { formatDateTime, formatIdr } from "@/lib/format";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { getFoundationInfo } from "@/lib/site-data";
import { BroadcastClient } from "@/components/phase2/broadcast-client";

export const dynamic = "force-dynamic";

export default async function BroadcastPage() {
  const user = await requirePageAccess("/broadcast");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [foundation, schools, classrooms, students, bills, cfgRows, logs] =
    await Promise.all([
      getFoundationInfo(),
      getScopedSchools(user, activeScope),
      schoolId
        ? db.select().from(schema.classrooms).where(eq(schema.classrooms.schoolId, schoolId))
        : global
          ? db.select().from(schema.classrooms)
          : Promise.resolve([]),
      schoolId
        ? db
            .select({
              sp: schema.studentProfiles,
              name: schema.users.name,
            })
            .from(schema.studentProfiles)
            .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
            .where(eq(schema.studentProfiles.schoolId, schoolId))
        : global
          ? db
              .select({
                sp: schema.studentProfiles,
                name: schema.users.name,
              })
              .from(schema.studentProfiles)
              .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
          : Promise.resolve([]),
      schoolId
        ? db.select().from(schema.studentBills).where(eq(schema.studentBills.schoolId, schoolId))
        : global
          ? db.select().from(schema.studentBills)
          : Promise.resolve([]),
      db.select().from(schema.waGatewayConfigs).limit(1),
      schoolId
        ? db
            .select()
            .from(schema.waBroadcastLogs)
            .where(eq(schema.waBroadcastLogs.schoolId, schoolId))
            .orderBy(desc(schema.waBroadcastLogs.createdAt))
            .limit(15)
        : global
          ? db
              .select()
              .from(schema.waBroadcastLogs)
              .orderBy(desc(schema.waBroadcastLogs.createdAt))
              .limit(15)
          : Promise.resolve([]),
    ]);

  const cfg = cfgRows[0];
  const sampleRow = students.find((s) => s.sp.status === "AKTIF") ?? students[0];
  const sampleArrears = sampleRow
    ? bills
        .filter((b) => b.studentProfileId === sampleRow.sp.id && b.status !== "LUNAS")
        .reduce((acc, b) => acc + Math.max(0, b.amount - b.paidAmount), 0)
    : 0;

  return (
    <BroadcastClient
      foundationName={foundation.shortName}
      gatewayConnected={cfg?.isConnected ?? false}
      providerName={cfg?.providerName ?? "Belum Dikonfigurasi"}
      totalActiveStudents={students.filter((s) => s.sp.status === "AKTIF").length}
      totalClassrooms={classrooms.length}
      schools={schools}
      classrooms={classrooms}
      previewSample={{
        studentName: sampleRow?.name ?? "[Nama Siswa]",
        guardianName: sampleRow?.sp.guardianName ?? "[Nama Wali]",
        arrearsLabel: formatIdr(sampleArrears),
      }}
      logs={logs.map((l) => ({
        id: l.id,
        recipientName: l.recipientName,
        recipientPhone: l.recipientPhone,
        targetAudience: l.targetAudience,
        status: l.status,
        timeLabel: formatDateTime(l.createdAt),
      }))}
    />
  );
}
