import { and, asc, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { formatDateTime } from "@/lib/format";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { getFoundationInfo } from "@/lib/site-data";
import { KasirClient, type KasirStudent } from "@/components/phase2/kasir-client";

export const dynamic = "force-dynamic";

const INITIAL_STUDENT_LIMIT = 150;

export default async function KasirPembayaranPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  const user = await requirePageAccess("/keuangan/pembayaran");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const sp = searchParams ? await searchParams : {};
  const q = (sp.q ?? "").trim().slice(0, 100);
  const canQuery = Boolean(schoolId || global);

  const studentConds = [];
  if (schoolId) studentConds.push(eq(schema.studentProfiles.schoolId, schoolId));
  if (q) {
    const pattern = `%${q}%`;
    studentConds.push(
      or(
        ilike(schema.users.name, pattern),
        ilike(schema.studentProfiles.nis, pattern),
        ilike(schema.users.rfid, pattern),
      ),
    );
  }
  const studentWhere = studentConds.length > 0 ? and(...studentConds) : undefined;

  const [foundation, schools, classrooms, studentRows, txRows] = await Promise.all([
    getFoundationInfo(),
    getScopedSchools(user, activeScope),
    schoolId
      ? db.select().from(schema.classrooms).where(eq(schema.classrooms.schoolId, schoolId))
      : global
        ? db.select().from(schema.classrooms)
        : Promise.resolve([]),
    canQuery
      ? db
          .select({
            sp: schema.studentProfiles,
            name: schema.users.name,
            rfid: schema.users.rfid,
          })
          .from(schema.studentProfiles)
          .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
          .where(studentWhere)
          .orderBy(asc(schema.users.name))
          .limit(INITIAL_STUDENT_LIMIT)
      : Promise.resolve([]),
    canQuery
      ? db
          .select({
            id: schema.paymentTransactions.id,
            receiptNo: schema.paymentTransactions.receiptNo,
            amountPaid: schema.paymentTransactions.amountPaid,
            method: schema.paymentTransactions.method,
            paidAt: schema.paymentTransactions.paidAt,
            studentName: schema.users.name,
          })
          .from(schema.paymentTransactions)
          .leftJoin(
            schema.studentProfiles,
            eq(schema.paymentTransactions.studentProfileId, schema.studentProfiles.id),
          )
          .leftJoin(
            schema.users,
            eq(schema.studentProfiles.userId, schema.users.id),
          )
          .where(schoolId ? eq(schema.paymentTransactions.schoolId, schoolId) : undefined)
          .orderBy(desc(schema.paymentTransactions.paidAt))
          .limit(15)
      : Promise.resolve([]),
  ]);

  const studentIds = studentRows.map((r) => r.sp.id);
  const billRows =
    studentIds.length > 0
      ? await db
          .select()
          .from(schema.studentBills)
          .where(inArray(schema.studentBills.studentProfileId, studentIds))
          .orderBy(asc(schema.studentBills.id))
      : [];

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const classMap = new Map(classrooms.map((c) => [c.id, c.name]));
  // Group bills once in O(N + M) instead of nested O(N * M) filter per student (DEF-027)
  type StudentBillRow = typeof schema.studentBills.$inferSelect;
  const billsByStudent = new Map<number, StudentBillRow[]>();
  for (const bill of billRows) {
    const list = billsByStudent.get(bill.studentProfileId);
    if (list) {
      list.push(bill);
    } else {
      billsByStudent.set(bill.studentProfileId, [bill]);
    }
  }

  const students: KasirStudent[] = studentRows.map((r) => ({
    profileId: r.sp.id,
    name: r.name,
    nis: r.sp.nis,
    rfid: r.rfid,
    schoolName: schoolMap.get(r.sp.schoolId) ?? "-",
    classroomName: r.sp.classroomId ? (classMap.get(r.sp.classroomId) ?? null) : null,
    savingsBalance: r.sp.savingsBalance,
    bills: billsByStudent.get(r.sp.id) ?? [],
  }));

  const recentPayments = txRows.map((t) => ({
    id: t.id,
    receiptNo: t.receiptNo,
    studentName: t.studentName ?? "Siswa",
    amountPaid: t.amountPaid,
    method: t.method,
    paidAtLabel: formatDateTime(t.paidAt),
  }));

  return (
    <KasirClient
      students={students}
      recentPayments={recentPayments}
      foundationName={foundation.name}
    />
  );
}
