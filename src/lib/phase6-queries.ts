import { and, asc, count, desc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { getScopedSchools, getScopedTeachers } from "./phase1-queries";
import { getScopedRoster, getScopedSchoolRows } from "./phase3-queries";
import { isGlobalRole } from "./roles";
import { resolveQuerySchoolId } from "./scope-guard";
import type { CurrentUser } from "./session";
import { getFoundationInfo } from "./site-data";
import { sanitizeStudentExamResult } from "./student-portal-helpers";

export async function getPpdbAdminData(
  user: CurrentUser,
  activeScope: number | null,
) {
  const [schools, waves, settings, applicants, selectionExams, cbtExams] =
    await Promise.all([
      getScopedSchools(user, activeScope),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.ppdbWaves)
            .where(eq(schema.ppdbWaves.schoolId, sid))
            .orderBy(desc(schema.ppdbWaves.id)),
        () => db.select().from(schema.ppdbWaves).orderBy(desc(schema.ppdbWaves.id)),
      ),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.ppdbSettings)
            .where(eq(schema.ppdbSettings.schoolId, sid)),
        () => db.select().from(schema.ppdbSettings),
      ),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.ppdbApplicants)
            .where(eq(schema.ppdbApplicants.schoolId, sid))
            .orderBy(desc(schema.ppdbApplicants.id))
            .limit(500),
        () =>
          db
            .select()
            .from(schema.ppdbApplicants)
            .orderBy(desc(schema.ppdbApplicants.id))
            .limit(500),
      ),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.ppdbSelectionExams)
            .where(eq(schema.ppdbSelectionExams.schoolId, sid))
            .orderBy(desc(schema.ppdbSelectionExams.id)),
        () =>
          db
            .select()
            .from(schema.ppdbSelectionExams)
            .orderBy(desc(schema.ppdbSelectionExams.id)),
      ),
      getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.cbtExams)
            .where(eq(schema.cbtExams.schoolId, sid))
            .orderBy(desc(schema.cbtExams.id)),
        () => db.select().from(schema.cbtExams).orderBy(desc(schema.cbtExams.id)),
      ),
    ]);

  return { schools, waves, settings, applicants, selectionExams, cbtExams };
}

