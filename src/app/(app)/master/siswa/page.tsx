import Link from "next/link";
import { and, asc, eq, ilike, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "@/lib/phase1-queries";
import { resolveQuerySchoolId } from "@/lib/scope-guard";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import {
  StudentsClient,
  type StudentRow,
} from "@/components/phase1/students-client";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 100;

export default async function MasterSiswaPage({
  searchParams,
}: {
  searchParams?: Promise<{ page?: string; q?: string }>;
}) {
  const user = await requirePageAccess("/master/siswa");
  const activeScope = await getActiveSchoolScope(user);
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const sp = searchParams ? await searchParams : {};
  const rawPage = Number.parseInt(sp.page ?? "1", 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const offset = (page - 1) * PAGE_SIZE;

  const canQuery = Boolean(schoolId || global);
  const conditions = [];
  if (schoolId) {
    conditions.push(eq(schema.studentProfiles.schoolId, schoolId));
  }
  if (q) {
    const pattern = `%${q}%`;
    conditions.push(
      or(
        ilike(schema.users.name, pattern),
        ilike(schema.studentProfiles.nis, pattern),
        ilike(schema.studentProfiles.nisn, pattern),
      ),
    );
  }
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [schools, classrooms, countRows, rows] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db.select().from(schema.classrooms).where(eq(schema.classrooms.schoolId, schoolId))
      : global
        ? db.select().from(schema.classrooms)
        : Promise.resolve([]),
    canQuery
      ? db
          .select({ count: sql<number>`count(*)::int` })
          .from(schema.studentProfiles)
          .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
          .where(whereClause)
      : Promise.resolve([{ count: 0 }]),
    canQuery
      ? db
          .select({
            profile: schema.studentProfiles,
            name: schema.users.name,
            username: schema.users.username,
            rfid: schema.users.rfid,
          })
          .from(schema.studentProfiles)
          .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
          .where(whereClause)
          .orderBy(asc(schema.studentProfiles.id))
          .limit(PAGE_SIZE)
          .offset(offset)
      : Promise.resolve([]),
  ]);

  const totalCount = Number(countRows[0]?.count ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const startIdx = totalCount === 0 ? 0 : offset + 1;
  const endIdx = Math.min(offset + rows.length, totalCount);

  const schoolMap = new Map(schools.map((s) => [s.id, s.name]));
  const classMap = new Map(classrooms.map((c) => [c.id, c.name]));

  const items: StudentRow[] = rows.map((r) => ({
    ...r.profile,
    name: r.name,
    username: r.username,
    rfid: r.rfid,
    schoolName: schoolMap.get(r.profile.schoolId) ?? "—",
    classroomName: r.profile.classroomId
      ? (classMap.get(r.profile.classroomId) ?? null)
      : null,
  }));

  const buildPageHref = (targetPage: number) => {
    const params = new URLSearchParams();
    if (targetPage > 1) params.set("page", String(targetPage));
    if (q) params.set("q", q);
    const qs = params.toString();
    return qs ? `/master/siswa?${qs}` : "/master/siswa";
  };

  return (
    <div className="space-y-4">
      <StudentsClient items={items} schools={schools} classrooms={classrooms} />
      {totalCount > PAGE_SIZE ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card px-4 py-3 text-xs ag-card-shadow">
          <div className="text-muted-foreground tabular-nums">
            Menampilkan <span className="font-semibold text-foreground">{startIdx}–{endIdx}</span> dari{" "}
            <span className="font-semibold text-foreground">{totalCount.toLocaleString("id-ID")}</span> siswa
            {" · "}Halaman <span className="font-semibold text-foreground">{page}</span> / {totalPages}
          </div>
          <div className="flex items-center gap-2">
            {page > 1 ? (
              <Link
                href={buildPageHref(page - 1)}
                className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 font-medium text-foreground transition hover:bg-muted"
              >
                Sebelumnya
              </Link>
            ) : (
              <span className="inline-flex h-8 items-center rounded-lg border border-border/50 px-3 text-muted-foreground/60">
                Sebelumnya
              </span>
            )}
            {page < totalPages ? (
              <Link
                href={buildPageHref(page + 1)}
                className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 font-medium text-foreground transition hover:bg-muted"
              >
                Berikutnya
              </Link>
            ) : (
              <span className="inline-flex h-8 items-center rounded-lg border border-border/50 px-3 text-muted-foreground/60">
                Berikutnya
              </span>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
