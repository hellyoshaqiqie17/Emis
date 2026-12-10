import { and, asc, desc, eq, inArray, like } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "./phase1-queries";
import { getScopedRoster, getScopedSchoolRows } from "./phase3-queries";
import { resolveQuerySchoolId } from "./scope-guard";
import type { CurrentUser } from "./session";

export async function getLibraryData(
  user: CurrentUser,
  activeScope: number | null,
) {
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);
  const [schools, categories, racks, books, ebooks, loans, settings, users] =
    await Promise.all([
      getScopedSchools(user, activeScope),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.libraryCategories)
            .where(eq(schema.libraryCategories.schoolId, sid))
            .orderBy(asc(schema.libraryCategories.name)),
        () =>
          db
            .select()
            .from(schema.libraryCategories)
            .orderBy(asc(schema.libraryCategories.name)),
      ),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.libraryRacks)
            .where(eq(schema.libraryRacks.schoolId, sid))
            .orderBy(asc(schema.libraryRacks.code)),
        () =>
          db
            .select()
            .from(schema.libraryRacks)
            .orderBy(asc(schema.libraryRacks.code)),
      ),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.libraryBooks)
            .where(eq(schema.libraryBooks.schoolId, sid))
            .orderBy(asc(schema.libraryBooks.title)),
        () =>
          db
            .select()
            .from(schema.libraryBooks)
            .orderBy(asc(schema.libraryBooks.title)),
      ),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.libraryEbooks)
            .where(eq(schema.libraryEbooks.schoolId, sid))
            .orderBy(desc(schema.libraryEbooks.id)),
        () =>
          db
            .select()
            .from(schema.libraryEbooks)
            .orderBy(desc(schema.libraryEbooks.id)),
      ),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.libraryLoans)
            .where(eq(schema.libraryLoans.schoolId, sid))
            .orderBy(desc(schema.libraryLoans.id))
            .limit(500),
        () =>
          db
            .select()
            .from(schema.libraryLoans)
            .orderBy(desc(schema.libraryLoans.id))
            .limit(500),
      ),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.librarySettings)
            .where(eq(schema.librarySettings.schoolId, sid)),
        () => db.select().from(schema.librarySettings),
      ),
      schoolId
        ? db
            .select({
              id: schema.users.id,
              name: schema.users.name,
              role: schema.users.role,
              schoolId: schema.users.schoolId,
            })
            .from(schema.users)
            .where(
              and(
                eq(schema.users.schoolId, schoolId),
                eq(schema.users.isActive, true),
              ),
            )
            .orderBy(asc(schema.users.name))
            .limit(300)
        : global
          ? db
              .select({
                id: schema.users.id,
                name: schema.users.name,
                role: schema.users.role,
                schoolId: schema.users.schoolId,
              })
              .from(schema.users)
              .where(eq(schema.users.isActive, true))
              .orderBy(asc(schema.users.name))
              .limit(300)
          : Promise.resolve([]),
    ]);

  return {
    schools,
    categories,
    racks,
    books,
    ebooks,
    loans,
    settings,
    borrowerCandidates: users,
  };
}

export async function getAssetsData(
  user: CurrentUser,
  activeScope: number | null,
) {
  const [schools, categories, assets, loans] = await Promise.all([
    getScopedSchools(user, activeScope),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) =>
        db
          .select()
          .from(schema.assetCategories)
          .where(eq(schema.assetCategories.schoolId, sid))
          .orderBy(asc(schema.assetCategories.name)),
      () =>
        db
          .select()
          .from(schema.assetCategories)
          .orderBy(asc(schema.assetCategories.name)),
    ),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) =>
        db
          .select()
          .from(schema.assets)
          .where(eq(schema.assets.schoolId, sid))
          .orderBy(desc(schema.assets.id)),
      () => db.select().from(schema.assets).orderBy(desc(schema.assets.id)),
    ),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) =>
        db
          .select()
          .from(schema.assetLoans)
          .where(eq(schema.assetLoans.schoolId, sid))
          .orderBy(desc(schema.assetLoans.id))
          .limit(500),
      () =>
        db
          .select()
          .from(schema.assetLoans)
          .orderBy(desc(schema.assetLoans.id))
          .limit(500),
    ),
  ]);

  return { schools, categories, assets, loans };
}

