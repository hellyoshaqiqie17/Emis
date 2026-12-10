import { cache } from "react";
import { and, asc, desc, eq, gte, ne } from "drizzle-orm";
import { db, schema } from "@/db";

export type FoundationInfo = {
  id: number | null;
  name: string;
  shortName: string;
  systemName: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  versionTag: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  chairmanName: string | null;
};

const EMPTY_FOUNDATION: FoundationInfo = {
  id: null,
  name: "Portal Yayasan Terpadu",
  shortName: "Smart Cendekia",
  systemName: "Sistem Manajemen Sekolah",
  tagline:
    "Pengelolaan akademik, kehadiran, dan administrasi keuangan untuk seluruh jenjang SD, SMP, dan SMA.",
  heroTitle: "Kelola seluruh unit sekolah yayasan dalam satu portal.",
  heroSubtitle: "",
  versionTag: "TA 2026/2027",
  address: null,
  phone: null,
  email: null,
  chairmanName: null,
};

const isBuildPhase = () => process.env.NEXT_PHASE === "phase-production-build";

export const getFoundationInfo = cache(async (): Promise<FoundationInfo> => {
  if (isBuildPhase()) return EMPTY_FOUNDATION;
  const [row] = await db.select().from(schema.foundations).limit(1);
  if (!row) return EMPTY_FOUNDATION;
  return {
    id: row.id,
    name: row.name,
    shortName: row.shortName ?? row.name,
    systemName: row.systemName ?? "Sistem Manajemen Sekolah",
    tagline: row.tagline ?? "",
    heroTitle: row.heroTitle ?? row.name,
    heroSubtitle: row.heroSubtitle ?? "",
    versionTag: row.versionTag ?? "TA 2026/2027",
    address: row.address,
    phone: row.phone,
    email: row.email,
    chairmanName: row.chairmanName,
  };
});

export const getPublishedCmsLinks = cache(async () => {
  if (isBuildPhase()) return [];
  return db
    .select({
      slug: schema.cmsPages.slug,
      title: schema.cmsPages.title,
    })
    .from(schema.cmsPages)
    .where(eq(schema.cmsPages.isPublished, true))
    .orderBy(asc(schema.cmsPages.sortOrder));
});

export const getMasterOptions = cache(async (category: string) => {
  if (isBuildPhase()) return [];
  return db
    .select()
    .from(schema.masterOptions)
    .where(
      and(
        eq(schema.masterOptions.category, category),
        eq(schema.masterOptions.isActive, true),
      ),
    )
    .orderBy(asc(schema.masterOptions.sortOrder));
});

export const getRevenueCoaOptions = cache(async () => {
  if (isBuildPhase()) return [];
  return db
    .select()
    .from(schema.chartOfAccounts)
    .where(
      and(
        eq(schema.chartOfAccounts.accountType, "PENDAPATAN"),
        eq(schema.chartOfAccounts.isActive, true),
      ),
    )
    .orderBy(asc(schema.chartOfAccounts.code));
});

export const getSystemPhases = cache(async () => {
  if (isBuildPhase()) return [];
  return db
    .select()
    .from(schema.systemPhases)
    .orderBy(asc(schema.systemPhases.phaseNumber));
});

export const getPublishedSliders = cache(async () => {
  if (isBuildPhase()) return [];
  return db
    .select({
      id: schema.cmsSliders.id,
      eyebrow: schema.cmsSliders.eyebrow,
      title: schema.cmsSliders.title,
      subtitle: schema.cmsSliders.subtitle,
      ctaLabel: schema.cmsSliders.ctaLabel,
      ctaHref: schema.cmsSliders.ctaHref,
      sortOrder: schema.cmsSliders.sortOrder,
    })
    .from(schema.cmsSliders)
    .where(eq(schema.cmsSliders.isActive, true))
    .orderBy(asc(schema.cmsSliders.sortOrder), asc(schema.cmsSliders.id))
    .limit(6);
});

export const getPublishedPrograms = cache(async () => {
  if (isBuildPhase()) return [];
  return db
    .select({
      id: schema.cmsPrograms.id,
      schoolId: schema.cmsPrograms.schoolId,
      category: schema.cmsPrograms.category,
      title: schema.cmsPrograms.title,
      description: schema.cmsPrograms.description,
      highlightMetric: schema.cmsPrograms.highlightMetric,
      sortOrder: schema.cmsPrograms.sortOrder,
    })
    .from(schema.cmsPrograms)
    .where(eq(schema.cmsPrograms.isActive, true))
    .orderBy(asc(schema.cmsPrograms.sortOrder), asc(schema.cmsPrograms.id))
    .limit(12);
});

