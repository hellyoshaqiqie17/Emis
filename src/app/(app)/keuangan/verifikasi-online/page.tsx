import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { formatDateTime } from "@/lib/format";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  VerifikasiClient,
  type UnpaidBillOption,
  type VerificationRow,
} from "@/components/phase2/verifikasi-client";

export const dynamic = "force-dynamic";

export default async function VerifikasiOnlinePage() {
  const user = await requirePageAccess("/keuangan/verifikasi-online");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, classrooms, studentRows, bills, verifs] = await Promise.all([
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
    schoolId
      ? db
          .select()
          .from(schema.onlinePaymentVerifications)
          .where(eq(schema.onlinePaymentVerifications.schoolId, schoolId))
          .orderBy(desc(schema.onlinePaymentVerifications.createdAt))
      : global
        ? db
            .select()
            .from(schema.onlinePaymentVerifications)
            .orderBy(desc(schema.onlinePaymentVerifications.createdAt))
        : Promise.resolve([]),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const classMap = new Map(classrooms.map((c) => [c.id, c.name]));
  const studentMap = new Map(studentRows.map((s) => [s.sp.id, s]));
  const billMap = new Map(bills.map((b) => [b.id, b]));

  const items: VerificationRow[] = verifs.map((v) => {
    const st = studentMap.get(v.studentProfileId);
    const clsName = st?.sp.classroomId ? classMap.get(st.sp.classroomId) : null;
    const b = billMap.get(v.billId);
    return {
      id: v.id,
      uploadedAtLabel: formatDateTime(v.createdAt),
      studentName: st?.name ?? "Siswa",
      classroomLabel: `${clsName ?? "—"} · ${schoolMap.get(v.schoolId) ?? "—"}`,
      billTitle: b?.title ?? "Tagihan",
      transferAmount: v.transferAmount,
      bankName: v.bankName,
      senderName: v.senderName,
      proofRef: v.proofRef,
      status: v.status,
      rejectionNote: v.rejectionNote,
    };
  });

  const unpaidBills: UnpaidBillOption[] = bills
    .filter((b) => b.status !== "LUNAS")
    .map((b) => {
      const st = studentMap.get(b.studentProfileId);
      return {
        id: b.id,
        label: `${st?.name ?? "Siswa"} — ${b.title}`,
        remaining: Math.max(0, b.amount - b.paidAmount),
      };
    });

  return <VerifikasiClient items={items} unpaidBills={unpaidBills} />;
}