export async function getBkData(
  user: CurrentUser,
  activeScope: number | null,
) {
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);
  const [{ schools, classrooms, studentRows }, rules, cases, users] =
    await Promise.all([
      getScopedRoster(user, activeScope),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.bkRules)
            .where(eq(schema.bkRules.schoolId, sid))
            .orderBy(asc(schema.bkRules.category), asc(schema.bkRules.points)),
        () =>
          db
            .select()
            .from(schema.bkRules)
            .orderBy(asc(schema.bkRules.category), asc(schema.bkRules.points)),
      ),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.bkCases)
            .where(eq(schema.bkCases.schoolId, sid))
            .orderBy(desc(schema.bkCases.id))
            .limit(500),
        () =>
          db
            .select()
            .from(schema.bkCases)
            .orderBy(desc(schema.bkCases.id))
            .limit(500),
      ),
      // Tenant-scoped recorder lookup (DEF-014)
      schoolId
        ? db
            .select({ id: schema.users.id, name: schema.users.name })
            .from(schema.users)
            .where(eq(schema.users.schoolId, schoolId))
            .orderBy(asc(schema.users.name))
        : global
          ? db
              .select({ id: schema.users.id, name: schema.users.name })
              .from(schema.users)
              .orderBy(asc(schema.users.name))
              .limit(500)
          : Promise.resolve([]),
    ]);

  return { schools, classrooms, studentRows, rules, cases, recorders: users };
}

export async function getEofficeData(
  user: CurrentUser,
  activeScope: number | null,
) {
  const [schools, categories, templates, letters, formatSettings] =
    await Promise.all([
      getScopedSchools(user, activeScope),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.letterCategories)
            .where(eq(schema.letterCategories.schoolId, sid))
            .orderBy(asc(schema.letterCategories.code)),
        () =>
          db
            .select()
            .from(schema.letterCategories)
            .orderBy(asc(schema.letterCategories.code)),
      ),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.letterTemplates)
            .where(eq(schema.letterTemplates.schoolId, sid))
            .orderBy(asc(schema.letterTemplates.name)),
        () =>
          db
            .select()
            .from(schema.letterTemplates)
            .orderBy(asc(schema.letterTemplates.name)),
      ),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.letters)
            .where(eq(schema.letters.schoolId, sid))
            .orderBy(desc(schema.letters.id))
            .limit(500),
        () =>
          db
            .select()
            .from(schema.letters)
            .orderBy(desc(schema.letters.id))
            .limit(500),
      ),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.letterFormatSettings)
            .where(eq(schema.letterFormatSettings.schoolId, sid)),
        () => db.select().from(schema.letterFormatSettings),
      ),
    ]);

  return { schools, categories, templates, letters, formatSettings };
}