export async function getCmsAdminData(
  user: CurrentUser,
  activeScope: number | null,
) {
  const { global, schoolId } = resolveQuerySchoolId(user, activeScope);

  const [
    foundation,
    schools,
    sliders,
    programs,
    posts,
    pages,
    teams,
    madingSubmissions,
  ] = await Promise.all([
    getFoundationInfo(),
    getScopedSchools(user, activeScope),
    global && !schoolId
      ? db
          .select()
          .from(schema.cmsSliders)
          .orderBy(asc(schema.cmsSliders.sortOrder), desc(schema.cmsSliders.id))
      : schoolId
        ? db
            .select()
            .from(schema.cmsSliders)
            .where(
              or(
                eq(schema.cmsSliders.schoolId, schoolId),
                isNull(schema.cmsSliders.schoolId),
              ),
            )
            .orderBy(asc(schema.cmsSliders.sortOrder), desc(schema.cmsSliders.id))
        : Promise.resolve([]),
    global && !schoolId
      ? db
          .select()
          .from(schema.cmsPrograms)
          .orderBy(asc(schema.cmsPrograms.sortOrder), desc(schema.cmsPrograms.id))
      : schoolId
        ? db
            .select()
            .from(schema.cmsPrograms)
            .where(
              or(
                eq(schema.cmsPrograms.schoolId, schoolId),
                isNull(schema.cmsPrograms.schoolId),
              ),
            )
            .orderBy(asc(schema.cmsPrograms.sortOrder), desc(schema.cmsPrograms.id))
        : Promise.resolve([]),
    global && !schoolId
      ? db
          .select()
          .from(schema.publicPosts)
          .orderBy(desc(schema.publicPosts.publishedDate), desc(schema.publicPosts.id))
          .limit(200)
      : schoolId
        ? db
            .select()
            .from(schema.publicPosts)
            .where(
              or(
                eq(schema.publicPosts.schoolId, schoolId),
                isNull(schema.publicPosts.schoolId),
              ),
            )
            .orderBy(desc(schema.publicPosts.publishedDate), desc(schema.publicPosts.id))
            .limit(200)
        : Promise.resolve([]),
    db
      .select()
      .from(schema.cmsPages)
      .orderBy(asc(schema.cmsPages.sortOrder), asc(schema.cmsPages.id)),
    global && !schoolId
      ? db
          .select()
          .from(schema.cmsTeams)
          .orderBy(asc(schema.cmsTeams.sortOrder), asc(schema.cmsTeams.id))
      : schoolId
        ? db
            .select()
            .from(schema.cmsTeams)
            .where(
              or(
                eq(schema.cmsTeams.schoolId, schoolId),
                isNull(schema.cmsTeams.schoolId),
              ),
            )
            .orderBy(asc(schema.cmsTeams.sortOrder), asc(schema.cmsTeams.id))
        : Promise.resolve([]),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) =>
        db
          .select()
          .from(schema.madingSubmissions)
          .where(eq(schema.madingSubmissions.schoolId, sid))
          .orderBy(desc(schema.madingSubmissions.id))
          .limit(200),
      () =>
        db
          .select()
          .from(schema.madingSubmissions)
          .orderBy(desc(schema.madingSubmissions.id))
          .limit(200),
    ),
  ]);

  const filterUnitOrFoundation = <T extends { schoolId: number | null }>(rows: T[]) =>
    schoolId ? rows.filter((r) => r.schoolId === null || r.schoolId === schoolId) : rows;

  return {
    foundation,
    schools,
    sliders: filterUnitOrFoundation(sliders),
    programs: filterUnitOrFoundation(programs),
    posts: filterUnitOrFoundation(posts),
    pages,
    teams: filterUnitOrFoundation(teams),
    madingSubmissions,
  };
}

export async function getTeacherPortalData(
  user: CurrentUser,
  activeScope: number | null,
) {
  const isTeacherOnly =
    user.role === "GURU" || user.role === "USTADZ" || user.role === "WALI_KELAS";

  const [
    { schools, classrooms, studentRows },
    subjects,
    schedules,
    materials,
    exams,
    teachers,
  ] = await Promise.all([
    getScopedRoster(user, activeScope),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) =>
        db
          .select()
          .from(schema.subjects)
          .where(eq(schema.subjects.schoolId, sid))
          .orderBy(asc(schema.subjects.name)),
      () => db.select().from(schema.subjects).orderBy(asc(schema.subjects.name)),
    ),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) =>
        db
          .select()
          .from(schema.schedules)
          .where(eq(schema.schedules.schoolId, sid))
          .orderBy(asc(schema.schedules.dayOfWeek), asc(schema.schedules.id)),
      () =>
        db
          .select()
          .from(schema.schedules)
          .orderBy(asc(schema.schedules.dayOfWeek), asc(schema.schedules.id)),
    ),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) =>
        db
          .select()
          .from(schema.lmsMaterials)
          .where(eq(schema.lmsMaterials.schoolId, sid))
          .orderBy(desc(schema.lmsMaterials.id))
          .limit(200),
      () =>
        db
          .select()
          .from(schema.lmsMaterials)
          .orderBy(desc(schema.lmsMaterials.id))
          .limit(200),
    ),
    getScopedSchoolRows(
      user,
      activeScope,
      (sid) =>
        db
          .select()
          .from(schema.cbtExams)
          .where(eq(schema.cbtExams.schoolId, sid))
          .orderBy(desc(schema.cbtExams.id)),
      () => db.select().from(schema.cbtExams).orderBy(desc(schema.cbtExams.id)),
    ),
    getScopedTeachers(user, activeScope),
  ]);

  const matIds = materials.map((m) => m.id);
  const submissions =
    matIds.length > 0
      ? await db
          .select()
          .from(schema.lmsSubmissions)
          .where(inArray(schema.lmsSubmissions.materialId, matIds))
          .orderBy(desc(schema.lmsSubmissions.submittedAt))
          .limit(500)
      : [];

  return {
    schools,
    subjects,
    classrooms,
    schedules: isTeacherOnly
      ? schedules.filter((s) => s.teacherId === user.id)
      : schedules,
    materials,
    submissions,
    studentRows,
    exams,
    teachers,
  };
}

