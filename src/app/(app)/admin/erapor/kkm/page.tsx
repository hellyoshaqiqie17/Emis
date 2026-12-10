import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { canAccess, homeForActor } from "@/lib/nav";
import { getScopedSchools } from "@/lib/phase1-queries";
import { getScopedSchoolRows } from "@/lib/phase3-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import {
  EraporKkmClient,
  type KkmRow,
} from "@/components/phase3/erapor-kkm-client";

export const dynamic = "force-dynamic";

export default async function EraporKkmPage() {
  const user = await requireUser();
  if (!canAccess(user, "/admin/erapor/kkm")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);

  const [schools, subjects, kkms] = await Promise.all([
    getScopedSchools(user, activeScope),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) => db.select().from(schema.subjects).where(eq(schema.subjects.schoolId, sid)).orderBy(asc(schema.subjects.name)),
      () => db.select().from(schema.subjects).orderBy(asc(schema.subjects.name)),
    ),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) => db.select().from(schema.eraporKkms).where(eq(schema.eraporKkms.schoolId, sid)).orderBy(asc(schema.eraporKkms.id)),
      () => db.select().from(schema.eraporKkms).orderBy(asc(schema.eraporKkms.id)),
    ),
  ]);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const rows: KkmRow[] = kkms.map((k) => {
    const sub = subjectMap.get(k.subjectId);
    return {
      ...k,
      subjectName: sub?.name ?? "-",
      subjectCode: sub?.code ?? "-",
    };
  });

  return <EraporKkmClient schools={schools} subjects={subjects} kkms={rows} />;
}
