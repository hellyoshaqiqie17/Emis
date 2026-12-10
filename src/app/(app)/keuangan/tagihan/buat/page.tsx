import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  GenerateBillsClient,
  type BillTableRow,
} from "@/components/phase2/generate-bills-client";

export const dynamic = "force-dynamic";

export default async function BuatTagihanPage() {
  const user = await requirePageAccess("/keuangan/tagihan/buat");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, fees, classrooms, studentRows, billRows] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db.select().from(schema.feeCategories).where(eq(schema.feeCategories.schoolId, schoolId))
      : global
        ? db.select().from(schema.feeCategories)
        : Promise.resolve([]),
    schoolId
      ? db.select().from(schema.classrooms).where(eq(schema.classrooms.schoolId, schoolId))
      : global
        ? db.select().from(schema.classrooms)
        : Promise.resolve([]),
    schoolId
      ? db
          .select({
            id: schema.studentProfiles.id,
            name: schema.users.name,
            nis: schema.studentProfiles.nis,
            schoolId: schema.studentProfiles.schoolId,
            status: schema.studentProfiles.status,
          })
          .from(schema.studentProfiles)
          .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
          .where(eq(schema.studentProfiles.schoolId, schoolId))
          .orderBy(asc(schema.users.name))
      : global
        ? db
            .select({
              id: schema.studentProfiles.id,
              name: schema.users.name,
              nis: schema.studentProfiles.nis,
              schoolId: schema.studentProfiles.schoolId,
              status: schema.studentProfiles.status,
            })
            .from(schema.studentProfiles)
            .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
            .orderBy(asc(schema.users.name))
        : Promise.resolve([]),
    schoolId
      ? db
          .select()
          .from(schema.studentBills)
          .where(eq(schema.studentBills.schoolId, schoolId))
          .orderBy(desc(schema.studentBills.id))
          .limit(30)
      : global
        ? db
            .select()
            .from(schema.studentBills)
            .orderBy(desc(schema.studentBills.id))
            .limit(30)
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const studentMap = new Map(studentRows.map((s) => [s.id, s]));

  const recentBills: BillTableRow[] = billRows.map((b) => {
    const st = studentMap.get(b.studentProfileId);
    return {
      id: b.id,
      studentName: st?.name ?? "Siswa",
      nis: st?.nis ?? "—",
      schoolName: schoolMap.get(b.schoolId) ?? "—",
      title: b.title,
      amount: b.amount,
      paidAmount: b.paidAmount,
      dueDate: b.dueDate,
      status: b.status,
    };
  });

  return (
    <GenerateBillsClient
      schools={schools}
      feeCategories={fees}
      classrooms={classrooms}
      students={studentRows.filter((s) => s.status === "AKTIF")}
      recentBills={recentBills}
    />
  );
}
