import { asc, desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { formatDateTime } from "@/lib/format";
import { canAccess, homeForActor } from "@/lib/nav";
import { getScopedSchools } from "@/lib/phase1-queries";
import { getScopedSchoolRows } from "@/lib/phase3-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import {
  CanteenManageClient,
  type ProductRow,
  type SaleSummaryRow,
  type StandRow,
} from "@/components/phase4/canteen-manage-client";

export const dynamic = "force-dynamic";

export default async function ManajemenKantinPage() {
  const user = await requireUser();
  if (!canAccess(user, "/keuangan/manajemen-kantin")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);

  const [schools, stands, products, sales] = await Promise.all([
    getScopedSchools(user, activeScope),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) => db.select().from(schema.canteenStands).where(eq(schema.canteenStands.schoolId, sid)).orderBy(asc(schema.canteenStands.id)),
      () => db.select().from(schema.canteenStands).orderBy(asc(schema.canteenStands.id)),
    ),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) => db.select().from(schema.canteenProducts).where(eq(schema.canteenProducts.schoolId, sid)).orderBy(asc(schema.canteenProducts.id)),
      () => db.select().from(schema.canteenProducts).orderBy(asc(schema.canteenProducts.id)),
    ),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) => db.select().from(schema.canteenSales).where(eq(schema.canteenSales.schoolId, sid)).orderBy(desc(schema.canteenSales.id)).limit(30),
      () => db.select().from(schema.canteenSales).orderBy(desc(schema.canteenSales.id)).limit(30),
    ),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const standMap = new Map(stands.map((st) => [st.id, st.name]));

  const standRows: StandRow[] = stands.map((st) => ({
    ...st,
    schoolName: schoolMap.get(st.schoolId) ?? "-",
  }));

  const prodRows: ProductRow[] = products.map((p) => ({
    ...p,
    standName: standMap.get(p.standId) ?? "-",
    schoolName: schoolMap.get(p.schoolId) ?? "-",
  }));

  const saleRows: SaleSummaryRow[] = sales.map((s) => ({
    id: s.id,
    receiptNo: s.receiptNo,
    standName: standMap.get(s.standId) ?? "-",
    buyerName: s.buyerName,
    paymentMethod: s.paymentMethod,
    totalAmount: s.totalAmount,
    commissionAmount: s.commissionAmount,
    netStandAmount: s.netStandAmount,
    soldAtLabel: formatDateTime(s.soldAt),
  }));

  return (
    <CanteenManageClient
      schools={schools}
      stands={standRows}
      products={prodRows}
      sales={saleRows}
    />
  );
}