export type StudentPortalScheduleRow = {
  id: number;
  dayOfWeek: number;
  startTime: string | null;
  endTime: string | null;
  slotNumber: number | null;
  subjectId: number;
  subjectName: string;
  teacherName: string | null;
  roomName: string | null;
};

export type StudentPortalExamRow = {
  id: number;
  title: string;
  examType: string;
  subjectName: string;
  bankTitle: string;
  durationMinutes: number;
  passingScore: number;
  startAt: string;
  endAt: string;
  status: string;
  showResultsToStudents: boolean;
  questionCount: number;
  attempt: {
    id: number;
    status: string;
    startedAt: string;
    finishedAt: string | null;
    cheatCount: number;
    score: number | null;
    resultVisible: boolean;
  } | null;
};

export type StudentPortalSummary = {
  profileId: number;
  userId: number;
  schoolId: number;
  schoolName: string;
  classroomId: number | null;
  nis: string;
  nisn: string | null;
  guardianName: string;
  status: string;
  savingsBalance: number;
  name: string;
  gender: string;
};

export async function getStudentPortalData(
  user: CurrentUser,
  activeScope: number | null,
  previewStudentId?: number,
) {
  const isStudentSelf = user.role === "SISWA";

  let schools: Array<typeof schema.schools.$inferSelect> = [];
  let classrooms: Array<typeof schema.classrooms.$inferSelect> = [];
  let studentsList: Array<{
    profileId: number;
    userId: number;
    schoolId: number;
    classroomId: number | null;
    nis: string;
    nisn: string | null;
    status: string;
    name: string;
    gender: string;
  }> = [];

  let activeStudent: StudentPortalSummary | null = null;

  if (isStudentSelf) {
    const [own] = await db
      .select({
        profileId: schema.studentProfiles.id,
        userId: schema.studentProfiles.userId,
        schoolId: schema.studentProfiles.schoolId,
        schoolName: schema.schools.name,
        classroomId: schema.studentProfiles.classroomId,
        nis: schema.studentProfiles.nis,
        nisn: schema.studentProfiles.nisn,
        guardianName: schema.studentProfiles.guardianName,
        status: schema.studentProfiles.status,
        savingsBalance: schema.studentProfiles.savingsBalance,
        name: schema.users.name,
        gender: schema.studentProfiles.gender,
      })
      .from(schema.studentProfiles)
      .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
      .innerJoin(schema.schools, eq(schema.studentProfiles.schoolId, schema.schools.id))
      .where(eq(schema.studentProfiles.userId, user.id))
      .limit(1);

    if (own) {
      activeStudent = own;
      const [ownSchool, ownClass] = await Promise.all([
        db
          .select()
          .from(schema.schools)
          .where(eq(schema.schools.id, own.schoolId))
          .limit(1),
        own.classroomId
          ? db
              .select()
              .from(schema.classrooms)
              .where(eq(schema.classrooms.id, own.classroomId))
              .limit(1)
          : Promise.resolve([]),
      ]);
      schools = ownSchool;
      classrooms = ownClass;
    }
  } else {
    const roster = await getScopedRoster(user, activeScope);
    schools = roster.schools;
    classrooms = roster.classrooms;
    studentsList = roster.studentRows;

    const picked =
      (previewStudentId
        ? roster.studentRows.find((s) => s.profileId === previewStudentId)
        : null) ??
      roster.studentRows[0] ??
      null;

    if (picked) {
      const [fullProfile] = await db
        .select({
          guardianName: schema.studentProfiles.guardianName,
          savingsBalance: schema.studentProfiles.savingsBalance,
        })
        .from(schema.studentProfiles)
        .where(eq(schema.studentProfiles.id, picked.profileId))
        .limit(1);
      const schoolRow = schools.find((s) => s.id === picked.schoolId);
      activeStudent = {
        ...picked,
        schoolName: schoolRow?.name ?? "Unit Sekolah",
        guardianName: fullProfile?.guardianName ?? "-",
        savingsBalance: fullProfile?.savingsBalance ?? 0,
      };
    }
  }

  if (!activeStudent) {
    return {
      isStudentSelf,
      schools,
      studentsList,
      student: null,
      classroom: null,
      subjects: [],
      schedules: [] as StudentPortalScheduleRow[],
      materials: [],
      submissions: [],
      cbtExams: [] as StudentPortalExamRow[],
      bills: [],
      savingsTransactions: [],
      attendances: [],
      libraryLoans: [],
      libraryBooks: [],
      madingList: [],
      announcements: [],
    };
  }

  const [
    subjects,
    rawSchedules,
    materials,
    submissions,
    rawExams,
    studentAttempts,
    bills,
    savingsTransactions,
    attendances,
    libraryLoans,
    madingList,
    announcements,
  ] = await Promise.all([
    db
      .select()
      .from(schema.subjects)
      .where(eq(schema.subjects.schoolId, activeStudent.schoolId))
      .orderBy(asc(schema.subjects.name)),
    activeStudent.classroomId
      ? db
          .select({
            id: schema.schedules.id,
            dayOfWeek: schema.schedules.dayOfWeek,
            subjectId: schema.schedules.subjectId,
            subjectName: schema.subjects.name,
            teacherName: schema.users.name,
            roomName: schema.rooms.name,
            startTime: schema.timeSlots.startTime,
            endTime: schema.timeSlots.endTime,
            slotNumber: schema.timeSlots.slotNumber,
          })
          .from(schema.schedules)
          .innerJoin(
            schema.academicYears,
            and(
              eq(schema.schedules.academicYearId, schema.academicYears.id),
              eq(schema.academicYears.isActive, true),
            ),
          )
          .innerJoin(
            schema.subjects,
            eq(schema.schedules.subjectId, schema.subjects.id),
          )
          .leftJoin(schema.users, eq(schema.schedules.teacherId, schema.users.id))
          .leftJoin(schema.rooms, eq(schema.schedules.roomId, schema.rooms.id))
          .leftJoin(
            schema.timeSlots,
            eq(schema.schedules.timeSlotId, schema.timeSlots.id),
          )
          .where(eq(schema.schedules.classroomId, activeStudent.classroomId))
          .orderBy(
            asc(schema.schedules.dayOfWeek),
            asc(schema.timeSlots.slotNumber),
            asc(schema.schedules.id),
          )
      : Promise.resolve([]),
    db
      .select()
      .from(schema.lmsMaterials)
      .where(
        and(
          eq(schema.lmsMaterials.schoolId, activeStudent.schoolId),
          eq(schema.lmsMaterials.isPublished, true),
          activeStudent.classroomId
            ? or(
                isNull(schema.lmsMaterials.classroomId),
                eq(schema.lmsMaterials.classroomId, activeStudent.classroomId),
              )
            : isNull(schema.lmsMaterials.classroomId),
        ),
      )
      .orderBy(desc(schema.lmsMaterials.id))
      .limit(50),
    db
      .select()
      .from(schema.lmsSubmissions)
      .where(eq(schema.lmsSubmissions.studentProfileId, activeStudent.profileId))
      .orderBy(desc(schema.lmsSubmissions.submittedAt))
      .limit(100),
    // Explicitly omit exam.token so students cannot inspect tokens via RSC payload
    db
      .select({
        id: schema.cbtExams.id,
        bankId: schema.cbtExams.bankId,
        classroomId: schema.cbtExams.classroomId,
        title: schema.cbtExams.title,
        examType: schema.cbtExams.examType,
        durationMinutes: schema.cbtExams.durationMinutes,
        passingScore: schema.cbtExams.passingScore,
        startAt: schema.cbtExams.startAt,
        endAt: schema.cbtExams.endAt,
        status: schema.cbtExams.status,
        showResultsToStudents: schema.cbtExams.showResultsToStudents,
        bankTitle: schema.cbtQuestionBanks.title,
        subjectName: schema.subjects.name,
      })
      .from(schema.cbtExams)
      .innerJoin(
        schema.cbtQuestionBanks,
        eq(schema.cbtExams.bankId, schema.cbtQuestionBanks.id),
      )
      .leftJoin(
        schema.subjects,
        eq(schema.cbtQuestionBanks.subjectId, schema.subjects.id),
      )
      .where(
        and(
          eq(schema.cbtExams.schoolId, activeStudent.schoolId),
          ne(schema.cbtExams.status, "DRAFT"),
        ),
      )
      .orderBy(desc(schema.cbtExams.id))
      .limit(100),
    db
      .select({
        id: schema.cbtAttempts.id,
        examId: schema.cbtAttempts.examId,
        status: schema.cbtAttempts.status,
        startedAt: schema.cbtAttempts.startedAt,
        finishedAt: schema.cbtAttempts.finishedAt,
        cheatCount: schema.cbtAttempts.cheatCount,
        score: schema.cbtAttempts.score,
      })
      .from(schema.cbtAttempts)
      .where(eq(schema.cbtAttempts.studentUserId, activeStudent.userId))
      .orderBy(desc(schema.cbtAttempts.id))
      .limit(50),
    db
      .select()
      .from(schema.studentBills)
      .where(eq(schema.studentBills.studentProfileId, activeStudent.profileId))
      .orderBy(desc(schema.studentBills.dueDate))
      .limit(50),
    db
      .select()
      .from(schema.savingsTransactions)
      .where(
        eq(schema.savingsTransactions.studentProfileId, activeStudent.profileId),
      )
      .orderBy(desc(schema.savingsTransactions.id))
      .limit(30),
    db
      .select()
      .from(schema.attendances)
      .where(eq(schema.attendances.userId, activeStudent.userId))
      .orderBy(desc(schema.attendances.date))
      .limit(30),
    db
      .select()
      .from(schema.libraryLoans)
      .where(eq(schema.libraryLoans.borrowerUserId, activeStudent.userId))
      .orderBy(desc(schema.libraryLoans.id))
      .limit(50),
    db
      .select()
      .from(schema.madingSubmissions)
      .where(
        and(
          eq(schema.madingSubmissions.schoolId, activeStudent.schoolId),
          or(
            eq(schema.madingSubmissions.status, "APPROVED"),
            eq(schema.madingSubmissions.authorUserId, activeStudent.userId),
          ),
        ),
      )
      .orderBy(desc(schema.madingSubmissions.id))
      .limit(50),
    db
      .select({
        id: schema.publicPosts.id,
        category: schema.publicPosts.category,
        title: schema.publicPosts.title,
        summary: schema.publicPosts.summary,
        publishedDate: schema.publicPosts.publishedDate,
      })
      .from(schema.publicPosts)
      .where(
        and(
          eq(schema.publicPosts.isPublished, true),
          or(
            isNull(schema.publicPosts.schoolId),
            eq(schema.publicPosts.schoolId, activeStudent.schoolId),
          ),
        ),
      )
      .orderBy(desc(schema.publicPosts.publishedDate), desc(schema.publicPosts.id))
      .limit(8),
  ]);

  const loanBookIds = Array.from(new Set(libraryLoans.map((l) => l.bookId)));
  const libraryBooks =
    loanBookIds.length > 0
      ? await db
          .select()
          .from(schema.libraryBooks)
          .where(
            and(
              eq(schema.libraryBooks.schoolId, activeStudent.schoolId),
              inArray(schema.libraryBooks.id, loanBookIds),
            ),
          )
      : [];

  const eligibleExams = rawExams.filter(
    (ex) => ex.classroomId === null || ex.classroomId === activeStudent!.classroomId,
  );
  const bankIds = Array.from(new Set(eligibleExams.map((e) => e.bankId)));
  const qCounts =
    bankIds.length > 0
      ? await db
          .select({
            bankId: schema.cbtQuestions.bankId,
            total: count(),
          })
          .from(schema.cbtQuestions)
          .where(inArray(schema.cbtQuestions.bankId, bankIds))
          .groupBy(schema.cbtQuestions.bankId)
      : [];
  const qCountMap = new Map(qCounts.map((r) => [r.bankId, Number(r.total)]));
  const attemptByExam = new Map(studentAttempts.map((a) => [a.examId, a]));

  const statusOrder: Record<string, number> = {
    BERLANGSUNG: 0,
    TERJADWAL: 1,
    SELESAI: 2,
  };

  const cbtExams: StudentPortalExamRow[] = eligibleExams
    .map((ex) => {
      const rawAttempt = attemptByExam.get(ex.id) ?? null;
      const sanitized = sanitizeStudentExamResult(
        rawAttempt,
        ex.showResultsToStudents,
        false,
      );
      return {
        id: ex.id,
        title: ex.title,
        examType: ex.examType,
        subjectName: ex.subjectName ?? "Mata Pelajaran",
        bankTitle: ex.bankTitle,
        durationMinutes: ex.durationMinutes,
        passingScore: ex.passingScore,
        startAt: ex.startAt,
        endAt: ex.endAt,
        status: ex.status,
        showResultsToStudents: ex.showResultsToStudents,
        questionCount: qCountMap.get(ex.bankId) ?? 0,
        attempt: sanitized
          ? {
              id: sanitized.id,
              status: sanitized.status,
              startedAt: sanitized.startedAt,
              finishedAt: sanitized.finishedAt,
              cheatCount: sanitized.cheatCount,
              score: sanitized.score,
              resultVisible: sanitized.resultVisible,
            }
          : null,
      };
    })
    .sort((a, b) => {
      const oa = statusOrder[a.status] ?? 9;
      const ob = statusOrder[b.status] ?? 9;
      if (oa !== ob) return oa - ob;
      return b.id - a.id;
    });

  const classroom =
    classrooms.find((c) => c.id === activeStudent!.classroomId) ?? null;

  return {
    isStudentSelf,
    schools,
    studentsList,
    student: activeStudent,
    classroom,
    subjects,
    schedules: rawSchedules,
    materials: materials.filter(
      (m) => m.classroomId === null || m.classroomId === activeStudent!.classroomId,
    ),
    submissions,
    cbtExams,
    bills,
    savingsTransactions,
    attendances,
    libraryLoans,
    libraryBooks,
    madingList: madingList.filter(
      (m) => m.status === "APPROVED" || m.authorUserId === activeStudent!.userId,
    ),
    announcements,
  };
}