export const getPublishedTeams = cache(async () => {
  if (isBuildPhase()) return [];
  return db
    .select({
      id: schema.cmsTeams.id,
      fullName: schema.cmsTeams.fullName,
      roleTitle: schema.cmsTeams.roleTitle,
      division: schema.cmsTeams.division,
      bio: schema.cmsTeams.bio,
      sortOrder: schema.cmsTeams.sortOrder,
    })
    .from(schema.cmsTeams)
    .where(eq(schema.cmsTeams.isActive, true))
    .orderBy(asc(schema.cmsTeams.sortOrder), asc(schema.cmsTeams.id))
    .limit(12);
});

export const getApprovedMadingSubmissions = cache(async () => {
  if (isBuildPhase()) return [];
  return db
    .select({
      id: schema.madingSubmissions.id,
      schoolName: schema.schools.name,
      authorName: schema.madingSubmissions.authorName,
      classroomLabel: schema.madingSubmissions.classroomLabel,
      category: schema.madingSubmissions.category,
      title: schema.madingSubmissions.title,
      content: schema.madingSubmissions.content,
      createdAt: schema.madingSubmissions.createdAt,
    })
    .from(schema.madingSubmissions)
    .innerJoin(schema.schools, eq(schema.madingSubmissions.schoolId, schema.schools.id))
    .where(eq(schema.madingSubmissions.status, "APPROVED"))
    .orderBy(desc(schema.madingSubmissions.moderatedAt), desc(schema.madingSubmissions.id))
    .limit(12);
});

export const getPublishedPublicPosts = cache(async () => {
  if (isBuildPhase()) return [];
  return db
    .select({
      id: schema.publicPosts.id,
      category: schema.publicPosts.category,
      slug: schema.publicPosts.slug,
      title: schema.publicPosts.title,
      summary: schema.publicPosts.summary,
      content: schema.publicPosts.content,
      publishedDate: schema.publicPosts.publishedDate,
      schoolName: schema.schools.name,
    })
    .from(schema.publicPosts)
    .leftJoin(schema.schools, eq(schema.publicPosts.schoolId, schema.schools.id))
    .where(eq(schema.publicPosts.isPublished, true))
    .orderBy(desc(schema.publicPosts.publishedDate), desc(schema.publicPosts.id))
    .limit(24);
});

export const getPublicAcademicHolidays = cache(async (fromIso?: string) => {
  if (isBuildPhase()) return [];
  return db
    .select({
      id: schema.holidays.id,
      title: schema.holidays.title,
      startDate: schema.holidays.startDate,
      endDate: schema.holidays.endDate,
      isNational: schema.holidays.isNational,
      notes: schema.holidays.notes,
      schoolName: schema.schools.name,
    })
    .from(schema.holidays)
    .leftJoin(schema.schools, eq(schema.holidays.schoolId, schema.schools.id))
    .where(
      fromIso
        ? and(
            gte(schema.holidays.endDate, fromIso),
            ne(schema.holidays.title, "Libur Hari Minggu"),
          )
        : ne(schema.holidays.title, "Libur Hari Minggu"),
    )
    .orderBy(asc(schema.holidays.startDate), asc(schema.holidays.id))
    .limit(12);
});

export const getUpcomingPpdbSelectionExams = cache(async (fromIso?: string) => {
  if (isBuildPhase()) return [];
  return db
    .select({
      id: schema.ppdbSelectionExams.id,
      title: schema.ppdbSelectionExams.title,
      examDate: schema.ppdbSelectionExams.examDate,
      startTime: schema.ppdbSelectionExams.startTime,
      durationMinutes: schema.ppdbSelectionExams.durationMinutes,
      roomName: schema.ppdbSelectionExams.roomName,
      schoolName: schema.schools.name,
    })
    .from(schema.ppdbSelectionExams)
    .innerJoin(schema.schools, eq(schema.ppdbSelectionExams.schoolId, schema.schools.id))
    .where(
      fromIso
        ? and(
            eq(schema.ppdbSelectionExams.status, "TERJADWAL"),
            gte(schema.ppdbSelectionExams.examDate, fromIso),
          )
        : eq(schema.ppdbSelectionExams.status, "TERJADWAL"),
    )
    .orderBy(asc(schema.ppdbSelectionExams.examDate), asc(schema.ppdbSelectionExams.id))
    .limit(6);
});

export const getOpenPpdbWaves = cache(async () => {
  if (isBuildPhase()) return [];
  return db
    .select({
      id: schema.ppdbWaves.id,
      name: schema.ppdbWaves.name,
      academicYear: schema.ppdbWaves.academicYear,
      startDate: schema.ppdbWaves.startDate,
      endDate: schema.ppdbWaves.endDate,
      quota: schema.ppdbWaves.quota,
      schoolName: schema.schools.name,
      schoolLevel: schema.schools.level,
    })
    .from(schema.ppdbWaves)
    .innerJoin(schema.schools, eq(schema.ppdbWaves.schoolId, schema.schools.id))
    .where(eq(schema.ppdbWaves.isActive, true))
    .orderBy(asc(schema.ppdbWaves.startDate), asc(schema.ppdbWaves.id))
    .limit(6);
});