export async function getHrPayrollData(
  user: CurrentUser,
  activeScope: number | null,
  reqMonth?: number,
  reqYear?: number,
) {
  const now = new Date();
  const periodMonth =
    reqMonth && reqMonth >= 1 && reqMonth <= 12
      ? reqMonth
      : now.getMonth() + 1;
  const periodYear =
    reqYear && reqYear >= 2020 && reqYear <= 2100 ? reqYear : now.getFullYear();
  const monthPrefix = `${periodYear}-${String(periodMonth).padStart(2, "0")}-%`;

  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [
    schools,
    salarySettings,
    payrolls,
    staffRows,
    teachingAssignments,
  ] = await Promise.all([
    getScopedSchools(user, activeScope),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) =>
        db
          .select()
          .from(schema.hrSalarySettings)
          .where(eq(schema.hrSalarySettings.schoolId, sid))
          .orderBy(asc(schema.hrSalarySettings.id)),
      () =>
        db
          .select()
          .from(schema.hrSalarySettings)
          .orderBy(asc(schema.hrSalarySettings.id)),
    ),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) =>
        db
          .select()
          .from(schema.hrPayrolls)
          .where(
            and(
              eq(schema.hrPayrolls.schoolId, sid),
              eq(schema.hrPayrolls.periodMonth, periodMonth),
              eq(schema.hrPayrolls.periodYear, periodYear),
            ),
          )
          .orderBy(asc(schema.hrPayrolls.id)),
      () =>
        db
          .select()
          .from(schema.hrPayrolls)
          .where(
            and(
              eq(schema.hrPayrolls.periodMonth, periodMonth),
              eq(schema.hrPayrolls.periodYear, periodYear),
            ),
          )
          .orderBy(asc(schema.hrPayrolls.id)),
    ),
    schoolId
      ? db
          .select({
            staffProfileId: schema.staffProfiles.id,
            userId: schema.staffProfiles.userId,
            schoolId: schema.staffProfiles.schoolId,
            nip: schema.staffProfiles.nip,
            positionTitle: schema.staffProfiles.positionTitle,
            employmentStatus: schema.staffProfiles.employmentStatus,
            name: schema.users.name,
            role: schema.users.role,
          })
          .from(schema.staffProfiles)
          .innerJoin(
            schema.users,
            eq(schema.staffProfiles.userId, schema.users.id),
          )
          .where(eq(schema.staffProfiles.schoolId, schoolId))
          .orderBy(asc(schema.users.name))
      : global
        ? db
            .select({
              staffProfileId: schema.staffProfiles.id,
              userId: schema.staffProfiles.userId,
              schoolId: schema.staffProfiles.schoolId,
              nip: schema.staffProfiles.nip,
              positionTitle: schema.staffProfiles.positionTitle,
              employmentStatus: schema.staffProfiles.employmentStatus,
              name: schema.users.name,
              role: schema.users.role,
            })
            .from(schema.staffProfiles)
            .innerJoin(
              schema.users,
              eq(schema.staffProfiles.userId, schema.users.id),
            )
            .orderBy(asc(schema.users.name))
        : Promise.resolve([]),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) =>
        db
          .select()
          .from(schema.teachingAssignments)
          .where(eq(schema.teachingAssignments.schoolId, sid)),
      () => db.select().from(schema.teachingAssignments),
    ),
  ]);

  // Fetch attendance rows ONLY for staff userIds instead of scanning 20,000+ student attendances
  const staffUserIds = staffRows.map((s) => s.userId);
  const attendances =
    staffUserIds.length > 0
      ? await getScopedSchoolRows(
          user,
          activeScope,
          (sid) =>
            db
              .select({
                userId: schema.attendances.userId,
                schoolId: schema.attendances.schoolId,
                status: schema.attendances.status,
                date: schema.attendances.date,
              })
              .from(schema.attendances)
              .where(
                and(
                  eq(schema.attendances.schoolId, sid),
                  inArray(schema.attendances.userId, staffUserIds),
                  like(schema.attendances.date, monthPrefix),
                ),
              ),
          () =>
            db
              .select({
                userId: schema.attendances.userId,
                schoolId: schema.attendances.schoolId,
                status: schema.attendances.status,
                date: schema.attendances.date,
              })
              .from(schema.attendances)
              .where(
                and(
                  inArray(schema.attendances.userId, staffUserIds),
                  like(schema.attendances.date, monthPrefix),
                ),
              ),
        )
      : [];

  return {
    periodMonth,
    periodYear,
    schools,
    salarySettings,
    payrolls,
    staffRows,
    teachingAssignments,
    attendances,
  };
}