export async function getParentPortalData(
  user: CurrentUser,
  activeScope: number | null,
  previewStudentId?: number,
) {
  const { schools, classrooms, studentRows } = await getScopedRoster(user, activeScope);

  let childrenPool = studentRows;
  if (user.role === "ORANG_TUA") {
    // Strictly require explicit guardian-student linkage; never fall back to all students in school (DEF-007)
    const links = await db
      .select({ studentProfileId: schema.studentGuardians.studentProfileId })
      .from(schema.studentGuardians)
      .where(eq(schema.studentGuardians.guardianUserId, user.id));
    const linkedIds = new Set(links.map((l) => l.studentProfileId));
    childrenPool =
      linkedIds.size > 0
        ? studentRows.filter((s) => linkedIds.has(s.profileId))
        : [];
  }

  const activeChild =
    (previewStudentId
      ? childrenPool.find((c) => c.profileId === previewStudentId)
      : null) ??
    childrenPool[0] ??
    null;

  if (!activeChild) {
    return {
      schools,
      children: [],
      activeChild: null,
      classroom: null,
      bills: [],
      attendances: [],
      bkCases: [],
      bkRules: [],
      announcements: [],
    };
  }

  const [bills, attendances, bkCases, bkRules, announcements] = await Promise.all([
    db
      .select()
      .from(schema.studentBills)
      .where(eq(schema.studentBills.studentProfileId, activeChild.profileId))
      .orderBy(desc(schema.studentBills.dueDate)),
    db
      .select()
      .from(schema.attendances)
      .where(eq(schema.attendances.userId, activeChild.userId))
      .orderBy(desc(schema.attendances.date))
      .limit(20),
    db
      .select()
      .from(schema.bkCases)
      .where(eq(schema.bkCases.studentProfileId, activeChild.profileId))
      .orderBy(desc(schema.bkCases.id)),
    db
      .select()
      .from(schema.bkRules)
      .where(eq(schema.bkRules.schoolId, activeChild.schoolId)),
    db
      .select()
      .from(schema.publicPosts)
      .where(
        and(
          eq(schema.publicPosts.isPublished, true),
          or(
            eq(schema.publicPosts.schoolId, activeChild.schoolId),
            isNull(schema.publicPosts.schoolId),
          ),
        ),
      )
      .orderBy(desc(schema.publicPosts.publishedDate))
      .limit(5),
  ]);

  const classroom =
    classrooms.find((c) => c.id === activeChild.classroomId) ?? null;

  return {
    schools,
    children: childrenPool,
    activeChild,
    classroom,
    bills,
    attendances,
    bkCases,
    bkRules,
    announcements,
  };
}

