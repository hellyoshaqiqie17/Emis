import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { getRevenueCoaOptions } from "@/lib/site-data";
import {
  PosBiayaClient,
  type FeeCategoryRow,
} from "@/components/phase2/pos-biaya-client";

export const dynamic = "force-dynamic";

export default async function PosBiayaPage() {
  const user = await requirePageAccess("/keuangan/pos-biaya");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [schools, rows, coaRows] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db
          .select()
          .from(schema.feeCategories)
          .where(eq(schema.feeCategories.schoolId, schoolId))
          .orderBy(asc(schema.feeCategories.id))
      : global
        ? db
            .select()
            .from(schema.feeCategories)
            .orderBy(asc(schema.feeCategories.schoolId), asc(schema.feeCategories.id))
        : Promise.resolve([]),
    getRevenueCoaOptions(),
  ]);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const items: FeeCategoryRow[] = rows.map((r) => ({
    ...r,
    schoolName: schoolMap.get(r.schoolId) ?? "—",
  }));

  const coaOptions = coaRows.map((c) => ({
    code: c.code,
    label: `${c.code} · ${c.name}`,
  }));

  return <PosBiayaClient items={items} schools={schools} coaOptions={coaOptions} />;
}
