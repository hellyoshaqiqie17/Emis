import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { formatDateTime } from "@/lib/format";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  TabunganClient,
  type SavingsStudentRow,
  type SavingsTxRow,
} from "@/components/phase2/tabungan-client";

export const dynamic = "force-dynamic";

export default async function TabunganPage() {
  const user = await requirePageAccess("/pesantren/tabungan");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, classrooms, studentRows, txRows] = await Promise.all([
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
          .orderBy(asc(schema.users.name))
      : global
        ? db
            .select({
              sp: schema.studentProfiles,
              name: schema.users.name,
            })
            .from(schema.studentProfiles)
            .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
            .orderBy(asc(schema.users.name))
        : Promise.resolve([]),
    schoolId
      ? db
          .select()
          .from(schema.savingsTransactions)
          .where(eq(schema.savingsTransactions.schoolId, schoolId))
          .orderBy(desc(schema.savingsTransactions.createdAt))
          .limit(12)
      : global
        ? db
            .select()
            .from(schema.savingsTransactions)
            .orderBy(desc(schema.savingsTransactions.createdAt))
            .limit(12)
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const classMap = new Map(classrooms.map((c) => [c.id, c.name]));
  const studentNameMap = new Map(studentRows.map((r) => [r.sp.id, r.name]));

  const students: SavingsStudentRow[] = studentRows.map((r) => ({
    profileId: r.sp.id,
    name: r.name,
    nis: r.sp.nis,
    schoolName: schoolMap.get(r.sp.schoolId) ?? "—",
    classroomName: r.sp.classroomId ? (classMap.get(r.sp.classroomId) ?? null) : null,
    savingsBalance: r.sp.savingsBalance,
  }));

  const transactions: SavingsTxRow[] = txRows.map((t) => ({
    id: t.id,
    studentName: studentNameMap.get(t.studentProfileId) ?? "Siswa",
    type: t.type,
    amount: t.amount,
    balanceAfter: t.balanceAfter,
    notes: t.notes,
    timeLabel: formatDateTime(t.createdAt),
  }));

  return <TabunganClient students={students} transactions={transactions} />;
}