export async function getPpdbPortalData(
  user: CurrentUser,
  activeScope: number | null,
  previewApplicantId?: number,
) {
  const isCandidateOnly = user.role === "CALON_SISWA";
  const allSchools = await db.select().from(schema.schools).orderBy(asc(schema.schools.id));

  const applicants = isCandidateOnly
    ? await db
        .select()
        .from(schema.ppdbApplicants)
        .where(eq(schema.ppdbApplicants.userId, user.id))
        .orderBy(desc(schema.ppdbApplicants.id))
    : await getScopedSchoolRows(
        user,
        activeScope,
        (sid) =>
          db
            .select()
            .from(schema.ppdbApplicants)
            .where(eq(schema.ppdbApplicants.schoolId, sid))
            .orderBy(desc(schema.ppdbApplicants.id)),
        () =>
          db
            .select()
            .from(schema.ppdbApplicants)
            .orderBy(desc(schema.ppdbApplicants.id)),
      );

  const activeApplicant =
    (!isCandidateOnly && previewApplicantId
      ? applicants.find((a) => a.id === previewApplicantId)
      : null) ??
    applicants[0] ??
    null;

  const targetSchoolId = activeApplicant?.schoolId ?? user.schoolId ?? allSchools[0]?.id;

  const [waves, settings, selectionExams] = await Promise.all([
    targetSchoolId
      ? db
          .select()
          .from(schema.ppdbWaves)
          .where(eq(schema.ppdbWaves.schoolId, targetSchoolId))
      : Promise.resolve([]),
    targetSchoolId
      ? db
          .select()
          .from(schema.ppdbSettings)
          .where(eq(schema.ppdbSettings.schoolId, targetSchoolId))
      : Promise.resolve([]),
    targetSchoolId
      ? db
          .select()
          .from(schema.ppdbSelectionExams)
          .where(eq(schema.ppdbSelectionExams.schoolId, targetSchoolId))
      : Promise.resolve([]),
  ]);

  return {
    schools: isGlobalRole(user.role)
      ? allSchools
      : allSchools.filter((s) => s.id === targetSchoolId),
    applicants: isCandidateOnly ? applicants : applicants,
    activeApplicant,
    waves,
    settings,
    selectionExams,
  };
}
