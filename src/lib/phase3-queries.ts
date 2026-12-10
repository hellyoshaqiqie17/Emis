import { asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools } from "./phase1-queries";
import { resolveQuerySchoolId } from "./scope-guard";
import type { CurrentUser } from "./session";

export async function getScopedSchoolRows<T>(
  user: CurrentUser,
  activeScope: number | null,
  queryBySchool: (schoolId: number) => Promise<T[]>,
  queryAll: () => Promise<T[]>,
): Promise<T[]> {
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);
  if (schoolId) return queryBySchool(schoolId);
  if (global) return queryAll();
  return [];
}

export async function getScopedRoster(user: CurrentUser, activeScope: number | null) {
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);
  const [schools, classrooms, studentRows] = await Promise.all([
    getScopedSchools(user, activeScope),
    schoolId
      ? db
          .select()
          .from(schema.classrooms)
          .where(eq(schema.classrooms.schoolId, schoolId))
          .orderBy(asc(schema.classrooms.gradeLevel), asc(schema.classrooms.name))
      : global
        ? db
            .select()
            .from(schema.classrooms)
            .orderBy(asc(schema.classrooms.schoolId), asc(schema.classrooms.name))
        : Promise.resolve([]),
    schoolId
      ? db
          .select({
            profileId: schema.studentProfiles.id,
            userId: schema.studentProfiles.userId,
            schoolId: schema.studentProfiles.schoolId,
            classroomId: schema.studentProfiles.classroomId,
            nis: schema.studentProfiles.nis,
            nisn: schema.studentProfiles.nisn,
            status: schema.studentProfiles.status,
            name: schema.users.name,
            gender: schema.studentProfiles.gender,
          })
          .from(schema.studentProfiles)
          .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
          .where(eq(schema.studentProfiles.schoolId, schoolId))
          .orderBy(asc(schema.users.name))
          .limit(1000)
      : global
        ? db
            .select({
              profileId: schema.studentProfiles.id,
              userId: schema.studentProfiles.userId,
              schoolId: schema.studentProfiles.schoolId,
              classroomId: schema.studentProfiles.classroomId,
              nis: schema.studentProfiles.nis,
              nisn: schema.studentProfiles.nisn,
              status: schema.studentProfiles.status,
              name: schema.users.name,
              gender: schema.studentProfiles.gender,
            })
            .from(schema.studentProfiles)
            .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
            .orderBy(asc(schema.users.name))
            .limit(1000)
        : Promise.resolve([]),
  ]);

  return { schools, classrooms, studentRows };
}

export async function getScopedCbtBase(user: CurrentUser, activeScope: number | null) {
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);
  const [schools, subjects, classrooms, banks, exams, users] = await Promise.all([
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
      (sid) => db.select().from(schema.classrooms).where(eq(schema.classrooms.schoolId, sid)).orderBy(asc(schema.classrooms.name)),
      () => db.select().from(schema.classrooms).orderBy(asc(schema.classrooms.name)),
    ),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) => db.select().from(schema.cbtQuestionBanks).where(eq(schema.cbtQuestionBanks.schoolId, sid)).orderBy(desc(schema.cbtQuestionBanks.id)),
      () => db.select().from(schema.cbtQuestionBanks).orderBy(desc(schema.cbtQuestionBanks.id)),
    ),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) => db.select().from(schema.cbtExams).where(eq(schema.cbtExams.schoolId, sid)).orderBy(desc(schema.cbtExams.id)),
      () => db.select().from(schema.cbtExams).orderBy(desc(schema.cbtExams.id)),
    ),
    schoolId
      ? db.select({ id: schema.users.id, name: schema.users.name, role: schema.users.role, schoolId: schema.users.schoolId }).from(schema.users).where(eq(schema.users.schoolId, schoolId)).orderBy(asc(schema.users.name)).limit(300)
      : global
        ? db.select({ id: schema.users.id, name: schema.users.name, role: schema.users.role, schoolId: schema.users.schoolId }).from(schema.users).orderBy(asc(schema.users.name)).limit(300)
        : Promise.resolve([]),
  ]);

  const bankIds = banks.map((b) => b.id);
  const examIds = exams.map((e) => e.id);
  const [questions, attempts] = await Promise.all([
    bankIds.length > 0
      ? db
          .select()
          .from(schema.cbtQuestions)
          .where(inArray(schema.cbtQuestions.bankId, bankIds))
          .orderBy(asc(schema.cbtQuestions.sortOrder), asc(schema.cbtQuestions.id))
          .limit(500)
      : Promise.resolve([]),
    examIds.length > 0
      ? db
          .select()
          .from(schema.cbtAttempts)
          .where(inArray(schema.cbtAttempts.examId, examIds))
          .orderBy(desc(schema.cbtAttempts.id))
          .limit(500)
      : Promise.resolve([]),
  ]);

  // Ensure every user referenced by CBT attempts is present in users even on >300-user schools
  const knownUserIds = new Set(users.map((u) => u.id));
  const missingAttemptUserIds = Array.from(
    new Set(
      attempts
        .map((a) => a.studentUserId)
        .filter((uid) => !knownUserIds.has(uid)),
    ),
  );
  const extraUsers =
    missingAttemptUserIds.length > 0
      ? await db
          .select({
            id: schema.users.id,
            name: schema.users.name,
            role: schema.users.role,
            schoolId: schema.users.schoolId,
          })
          .from(schema.users)
          .where(inArray(schema.users.id, missingAttemptUserIds))
      : [];

  return {
    schools,
    subjects,
    classrooms,
    banks,
    exams,
    questions,
    attempts,
    users: [...users, ...extraUsers],
  };
}
