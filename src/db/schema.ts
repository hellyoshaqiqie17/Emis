import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { ROLES } from "@/lib/roles";

// Phase 0 + Phase 1 database schema (PostgreSQL / PGlite)

export const roleEnum = pgEnum("role", ROLES);
export const SCHOOL_LEVELS = ["TK", "SD", "SMP", "SMA", "SMK", "PESANTREN"] as const;
export const schoolLevelEnum = pgEnum("school_level", SCHOOL_LEVELS);

export const SEMESTERS = ["GANJIL", "GENAP"] as const;
export const semesterEnum = pgEnum("semester", SEMESTERS);

export const GENDERS = ["L", "P"] as const;
export const genderEnum = pgEnum("gender", GENDERS);

export const STUDENT_STATUSES = ["AKTIF", "PINDAH", "KELUAR", "LULUS"] as const;
export const studentStatusEnum = pgEnum("student_status", STUDENT_STATUSES);

export const EMPLOYMENT_STATUSES = ["PNS", "PPPK", "GTY", "GTT"] as const;
export const employmentStatusEnum = pgEnum("employment_status", EMPLOYMENT_STATUSES);

export const ALUMNI_STATUSES = [
  "KULIAH",
  "BEKERJA",
  "WIRAUSAHA",
  "MENCARI_KERJA",
  "LAINNYA",
] as const;
export const alumniStatusEnum = pgEnum("alumni_status", ALUMNI_STATUSES);

export const ATTENDANCE_STATUSES = [
  "HADIR",
  "TERLAMBAT",
  "IZIN",
  "SAKIT",
  "ALPA",
] as const;
export const attendanceStatusEnum = pgEnum("attendance_status", ATTENDANCE_STATUSES);

export const ATTENDANCE_SOURCES = [
  "KIOSK_RFID",
  "MANUAL",
  "MOBILE_GPS",
  "QR_DYNAMIC",
] as const;
export const attendanceSourceEnum = pgEnum("attendance_source", ATTENDANCE_SOURCES);

export const QR_SESSION_MODES = ["AUTO", "MASUK", "PULANG"] as const;
export const QR_SESSION_STATUSES = ["ACTIVE", "PAUSED", "CLOSED"] as const;

export const LEAVE_TYPES = ["SAKIT", "IZIN_TERENCANA", "DINAS_LUAR"] as const;
export const leaveTypeEnum = pgEnum("leave_type", LEAVE_TYPES);

export const LEAVE_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export const leaveStatusEnum = pgEnum("leave_status", LEAVE_STATUSES);

export const JOURNAL_STATUSES = ["BERLANGSUNG", "SELESAI", "INVAL"] as const;
export const journalStatusEnum = pgEnum("journal_status", JOURNAL_STATUSES);

export const GUEST_STATUSES = ["INSIDE", "CHECKED_OUT"] as const;
export const guestStatusEnum = pgEnum("guest_status", GUEST_STATUSES);

export const BILLING_TYPES = ["BULANAN", "BEBAS"] as const;
export const billingTypeEnum = pgEnum("billing_type", BILLING_TYPES);

export const BILL_STATUSES = ["BELUM_LUNAS", "CICILAN", "LUNAS"] as const;
export const billStatusEnum = pgEnum("bill_status", BILL_STATUSES);

export const PAYMENT_METHODS = ["TUNAI", "TRANSFER", "TABUNGAN", "QRIS"] as const;
export const paymentMethodEnum = pgEnum("payment_method", PAYMENT_METHODS);

export const VERIFICATION_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export const verificationStatusEnum = pgEnum(
  "verification_status",
  VERIFICATION_STATUSES,
);

export const SAVINGS_TX_TYPES = ["SETOR", "TARIK"] as const;
export const savingsTxTypeEnum = pgEnum("savings_tx_type", SAVINGS_TX_TYPES);

export const WA_LOG_STATUSES = ["QUEUED", "SENT", "FAILED"] as const;
export const waLogStatusEnum = pgEnum("wa_log_status", WA_LOG_STATUSES);

export const CMS_POST_CATEGORIES = ["PENGUMUMAN", "AGENDA", "BERITA"] as const;
export const cmsPostCategoryEnum = pgEnum(
  "cms_post_category",
  CMS_POST_CATEGORIES,
);

export const LANDING_KINDS = ["PILLAR", "MODULE"] as const;
export const landingKindEnum = pgEnum("landing_kind", LANDING_KINDS);

export const COA_ACCOUNT_TYPES = [
  "ASET",
  "KEWAJIBAN",
  "MODAL",
  "PENDAPATAN",
  "BEBAN",
] as const;
export const coaAccountTypeEnum = pgEnum("coa_account_type", COA_ACCOUNT_TYPES);

// ==================== PHASE 0: CORE MULTI-TENANCY & AUTH ====================

export const foundations = pgTable("foundations", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  shortName: text("short_name"),
  systemName: text("system_name"),
  tagline: text("tagline"),
  heroTitle: text("hero_title"),
  heroSubtitle: text("hero_subtitle"),
  versionTag: varchar("version_tag", { length: 32 }),
  address: text("address"),
  phone: varchar("phone", { length: 32 }),
  email: text("email"),
  logoUrl: text("logo_url"),
  chairmanName: text("chairman_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const schools = pgTable("schools", {
  id: serial("id").primaryKey(),
  foundationId: integer("foundation_id")
    .notNull()
    .references(() => foundations.id),
  name: text("name").notNull(),
  level: schoolLevelEnum("level").notNull(),
  npsn: varchar("npsn", { length: 16 }),
  address: text("address"),
  openTime: varchar("open_time", { length: 5 }).default("07:00").notNull(),
  closeTime: varchar("close_time", { length: 5 }).default("14:00").notNull(),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  zoneRadiusM: integer("zone_radius_m"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const customRoles = pgTable(
  "custom_roles",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 80 }).notNull(),
    code: varchar("code", { length: 48 }).notNull().unique(),
    description: text("description"),
    scope: varchar("scope", { length: 16 }).default("UNIT").notNull(),
    schoolId: integer("school_id").references(() => schools.id, { onDelete: "cascade" }),
    allowedPaths: jsonb("allowed_paths").$type<string[]>().default([]).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("custom_roles_school_idx").on(t.schoolId, t.isActive)],
);

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    username: varchar("username", { length: 64 }).notNull().unique(),
    email: text("email").unique(),
    passwordHash: text("password_hash").notNull(),
    role: roleEnum("role").notNull(),
    customRoleId: integer("custom_role_id").references(() => customRoles.id, {
      onDelete: "set null",
    }),
    customAllowedPaths: jsonb("custom_allowed_paths").$type<string[] | null>().default(null),
    schoolId: integer("school_id").references(() => schools.id),
    rfid: varchar("rfid", { length: 64 }).unique(),
    phone: varchar("phone", { length: 32 }),
    isActive: boolean("is_active").default(true).notNull(),
    hasCustomPassword: boolean("has_custom_password").default(false).notNull(),
    tokenVersion: integer("token_version").default(1).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("users_school_role_idx").on(t.schoolId, t.role),
    index("users_custom_role_idx").on(t.customRoleId),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    schoolId: integer("school_id").references(() => schools.id, { onDelete: "set null" }),
    action: varchar("action", { length: 64 }).notNull(),
    entity: varchar("entity", { length: 64 }),
    entityId: varchar("entity_id", { length: 64 }),
    ip: varchar("ip", { length: 64 }),
    meta: jsonb("meta"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("audit_logs_created_idx").on(t.createdAt),
    index("audit_logs_user_idx").on(t.userId),
    index("audit_logs_school_idx").on(t.schoolId, t.createdAt),
  ],
);

// ==================== PHASE 1: MASTER DATA & AKADEMIK ====================

export const academicYears = pgTable(
  "academic_years",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 20 }).notNull(), // e.g. "2026/2027"
    semester: semesterEnum("semester").notNull(),
    isActive: boolean("is_active").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("academic_years_school_active_idx").on(t.schoolId, t.isActive)],
);

export const rooms = pgTable(
  "rooms",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    code: varchar("code", { length: 32 }),
    capacity: integer("capacity").default(32).notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("rooms_school_idx").on(t.schoolId)],
);

export const classrooms = pgTable(
  "classrooms",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    gradeLevel: varchar("grade_level", { length: 24 }).notNull(), // "1".."12" | "Lainnya"
    homeroomTeacherId: integer("homeroom_teacher_id").references(() => users.id, {
      onDelete: "set null",
    }),
    roomId: integer("room_id").references(() => rooms.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("classrooms_school_idx").on(t.schoolId)],
);

export const subjects = pgTable(
  "subjects",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 24 }).notNull(),
    name: text("name").notNull(),
    groupName: varchar("group_name", { length: 64 }).default("Umum").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("subjects_school_idx").on(t.schoolId)],
);

export const timeSlots = pgTable(
  "time_slots",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    dayOfWeek: integer("day_of_week").notNull(), // 1=Senin .. 7=Minggu
    slotNumber: integer("slot_number").notNull(),
    startTime: varchar("start_time", { length: 5 }).notNull(), // HH:MM
    endTime: varchar("end_time", { length: 5 }).notNull(), // HH:MM
    isBreak: boolean("is_break").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("time_slots_school_day_idx").on(t.schoolId, t.dayOfWeek)],
);

export const teachingAssignments = pgTable(
  "teaching_assignments",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    academicYearId: integer("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "cascade" }),
    teacherId: integer("teacher_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    classroomId: integer("classroom_id")
      .notNull()
      .references(() => classrooms.id, { onDelete: "cascade" }),
    weeklyHours: integer("weekly_hours").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("ta_school_ay_idx").on(t.schoolId, t.academicYearId),
    index("ta_teacher_idx").on(t.teacherId),
  ],
);

export const schedules = pgTable(
  "schedules",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    academicYearId: integer("academic_year_id")
      .notNull()
      .references(() => academicYears.id, { onDelete: "cascade" }),
    classroomId: integer("classroom_id")
      .notNull()
      .references(() => classrooms.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    teacherId: integer("teacher_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roomId: integer("room_id").references(() => rooms.id, {
      onDelete: "set null",
    }),
    dayOfWeek: integer("day_of_week").notNull(),
    timeSlotId: integer("time_slot_id")
      .notNull()
      .references(() => timeSlots.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("schedules_school_day_idx").on(t.schoolId, t.dayOfWeek),
    index("schedules_classroom_idx").on(t.classroomId),
    index("schedules_teacher_idx").on(t.teacherId),
    uniqueIndex("schedules_ay_class_slot_uniq").on(
      t.academicYearId,
      t.classroomId,
      t.dayOfWeek,
      t.timeSlotId,
    ),
    uniqueIndex("schedules_ay_teacher_slot_uniq").on(
      t.academicYearId,
      t.teacherId,
      t.dayOfWeek,
      t.timeSlotId,
    ),
  ],
);

export const operationalRules = pgTable(
  "operational_rules",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    gradeScope: varchar("grade_scope", { length: 16 }).default("GLOBAL").notNull(),
    dayOfWeek: integer("day_of_week").notNull(), // 1..7
    openTime: varchar("open_time", { length: 5 }).default("07:00").notNull(),
    closeTime: varchar("close_time", { length: 5 }).default("14:00").notNull(),
    scanInStart: varchar("scan_in_start", { length: 5 }).default("06:00").notNull(),
    scanInEnd: varchar("scan_in_end", { length: 5 }).default("08:00").notNull(),
    lateToleranceMin: integer("late_tolerance_min").default(15).notNull(),
    scanOutStart: varchar("scan_out_start", { length: 5 }).default("13:00").notNull(),
    scanOutEnd: varchar("scan_out_end", { length: 5 }).default("17:00").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("op_rules_school_day_idx").on(t.schoolId, t.dayOfWeek)],
);

export const holidays = pgTable(
  "holidays",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id").references(() => schools.id, {
      onDelete: "cascade",
    }),
    title: text("title").notNull(),
    startDate: varchar("start_date", { length: 10 }).notNull(),
    endDate: varchar("end_date", { length: 10 }).notNull(),
    isNational: boolean("is_national").default(false).notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("holidays_school_start_idx").on(t.schoolId, t.startDate)],
);

export const studentProfiles = pgTable(
  "student_profiles",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    classroomId: integer("classroom_id").references(() => classrooms.id, {
      onDelete: "set null",
    }),
    nis: varchar("nis", { length: 32 }).notNull(),
    nisn: varchar("nisn", { length: 32 }),
    gender: genderEnum("gender").notNull(),
    birthPlace: text("birth_place"),
    birthDate: varchar("birth_date", { length: 10 }),
    religion: varchar("religion", { length: 24 }),
    familyStatus: varchar("family_status", { length: 32 }),
    childOrder: integer("child_order"),
    address: text("address"),
    previousSchool: text("previous_school"),
    entryYear: varchar("entry_year", { length: 10 }),
    entryDate: varchar("entry_date", { length: 10 }),
    acceptedGrade: varchar("accepted_grade", { length: 24 }),
    fatherName: text("father_name"),
    fatherJob: text("father_job"),
    motherName: text("mother_name"),
    motherJob: text("mother_job"),
    parentAddress: text("parent_address"),
    guardianName: text("guardian_name").notNull(),
    guardianWhatsapp: varchar("guardian_whatsapp", { length: 32 }).notNull(),
    guardianJob: text("guardian_job"),
    guardianAddress: text("guardian_address"),
    status: studentStatusEnum("status").default("AKTIF").notNull(),
    sppSubsidyPercent: integer("spp_subsidy_percent").default(0).notNull(),
    tarifCategoryId: integer("tarif_category_id").references(() => tarifCategories.id, {
      onDelete: "set null",
    }),
    savingsBalance: bigint("savings_balance", { mode: "number" }).default(0).notNull(),
    hasDocKk: boolean("has_doc_kk").default(false).notNull(),
    hasDocIjazah: boolean("has_doc_ijazah").default(false).notNull(),
    hasDocSkl: boolean("has_doc_skl").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("student_profiles_school_idx").on(t.schoolId),
    index("student_profiles_school_status_idx").on(t.schoolId, t.status),
    index("student_profiles_classroom_idx").on(t.classroomId),
    index("student_profiles_nis_idx").on(t.nis),
    uniqueIndex("student_profiles_school_nis_uniq").on(
      t.schoolId,
      sql`lower(trim(${t.nis}))`,
    ),
    check("student_profiles_savings_nonneg", sql`${t.savingsBalance} >= 0`),
  ],
);

export const staffProfiles = pgTable(
  "staff_profiles",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    frontTitle: varchar("front_title", { length: 32 }),
    backTitle: varchar("back_title", { length: 32 }),
    nip: varchar("nip", { length: 32 }),
    nuptk: varchar("nuptk", { length: 32 }),
    gender: genderEnum("gender").notNull(),
    birthPlace: text("birth_place"),
    birthDate: varchar("birth_date", { length: 10 }),
    address: text("address"),
    education: varchar("education", { length: 64 }),
    rankGrade: varchar("rank_grade", { length: 32 }),
    childrenCount: integer("children_count").default(0).notNull(),
    skNumber: varchar("sk_number", { length: 64 }),
    skDate: varchar("sk_date", { length: 10 }),
    skValidUntil: varchar("sk_valid_until", { length: 10 }),
    employmentStatus: employmentStatusEnum("employment_status")
      .default("GTY")
      .notNull(),
    positionTitle: text("position_title").default("Guru Mata Pelajaran").notNull(),
    schoolStatus: varchar("school_status", { length: 24 }).default("INDUK").notNull(),
    joinDate: varchar("join_date", { length: 10 }).notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("staff_profiles_school_idx").on(t.schoolId)],
);

export const alumni = pgTable(
  "alumni",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    fullName: text("full_name").notNull(),
    nisn: varchar("nisn", { length: 32 }),
    gender: genderEnum("gender").notNull(),
    phone: varchar("phone", { length: 32 }),
    graduationYear: integer("graduation_year").notNull(),
    status: alumniStatusEnum("status").notNull(),
    institutionName: text("institution_name"),
    roleOrMajor: text("role_or_major"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("alumni_school_year_idx").on(t.schoolId, t.graduationYear)],
);

export const attendances = pgTable(
  "attendances",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: varchar("date", { length: 10 }).notNull(), // YYYY-MM-DD
    checkInTime: timestamp("check_in_time", { withTimezone: true }),
    checkOutTime: timestamp("check_out_time", { withTimezone: true }),
    status: attendanceStatusEnum("status").default("HADIR").notNull(),
    source: attendanceSourceEnum("source").default("MANUAL").notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("attendances_school_date_idx").on(t.schoolId, t.date),
    index("attendances_user_date_idx").on(t.userId, t.date),
    uniqueIndex("attendances_school_user_date_uniq").on(t.schoolId, t.userId, t.date),
  ],
);

export const qrAttendanceSessions = pgTable(
  "qr_attendance_sessions",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    classroomId: integer("classroom_id").references(() => classrooms.id, {
      onDelete: "set null",
    }),
    createdByUserId: integer("created_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: varchar("date", { length: 10 }).notNull(), // YYYY-MM-DD Asia/Jakarta
    sessionCode: varchar("session_code", { length: 32 }).notNull().unique(),
    title: varchar("title", { length: 120 }).notNull(),
    mode: varchar("mode", { length: 16 }).default("AUTO").notNull(), // AUTO | MASUK | PULANG
    dailySecret: varchar("daily_secret", { length: 128 }).notNull(),
    rotationSeconds: integer("rotation_seconds").default(10).notNull(),
    lateAfterTime: varchar("late_after_time", { length: 5 }), // optional HH:mm WIB
    enforceSchedule: boolean("enforce_schedule").default(false).notNull(),
    preventMultiAccountDevice: boolean("prevent_multi_account_device")
      .default(true)
      .notNull(),
    requireGps: boolean("require_gps").default(false).notNull(),
    status: varchar("status", { length: 16 }).default("ACTIVE").notNull(), // ACTIVE | PAUSED | CLOSED
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("qr_sessions_school_date_idx").on(t.schoolId, t.date),
    index("qr_sessions_status_date_idx").on(t.status, t.date),
  ],
);

export const qrAttendanceScans = pgTable(
  "qr_attendance_scans",
  {
    id: serial("id").primaryKey(),
    sessionId: integer("session_id").references(() => qrAttendanceSessions.id, {
      onDelete: "cascade",
    }),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    scannedByUserId: integer("scanned_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    attendanceId: integer("attendance_id").references(() => attendances.id, {
      onDelete: "set null",
    }),
    direction: varchar("direction", { length: 24 })
      .default("TEACHER_SCANS_STUDENT")
      .notNull(),
    date: varchar("date", { length: 10 }).notNull(),
    scanType: varchar("scan_type", { length: 16 }).notNull(), // MASUK | PULANG
    attendanceStatus: varchar("attendance_status", { length: 16 }).notNull(), // HADIR | TERLAMBAT | REJECTED
    resultCode: varchar("result_code", { length: 32 }).notNull(),
    qrSlot: integer("qr_slot"),
    deviceHash: varchar("device_hash", { length: 64 }),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: varchar("user_agent", { length: 255 }),
    distanceMeters: integer("distance_meters"),
    message: text("message"),
    scannedAt: timestamp("scanned_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("qr_scans_session_idx").on(t.sessionId, t.scannedAt),
    index("qr_scans_school_date_idx").on(t.schoolId, t.date, t.scannedAt),
    index("qr_scans_device_idx").on(t.sessionId, t.deviceHash),
    index("qr_scans_user_date_idx").on(t.userId, t.date),
  ],
);

export const leaveRequests = pgTable(
  "leave_requests",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: leaveTypeEnum("type").notNull(),
    startDate: varchar("start_date", { length: 10 }).notNull(),
    endDate: varchar("end_date", { length: 10 }).notNull(),
    reason: text("reason").notNull(),
    attachmentName: text("attachment_name"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    status: leaveStatusEnum("status").default("PENDING").notNull(),
    reviewedBy: integer("reviewed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("leave_requests_school_status_idx").on(t.schoolId, t.status)],
);

export const teachingJournals = pgTable(
  "teaching_journals",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    scheduleId: integer("schedule_id").references(() => schedules.id, {
      onDelete: "set null",
    }),
    teacherId: integer("teacher_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    classroomId: integer("classroom_id")
      .notNull()
      .references(() => classrooms.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    date: varchar("date", { length: 10 }).notNull(),
    topic: text("topic").notNull(),
    notes: text("notes"),
    checkInAt: timestamp("check_in_at", { withTimezone: true }).defaultNow().notNull(),
    checkOutAt: timestamp("check_out_at", { withTimezone: true }),
    status: journalStatusEnum("status").default("BERLANGSUNG").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("teaching_journals_school_date_idx").on(t.schoolId, t.date),
    index("teaching_journals_teacher_idx").on(t.teacherId),
  ],
);

export const guestLogs = pgTable(
  "guest_logs",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    visitorName: text("visitor_name").notNull(),
    institution: text("institution"),
    phone: varchar("phone", { length: 32 }),
    purpose: text("purpose").notNull(),
    hostPerson: text("host_person"),
    qrCode: varchar("qr_code", { length: 48 }).notNull().unique(),
    status: guestStatusEnum("status").default("INSIDE").notNull(),
    checkInAt: timestamp("check_in_at", { withTimezone: true }).defaultNow().notNull(),
    checkOutAt: timestamp("check_out_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("guest_logs_school_status_idx").on(t.schoolId, t.status)],
);

export const calendarMemos = pgTable(
  "calendar_memos",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    schoolId: integer("school_id").references(() => schools.id, {
      onDelete: "cascade",
    }),
    date: varchar("date", { length: 10 }).notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("calendar_memos_school_date_idx").on(t.schoolId, t.date)],
);

// ==================== PHASE 2: BILLING, KASIR, TABUNGAN & WA GATEWAY ====================

export const feeCategories = pgTable(
  "fee_categories",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    defaultAmount: bigint("default_amount", { mode: "number" }).notNull(),
    coaCode: varchar("coa_code", { length: 32 }),
    billingType: billingTypeEnum("billing_type").default("BULANAN").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("fee_categories_school_idx").on(t.schoolId)],
);

export const tarifCategories = pgTable(
  "tarif_categories",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("tarif_categories_school_idx").on(t.schoolId)],
);

export const smartTarifMatrix = pgTable(
  "smart_tarif_matrix",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    feeCategoryId: integer("fee_category_id")
      .notNull()
      .references(() => feeCategories.id, { onDelete: "cascade" }),
    tarifCategoryId: integer("tarif_category_id")
      .notNull()
      .references(() => tarifCategories.id, { onDelete: "cascade" }),
    amount: bigint("amount", { mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("stm_school_idx").on(t.schoolId),
    uniqueIndex("stm_school_fee_tarif_uniq").on(t.schoolId, t.feeCategoryId, t.tarifCategoryId),
  ],
);

export const studentBills = pgTable(
  "student_bills",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    studentProfileId: integer("student_profile_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "cascade" }),
    feeCategoryId: integer("fee_category_id")
      .notNull()
      .references(() => feeCategories.id, { onDelete: "restrict" }),
    periodLabel: varchar("period_label", { length: 32 }).notNull(), // e.g. "2026-11" or "2026"
    title: text("title").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    paidAmount: bigint("paid_amount", { mode: "number" }).default(0).notNull(),
    dueDate: varchar("due_date", { length: 10 }).notNull(),
    status: billStatusEnum("status").default("BELUM_LUNAS").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("student_bills_school_status_idx").on(t.schoolId, t.status),
    index("student_bills_student_idx").on(t.studentProfileId),
    index("student_bills_fee_idx").on(t.feeCategoryId),
    uniqueIndex("student_bills_school_stu_fee_period_uniq").on(
      t.schoolId,
      t.studentProfileId,
      t.feeCategoryId,
      t.periodLabel,
    ),
    check(
      "student_bills_amounts_valid",
      sql`${t.amount} >= 0 AND ${t.paidAmount} >= 0 AND ${t.paidAmount} <= ${t.amount}`,
    ),
  ],
);

export const paymentTransactions = pgTable(
  "payment_transactions",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    billId: integer("bill_id")
      .notNull()
      .references(() => studentBills.id, { onDelete: "restrict" }),
    studentProfileId: integer("student_profile_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "cascade" }),
    receiptNo: varchar("receipt_no", { length: 48 }).notNull().unique(),
    idempotencyKey: varchar("idempotency_key", { length: 120 }).unique(),
    amountPaid: bigint("amount_paid", { mode: "number" }).notNull(),
    method: paymentMethodEnum("method").default("TUNAI").notNull(),
    cashierId: integer("cashier_id").references(() => users.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    paidAt: timestamp("paid_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("payment_tx_school_paid_idx").on(t.schoolId, t.paidAt),
    index("payment_tx_student_idx").on(t.studentProfileId),
    index("payment_tx_bill_idx").on(t.billId),
    check("payment_tx_amount_pos", sql`${t.amountPaid} > 0`),
  ],
);

export const onlinePaymentVerifications = pgTable(
  "online_payment_verifications",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    billId: integer("bill_id")
      .notNull()
      .references(() => studentBills.id, { onDelete: "cascade" }),
    studentProfileId: integer("student_profile_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "cascade" }),
    transferAmount: bigint("transfer_amount", { mode: "number" }).notNull(),
    bankName: text("bank_name").notNull(),
    senderName: text("sender_name").notNull(),
    proofRef: text("proof_ref").notNull(),
    status: verificationStatusEnum("status").default("PENDING").notNull(),
    rejectionNote: text("rejection_note"),
    reviewedBy: integer("reviewed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("online_verif_school_status_idx").on(t.schoolId, t.status)],
);

export const savingsTransactions = pgTable(
  "savings_transactions",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    studentProfileId: integer("student_profile_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "cascade" }),
    type: savingsTxTypeEnum("type").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    balanceAfter: bigint("balance_after", { mode: "number" }).notNull(),
    notes: text("notes"),
    operatorId: integer("operator_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("savings_tx_student_idx").on(t.studentProfileId, t.createdAt),
    index("savings_tx_school_created_idx").on(t.schoolId, t.createdAt),
    check("savings_tx_nonneg", sql`${t.amount} > 0 AND ${t.balanceAfter} >= 0`),
  ],
);

export const waGatewayConfigs = pgTable("wa_gateway_configs", {
  id: serial("id").primaryKey(),
  foundationId: integer("foundation_id")
    .notNull()
    .references(() => foundations.id, { onDelete: "cascade" }),
  providerName: varchar("provider_name", { length: 64 }).notNull(),
  apiUrl: text("api_url").notNull(),
  apiToken: text("api_token").notNull(),
  isConnected: boolean("is_connected").default(true).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const waBroadcastLogs = pgTable(
  "wa_broadcast_logs",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id").references(() => schools.id, {
      onDelete: "set null",
    }),
    targetAudience: varchar("target_audience", { length: 32 }).notNull(),
    recipientPhone: varchar("recipient_phone", { length: 32 }).notNull(),
    recipientName: text("recipient_name").notNull(),
    message: text("message").notNull(),
    status: waLogStatusEnum("status").default("SENT").notNull(),
    providerResponse: text("provider_response"),
    sentBy: integer("sent_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("wa_logs_school_created_idx").on(t.schoolId, t.createdAt)],
);

// ==================== DYNAMIC MASTER REFERENCES, COA & PORTAL CMS ====================

export const chartOfAccounts = pgTable(
  "chart_of_accounts",
  {
    id: serial("id").primaryKey(),
    foundationId: integer("foundation_id")
      .notNull()
      .references(() => foundations.id, { onDelete: "cascade" }),
    schoolId: integer("school_id").references(() => schools.id, {
      onDelete: "set null",
    }),
    code: varchar("code", { length: 32 }).notNull(),
    name: text("name").notNull(),
    accountType: coaAccountTypeEnum("account_type").notNull(),
    normalBalance: varchar("normal_balance", { length: 12 })
      .default("DEBIT")
      .notNull(),
    reportGroup: varchar("report_group", { length: 24 })
      .default("NERACA")
      .notNull(),
    openingBalance: bigint("opening_balance", { mode: "number" }).default(0).notNull(),
    parentCode: varchar("parent_code", { length: 32 }),
    level: integer("level").default(2).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("coa_type_active_idx").on(t.accountType, t.isActive),
    index("coa_school_idx").on(t.schoolId),
    uniqueIndex("coa_school_code_uniq").on(t.schoolId, t.code),
  ],
);

export const cmsPages = pgTable("cms_pages", {
  id: serial("id").primaryKey(),
  foundationId: integer("foundation_id")
    .notNull()
    .references(() => foundations.id, { onDelete: "cascade" }),
  slug: varchar("slug", { length: 64 }).notNull().unique(),
  eyebrow: varchar("eyebrow", { length: 64 }).default("PROFIL YAYASAN").notNull(),
  title: text("title").notNull(),
  subtitle: text("subtitle").notNull(),
  body: text("body").notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  isPublished: boolean("is_published").default(true).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const publicPosts = pgTable(
  "public_posts",
  {
    id: serial("id").primaryKey(),
    foundationId: integer("foundation_id")
      .notNull()
      .references(() => foundations.id, { onDelete: "cascade" }),
    schoolId: integer("school_id").references(() => schools.id, {
      onDelete: "set null",
    }),
    category: cmsPostCategoryEnum("category").default("PENGUMUMAN").notNull(),
    slug: varchar("slug", { length: 96 }).notNull().unique(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    content: text("content").notNull(),
    publishedDate: varchar("published_date", { length: 10 }).notNull(),
    isPublished: boolean("is_published").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("public_posts_pub_date_idx").on(t.isPublished, t.publishedDate),
    index("public_posts_school_idx").on(t.schoolId),
  ],
);

export const landingContents = pgTable(
  "landing_contents",
  {
    id: serial("id").primaryKey(),
    foundationId: integer("foundation_id")
      .notNull()
      .references(() => foundations.id, { onDelete: "cascade" }),
    kind: landingKindEnum("kind").notNull(),
    keySlug: varchar("key_slug", { length: 48 }).notNull().unique(),
    label: text("label").notNull(),
    tag: varchar("tag", { length: 32 }).notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    iconKey: varchar("icon_key", { length: 32 }).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    isPublished: boolean("is_published").default(true).notNull(),
  },
  (t) => [index("landing_kind_order_idx").on(t.kind, t.sortOrder)],
);

export const systemPhases = pgTable("system_phases", {
  id: serial("id").primaryKey(),
  foundationId: integer("foundation_id")
    .notNull()
    .references(() => foundations.id, { onDelete: "cascade" }),
  phaseNumber: integer("phase_number").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  isActive: boolean("is_active").default(false).notNull(),
});

export const masterOptions = pgTable(
  "master_options",
  {
    id: serial("id").primaryKey(),
    category: varchar("category", { length: 48 }).notNull(), // e.g. "STAFF_POSITION" | "WA_PROVIDER" | "SCHOOL_LEVEL"
    code: varchar("code", { length: 64 }).notNull(),
    label: text("label").notNull(),
    extraValue: text("extra_value"),
    sortOrder: integer("sort_order").default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (t) => [index("master_options_cat_order_idx").on(t.category, t.sortOrder)],
);

export type Foundation = typeof foundations.$inferSelect;
export type School = typeof schools.$inferSelect;
export type User = typeof users.$inferSelect;
export type AcademicYear = typeof academicYears.$inferSelect;
export type Room = typeof rooms.$inferSelect;
export type Classroom = typeof classrooms.$inferSelect;
export type Subject = typeof subjects.$inferSelect;
export type TimeSlot = typeof timeSlots.$inferSelect;
export type TeachingAssignment = typeof teachingAssignments.$inferSelect;
export type Schedule = typeof schedules.$inferSelect;
export type OperationalRule = typeof operationalRules.$inferSelect;
export type Holiday = typeof holidays.$inferSelect;
export type StudentProfile = typeof studentProfiles.$inferSelect;
export type StaffProfile = typeof staffProfiles.$inferSelect;
export type AlumniRecord = typeof alumni.$inferSelect;
export type AttendanceRecord = typeof attendances.$inferSelect;
export type QrAttendanceSession = typeof qrAttendanceSessions.$inferSelect;
export type QrAttendanceScan = typeof qrAttendanceScans.$inferSelect;
export type LeaveRequest = typeof leaveRequests.$inferSelect;
export type TeachingJournal = typeof teachingJournals.$inferSelect;
export type GuestLog = typeof guestLogs.$inferSelect;
export type CalendarMemo = typeof calendarMemos.$inferSelect;
export type FeeCategory = typeof feeCategories.$inferSelect;
export type TarifCategory = typeof tarifCategories.$inferSelect;
export type SmartTarifMatrixRow = typeof smartTarifMatrix.$inferSelect;
export type StudentBill = typeof studentBills.$inferSelect;
export type PaymentTransaction = typeof paymentTransactions.$inferSelect;
export type OnlinePaymentVerification = typeof onlinePaymentVerifications.$inferSelect;
export type SavingsTransaction = typeof savingsTransactions.$inferSelect;
export type WaGatewayConfig = typeof waGatewayConfigs.$inferSelect;
export type WaBroadcastLog = typeof waBroadcastLogs.$inferSelect;
export type ChartOfAccount = typeof chartOfAccounts.$inferSelect;
export type CmsPage = typeof cmsPages.$inferSelect;
export type PublicPost = typeof publicPosts.$inferSelect;
export type LandingContent = typeof landingContents.$inferSelect;
export type SystemPhase = typeof systemPhases.$inferSelect;
export type MasterOption = typeof masterOptions.$inferSelect;

// ==================== PHASE 3: ASESMEN CBT, KENAIKAN/KELULUSAN, E-RAPOR & WALI ====================

export const cbtQuestionBanks = pgTable(
  "cbt_question_banks",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    teacherId: integer("teacher_id").references(() => users.id, {
      onDelete: "set null",
    }),
    code: varchar("code", { length: 32 }).notNull(),
    title: text("title").notNull(),
    gradeLevel: varchar("grade_level", { length: 24 }).notNull(),
    description: text("description"),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("cbt_banks_school_subject_idx").on(t.schoolId, t.subjectId)],
);

export const cbtQuestions = pgTable(
  "cbt_questions",
  {
    id: serial("id").primaryKey(),
    bankId: integer("bank_id")
      .notNull()
      .references(() => cbtQuestionBanks.id, { onDelete: "cascade" }),
    questionType: varchar("question_type", { length: 24 }).default("PG").notNull(),
    prompt: text("prompt").notNull(),
    optionA: text("option_a"),
    optionB: text("option_b"),
    optionC: text("option_c"),
    optionD: text("option_d"),
    correctAnswer: varchar("correct_answer", { length: 8 }).default("A").notNull(),
    weight: integer("weight").default(10).notNull(),
    sortOrder: integer("sort_order").default(1).notNull(),
  },
  (t) => [index("cbt_questions_bank_order_idx").on(t.bankId, t.sortOrder)],
);

export const cbtExams = pgTable(
  "cbt_exams",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    bankId: integer("bank_id")
      .notNull()
      .references(() => cbtQuestionBanks.id, { onDelete: "cascade" }),
    classroomId: integer("classroom_id").references(() => classrooms.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    examType: varchar("exam_type", { length: 32 }).default("UTS").notNull(),
    token: varchar("token", { length: 12 }).notNull(),
    durationMinutes: integer("duration_minutes").default(60).notNull(),
    passingScore: integer("passing_score").default(75).notNull(),
    startAt: varchar("start_at", { length: 24 }).notNull(),
    endAt: varchar("end_at", { length: 24 }).notNull(),
    status: varchar("status", { length: 24 }).default("TERJADWAL").notNull(),
    showResultsToStudents: boolean("show_results_to_students").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("cbt_exams_school_status_idx").on(t.schoolId, t.status)],
);

export const cbtAttempts = pgTable(
  "cbt_attempts",
  {
    id: serial("id").primaryKey(),
    examId: integer("exam_id")
      .notNull()
      .references(() => cbtExams.id, { onDelete: "cascade" }),
    studentUserId: integer("student_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    participantType: varchar("participant_type", { length: 24 })
      .default("SISWA")
      .notNull(),
    startedAt: varchar("started_at", { length: 24 }).notNull(),
    finishedAt: varchar("finished_at", { length: 24 }),
    status: varchar("status", { length: 24 }).default("MENGERJAKAN").notNull(),
    cheatCount: integer("cheat_count").default(0).notNull(),
    cheatLog: text("cheat_log"),
    answersJson: jsonb("answers_json")
      .$type<Record<string, string>>()
      .default({})
      .notNull(),
    score: doublePrecision("score").default(0).notNull(),
  },
  (t) => [
    index("cbt_attempts_exam_status_idx").on(t.examId, t.status),
    index("cbt_attempts_student_idx").on(t.studentUserId),
    uniqueIndex("cbt_attempts_exam_student_uniq").on(t.examId, t.studentUserId),
  ],
);

export const eraporKkms = pgTable(
  "erapor_kkms",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    gradeLevel: varchar("grade_level", { length: 24 }).notNull(),
    kkmScore: integer("kkm_score").default(75).notNull(),
    weightDaily: integer("weight_daily").default(50).notNull(),
    weightMidterm: integer("weight_midterm").default(25).notNull(),
    weightFinal: integer("weight_final").default(25).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("erapor_kkm_school_grade_idx").on(t.schoolId, t.gradeLevel)],
);

export const eraporSettings = pgTable("erapor_settings", {
  id: serial("id").primaryKey(),
  schoolId: integer("school_id")
    .notNull()
    .unique()
    .references(() => schools.id, { onDelete: "cascade" }),
  academicYearId: integer("academic_year_id").references(() => academicYears.id, {
    onDelete: "set null",
  }),
  activeSemester: semesterEnum("active_semester").default("GANJIL").notNull(),
  periodStart: varchar("period_start", { length: 10 }).notNull(),
  periodEnd: varchar("period_end", { length: 10 }).notNull(),
  reportIssueDate: varchar("report_issue_date", { length: 10 }).notNull(),
  issueCity: text("issue_city").default("Jakarta").notNull(),
  principalNote: text("principal_note"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const boardingReportSettings = pgTable("boarding_report_settings", {
  id: serial("id").primaryKey(),
  schoolId: integer("school_id")
    .notNull()
    .unique()
    .references(() => schools.id, { onDelete: "cascade" }),
  foundationTitle: text("foundation_title").notNull(),
  madrasahName: text("madrasah_name").notNull(),
  nsm: varchar("nsm", { length: 32 }),
  address: text("address"),
  contact: text("contact"),
  headmasterName: text("headmaster_name"),
  headmasterNip: varchar("headmaster_nip", { length: 32 }),
  arabicTitle: text("arabic_title").default("كشف الدرجات").notNull(),
  labelNumber: text("label_number").default("الرقم").notNull(),
  labelWord: text("label_word").default("اللفظ").notNull(),
  labelTotal: text("label_total").default("الجملة").notNull(),
  labelAverage: text("label_average").default("المتوسط").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const studentGuardians = pgTable(
  "student_guardians",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    studentProfileId: integer("student_profile_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "cascade" }),
    guardianUserId: integer("guardian_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    relationship: varchar("relationship", { length: 24 }).default("WALI").notNull(),
    isPrimary: boolean("is_primary").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("student_guardians_pair_uniq").on(t.studentProfileId, t.guardianUserId),
    index("student_guardians_guardian_idx").on(t.guardianUserId),
    index("student_guardians_school_idx").on(t.schoolId),
  ],
);

export type CbtQuestionBank = typeof cbtQuestionBanks.$inferSelect;
export type CbtQuestion = typeof cbtQuestions.$inferSelect;
export type CbtExam = typeof cbtExams.$inferSelect;
export type CbtAttempt = typeof cbtAttempts.$inferSelect;
export type EraporKkm = typeof eraporKkms.$inferSelect;
export type EraporSetting = typeof eraporSettings.$inferSelect;
export type BoardingReportSetting = typeof boardingReportSettings.$inferSelect;
export type StudentGuardian = typeof studentGuardians.$inferSelect;

// ==================== PHASE 4: SMART ACCOUNTING & KANTIN POS ====================

export const accountingJournals = pgTable(
  "accounting_journals",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id").references(() => schools.id, {
      onDelete: "set null",
    }),
    journalNo: varchar("journal_no", { length: 48 }).notNull().unique(),
    entryDate: varchar("entry_date", { length: 10 }).notNull(),
    description: text("description").notNull(),
    reference: varchar("reference", { length: 64 }),
    sourceType: varchar("source_type", { length: 24 }).default("MANUAL").notNull(),
    totalAmount: bigint("total_amount", { mode: "number" }).notNull(),
    isReversed: boolean("is_reversed").default(false).notNull(),
    reversedJournalId: integer("reversed_journal_id"),
    createdBy: integer("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("acct_journals_school_date_idx").on(t.schoolId, t.entryDate),
    index("acct_journals_date_idx").on(t.entryDate, t.schoolId),
  ],
);

export const accountingJournalLines = pgTable(
  "accounting_journal_lines",
  {
    id: serial("id").primaryKey(),
    journalId: integer("journal_id")
      .notNull()
      .references(() => accountingJournals.id, { onDelete: "cascade" }),
    accountId: integer("account_id")
      .notNull()
      .references(() => chartOfAccounts.id, { onDelete: "restrict" }),
    debit: bigint("debit", { mode: "number" }).default(0).notNull(),
    credit: bigint("credit", { mode: "number" }).default(0).notNull(),
    memo: text("memo"),
  },
  (t) => [
    index("acct_lines_journal_acct_idx").on(t.journalId, t.accountId),
    index("acct_lines_account_idx").on(t.accountId),
    check("acct_lines_nonneg", sql`${t.debit} >= 0 AND ${t.credit} >= 0`),
  ],
);

export const canteenStands = pgTable(
  "canteen_stands",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    ownerName: text("owner_name").notNull(),
    phone: varchar("phone", { length: 32 }),
    commissionPct: integer("commission_pct").default(10).notNull(),
    balance: bigint("balance", { mode: "number" }).default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("canteen_stands_school_idx").on(t.schoolId, t.isActive),
    check("canteen_stands_balance_nonneg", sql`${t.balance} >= 0`),
  ],
);

export const canteenProducts = pgTable(
  "canteen_products",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    standId: integer("stand_id")
      .notNull()
      .references(() => canteenStands.id, { onDelete: "cascade" }),
    sku: varchar("sku", { length: 32 }).notNull(),
    name: text("name").notNull(),
    category: varchar("category", { length: 32 }).default("MAKANAN").notNull(),
    price: bigint("price", { mode: "number" }).notNull(),
    stock: integer("stock").default(20).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
  },
  (t) => [
    index("canteen_products_stand_idx").on(t.standId, t.isActive),
    index("canteen_products_school_idx").on(t.schoolId),
    check("canteen_products_stock_nonneg", sql`${t.stock} >= 0 AND ${t.price} >= 0`),
  ],
);

export type CanteenSaleItem = {
  productId: number;
  name: string;
  qty: number;
  price: number;
};

export const canteenSales = pgTable(
  "canteen_sales",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    standId: integer("stand_id")
      .notNull()
      .references(() => canteenStands.id, { onDelete: "cascade" }),
    receiptNo: varchar("receipt_no", { length: 48 }).notNull().unique(),
    idempotencyKey: varchar("idempotency_key", { length: 120 }).unique(),
    studentProfileId: integer("student_profile_id").references(
      () => studentProfiles.id,
      { onDelete: "set null" },
    ),
    buyerName: text("buyer_name").notNull(),
    paymentMethod: varchar("payment_method", { length: 24 })
      .default("TUNAI")
      .notNull(),
    totalAmount: bigint("total_amount", { mode: "number" }).notNull(),
    commissionAmount: bigint("commission_amount", { mode: "number" }).default(0).notNull(),
    netStandAmount: bigint("net_stand_amount", { mode: "number" }).default(0).notNull(),
    itemsJson: jsonb("items_json").$type<CanteenSaleItem[]>().notNull(),
    cashierId: integer("cashier_id").references(() => users.id, {
      onDelete: "set null",
    }),
    soldAt: timestamp("sold_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("canteen_sales_school_sold_idx").on(t.schoolId, t.soldAt),
    index("canteen_sales_stand_idx").on(t.standId),
  ],
);

export const canteenSettlements = pgTable(
  "canteen_settlements",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    standId: integer("stand_id")
      .notNull()
      .references(() => canteenStands.id, { onDelete: "cascade" }),
    idempotencyKey: varchar("idempotency_key", { length: 120 }).unique(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    settledDate: varchar("settled_date", { length: 10 }).notNull(),
    notes: text("notes"),
    createdBy: integer("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("canteen_settlements_stand_idx").on(t.standId),
    index("canteen_settlements_school_idx").on(t.schoolId),
  ],
);

export type AccountingJournal = typeof accountingJournals.$inferSelect;
export type AccountingJournalLine = typeof accountingJournalLines.$inferSelect;
export type CanteenStand = typeof canteenStands.$inferSelect;
export type CanteenProduct = typeof canteenProducts.$inferSelect;
export type CanteenSale = typeof canteenSales.$inferSelect;
export type CanteenSettlement = typeof canteenSettlements.$inferSelect;

// ==================== PHASE 5: PERPUSTAKAAN, SARPRAS, BK, E-OFFICE & HRD ====================

export const libraryCategories = pgTable(
  "library_categories",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 24 }).notNull(),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("lib_categories_school_idx").on(t.schoolId)],
);

export const libraryRacks = pgTable(
  "library_racks",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 24 }).notNull(),
    name: text("name").notNull(),
    location: text("location"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("lib_racks_school_idx").on(t.schoolId)],
);

export const libraryBooks = pgTable(
  "library_books",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    categoryId: integer("category_id").references(() => libraryCategories.id, {
      onDelete: "set null",
    }),
    rackId: integer("rack_id").references(() => libraryRacks.id, {
      onDelete: "set null",
    }),
    code: varchar("code", { length: 32 }).notNull(),
    isbn: varchar("isbn", { length: 32 }),
    title: text("title").notNull(),
    author: text("author").notNull(),
    publisher: text("publisher"),
    publishYear: integer("publish_year"),
    totalCopies: integer("total_copies").default(1).notNull(),
    availableCopies: integer("available_copies").default(1).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("lib_books_school_cat_idx").on(t.schoolId, t.categoryId),
    check("lib_books_copies_valid", sql`${t.availableCopies} >= 0 AND ${t.availableCopies} <= ${t.totalCopies}`),
  ],
);

export const libraryEbooks = pgTable(
  "library_ebooks",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    categoryId: integer("category_id").references(() => libraryCategories.id, {
      onDelete: "set null",
    }),
    sourceType: varchar("source_type", { length: 16 }).default("SEKOLAH").notNull(),
    title: text("title").notNull(),
    author: text("author").notNull(),
    description: text("description"),
    fileUrl: text("file_url").notNull(),
    coverUrl: text("cover_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("lib_ebooks_school_src_idx").on(t.schoolId, t.sourceType)],
);

export const libraryLoans = pgTable(
  "library_loans",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    loanCode: varchar("loan_code", { length: 48 }).notNull().unique(),
    bookId: integer("book_id")
      .notNull()
      .references(() => libraryBooks.id, { onDelete: "cascade" }),
    borrowerUserId: integer("borrower_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    borrowerName: text("borrower_name").notNull(),
    loanDate: varchar("loan_date", { length: 10 }).notNull(),
    dueDate: varchar("due_date", { length: 10 }).notNull(),
    returnDate: varchar("return_date", { length: 10 }),
    fineAmount: bigint("fine_amount", { mode: "number" }).default(0).notNull(),
    status: varchar("status", { length: 20 }).default("DIPINJAM").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("lib_loans_school_status_idx").on(t.schoolId, t.status),
    index("lib_loans_borrower_idx").on(t.borrowerUserId),
    index("lib_loans_book_idx").on(t.bookId),
  ],
);

export const librarySettings = pgTable("library_settings", {
  id: serial("id").primaryKey(),
  schoolId: integer("school_id")
    .notNull()
    .unique()
    .references(() => schools.id, { onDelete: "cascade" }),
  finePerDay: bigint("fine_per_day", { mode: "number" }).default(1000).notNull(),
  maxBooks: integer("max_books").default(3).notNull(),
  maxDays: integer("max_days").default(7).notNull(),
  lostBookFine: bigint("lost_book_fine", { mode: "number" }).default(50000).notNull(),
  fineBillingType: varchar("fine_billing_type", { length: 24 })
    .default("TUNAI")
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const assetCategories = pgTable(
  "asset_categories",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 24 }).notNull(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("asset_categories_school_idx").on(t.schoolId)],
);

export const assets = pgTable(
  "assets",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    categoryId: integer("category_id").references(() => assetCategories.id, {
      onDelete: "set null",
    }),
    inventoryNo: varchar("inventory_no", { length: 48 }).notNull().unique(),
    name: text("name").notNull(),
    fundingSource: varchar("funding_source", { length: 40 })
      .default("YAYASAN")
      .notNull(),
    location: text("location").notNull(),
    condition: varchar("condition", { length: 24 }).default("BAIK").notNull(),
    quantity: integer("quantity").default(1).notNull(),
    unitPrice: bigint("unit_price", { mode: "number" }).default(0).notNull(),
    acquiredDate: varchar("acquired_date", { length: 10 }).notNull(),
    isDeleted: boolean("is_deleted").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("assets_school_deleted_idx").on(t.schoolId, t.isDeleted)],
);

export const assetLoans = pgTable(
  "asset_loans",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    assetId: integer("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    borrowerName: text("borrower_name").notNull(),
    quantity: integer("quantity").default(1).notNull(),
    loanDate: varchar("loan_date", { length: 10 }).notNull(),
    expectedReturnDate: varchar("expected_return_date", { length: 10 }).notNull(),
    returnedDate: varchar("returned_date", { length: 10 }),
    purpose: text("purpose"),
    status: varchar("status", { length: 20 }).default("DIPINJAM").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("asset_loans_school_status_idx").on(t.schoolId, t.status)],
);

export const bkRules = pgTable(
  "bk_rules",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: varchar("category", { length: 16 }).default("RINGAN").notNull(),
    points: integer("points").default(5).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("bk_rules_school_idx").on(t.schoolId)],
);

export const bkCases = pgTable(
  "bk_cases",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    studentProfileId: integer("student_profile_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "cascade" }),
    ruleId: integer("rule_id").references(() => bkRules.id, {
      onDelete: "set null",
    }),
    occurredAt: varchar("occurred_at", { length: 24 }).notNull(),
    points: integer("points").default(5).notNull(),
    chronology: text("chronology").notNull(),
    followUp: text("follow_up"),
    status: varchar("status", { length: 20 }).default("TERCATAT").notNull(),
    recordedBy: integer("recorded_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("bk_cases_school_status_idx").on(t.schoolId, t.status),
    index("bk_cases_student_idx").on(t.studentProfileId),
  ],
);

export const letterCategories = pgTable(
  "letter_categories",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 24 }).notNull(),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("letter_categories_school_idx").on(t.schoolId)],
);

export const letterTemplates = pgTable(
  "letter_templates",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    categoryId: integer("category_id").references(() => letterCategories.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    paperFormat: varchar("paper_format", { length: 16 }).default("A4").notNull(),
    bodyHtml: text("body_html").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("letter_templates_school_idx").on(t.schoolId)],
);

export const letters = pgTable(
  "letters",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    direction: varchar("direction", { length: 8 }).notNull(),
    categoryId: integer("category_id").references(() => letterCategories.id, {
      onDelete: "set null",
    }),
    letterNo: varchar("letter_no", { length: 64 }).notNull(),
    letterDate: varchar("letter_date", { length: 10 }).notNull(),
    senderOrRecipient: text("sender_or_recipient").notNull(),
    subject: text("subject").notNull(),
    signerName: text("signer_name"),
    dispositionNote: text("disposition_note"),
    attachmentUrl: text("attachment_url"),
    status: varchar("status", { length: 24 }).default("DITERIMA").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("letters_school_dir_idx").on(t.schoolId, t.direction),
    uniqueIndex("letters_school_dir_no_uniq").on(t.schoolId, t.direction, t.letterNo),
  ],
);

export const letterFormatSettings = pgTable("letter_format_settings", {
  id: serial("id").primaryKey(),
  schoolId: integer("school_id")
    .notNull()
    .unique()
    .references(() => schools.id, { onDelete: "cascade" }),
  numberPattern: varchar("number_pattern", { length: 80 })
    .default("{SEQ}/{CAT}/{UNIT}/{ROMAN_MONTH}/{YEAR}")
    .notNull(),
  lastLetterSeq: integer("last_letter_seq").default(0).notNull(),
  headerLayout: varchar("header_layout", { length: 24 })
    .default("LOGO_KIRI")
    .notNull(),
  headerTitle: text("header_title").notNull(),
  headerSubtitle: text("header_subtitle"),
  footerNote: text("footer_note"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const hrSalarySettings = pgTable(
  "hr_salary_settings",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    roleKey: varchar("role_key", { length: 40 }).notNull(),
    roleLabel: text("role_label").notNull(),
    baseSalary: bigint("base_salary", { mode: "number" }).default(2500000).notNull(),
    positionAllowance: bigint("position_allowance", { mode: "number" }).default(500000).notNull(),
    honorPerJtm: bigint("honor_per_jtm", { mode: "number" }).default(35000).notNull(),
    absencePenaltyPerDay: bigint("absence_penalty_per_day", { mode: "number" }).default(50000).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("hr_salary_school_role_uniq").on(t.schoolId, t.roleKey)],
);

export const hrPayrolls = pgTable(
  "hr_payrolls",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    staffProfileId: integer("staff_profile_id")
      .notNull()
      .references(() => staffProfiles.id, { onDelete: "cascade" }),
    periodMonth: integer("period_month").notNull(),
    periodYear: integer("period_year").notNull(),
    jtmCount: integer("jtm_count").default(0).notNull(),
    presentDays: integer("present_days").default(0).notNull(),
    absentDays: integer("absent_days").default(0).notNull(),
    baseSalary: bigint("base_salary", { mode: "number" }).default(0).notNull(),
    allowance: bigint("allowance", { mode: "number" }).default(0).notNull(),
    jtmHonor: bigint("jtm_honor", { mode: "number" }).default(0).notNull(),
    deductions: bigint("deductions", { mode: "number" }).default(0).notNull(),
    takeHomePay: bigint("take_home_pay", { mode: "number" }).default(0).notNull(),
    status: varchar("status", { length: 20 }).default("DRAFT").notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("hr_payrolls_period_idx").on(t.schoolId, t.periodYear, t.periodMonth),
    index("hr_payrolls_staff_idx").on(t.staffProfileId),
    uniqueIndex("hr_payrolls_school_staff_period_uniq").on(
      t.schoolId,
      t.staffProfileId,
      t.periodYear,
      t.periodMonth,
    ),
  ],
);

export type LibraryCategory = typeof libraryCategories.$inferSelect;
export type LibraryRack = typeof libraryRacks.$inferSelect;
export type LibraryBook = typeof libraryBooks.$inferSelect;
export type LibraryEbook = typeof libraryEbooks.$inferSelect;
export type LibraryLoan = typeof libraryLoans.$inferSelect;
export type LibrarySetting = typeof librarySettings.$inferSelect;
export type AssetCategory = typeof assetCategories.$inferSelect;
export type Asset = typeof assets.$inferSelect;
export type AssetLoan = typeof assetLoans.$inferSelect;
export type BkRule = typeof bkRules.$inferSelect;
export type BkCase = typeof bkCases.$inferSelect;
export type LetterCategory = typeof letterCategories.$inferSelect;
export type LetterTemplate = typeof letterTemplates.$inferSelect;
export type Letter = typeof letters.$inferSelect;
export type LetterFormatSetting = typeof letterFormatSettings.$inferSelect;
export type HrSalarySetting = typeof hrSalarySettings.$inferSelect;
export type HrPayroll = typeof hrPayrolls.$inferSelect;

// ==================== PHASE 6: ADMISI PPDB, CMS ADMIN & ROLE PORTALS ====================

export const ppdbWaves = pgTable(
  "ppdb_waves",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    academicYear: varchar("academic_year", { length: 20 })
      .default("2026/2027")
      .notNull(),
    startDate: varchar("start_date", { length: 10 }).notNull(),
    endDate: varchar("end_date", { length: 10 }).notNull(),
    quota: integer("quota").default(60).notNull(),
    registrationFee: bigint("registration_fee", { mode: "number" }).default(150000).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("ppdb_waves_school_active_idx").on(t.schoolId, t.isActive)],
);

export const ppdbSettings = pgTable("ppdb_settings", {
  id: serial("id").primaryKey(),
  schoolId: integer("school_id")
    .notNull()
    .unique()
    .references(() => schools.id, { onDelete: "cascade" }),
  isOpen: boolean("is_open").default(true).notNull(),
  maxZoneRadiusKm: doublePrecision("max_zone_radius_km").default(5).notNull(),
  minAverageScore: doublePrecision("min_average_score").default(75).notNull(),
  requireKk: boolean("require_kk").default(true).notNull(),
  requireAkta: boolean("require_akta").default(true).notNull(),
  requireRapor: boolean("require_rapor").default(true).notNull(),
  requirePhoto: boolean("require_photo").default(true).notNull(),
  announcementNote: text("announcement_note"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const ppdbApplicants = pgTable(
  "ppdb_applicants",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    waveId: integer("wave_id").references(() => ppdbWaves.id, {
      onDelete: "set null",
    }),
    userId: integer("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    registrationNo: varchar("registration_no", { length: 32 }).notNull().unique(),
    fullName: text("full_name").notNull(),
    nisn: varchar("nisn", { length: 32 }),
    gender: genderEnum("gender").notNull(),
    originSchool: text("origin_school").notNull(),
    track: varchar("track", { length: 24 }).default("ZONASI").notNull(),
    parentName: text("parent_name").notNull(),
    parentPhone: varchar("parent_phone", { length: 32 }).notNull(),
    address: text("address").notNull(),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    distanceKm: doublePrecision("distance_km"),
    reportScore: doublePrecision("report_score").default(80).notNull(),
    cbtScore: doublePrecision("cbt_score"),
    docKk: boolean("doc_kk").default(false).notNull(),
    docAkta: boolean("doc_akta").default(false).notNull(),
    docRapor: boolean("doc_rapor").default(false).notNull(),
    docPhoto: boolean("doc_photo").default(false).notNull(),
    verificationStatus: varchar("verification_status", { length: 24 })
      .default("PENDING")
      .notNull(),
    selectionStatus: varchar("selection_status", { length: 24 })
      .default("MENUNGGU")
      .notNull(),
    verificationNote: text("verification_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("ppdb_app_school_verif_idx").on(t.schoolId, t.verificationStatus),
    index("ppdb_app_school_sel_idx").on(t.schoolId, t.selectionStatus),
    index("ppdb_app_user_idx").on(t.userId),
    index("ppdb_app_wave_idx").on(t.waveId),
  ],
);

export const ppdbSelectionExams = pgTable(
  "ppdb_selection_exams",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    waveId: integer("wave_id").references(() => ppdbWaves.id, {
      onDelete: "set null",
    }),
    cbtExamId: integer("cbt_exam_id").references(() => cbtExams.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    examDate: varchar("exam_date", { length: 10 }).notNull(),
    startTime: varchar("start_time", { length: 5 }).default("08:00").notNull(),
    durationMinutes: integer("duration_minutes").default(60).notNull(),
    passingScore: integer("passing_score").default(70).notNull(),
    roomName: text("room_name"),
    status: varchar("status", { length: 24 }).default("TERJADWAL").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("ppdb_exams_school_idx").on(t.schoolId)],
);

export const cmsSliders = pgTable(
  "cms_sliders",
  {
    id: serial("id").primaryKey(),
    foundationId: integer("foundation_id")
      .notNull()
      .references(() => foundations.id, { onDelete: "cascade" }),
    schoolId: integer("school_id").references(() => schools.id, {
      onDelete: "set null",
    }),
    eyebrow: varchar("eyebrow", { length: 64 }),
    title: text("title").notNull(),
    subtitle: text("subtitle"),
    ctaLabel: varchar("cta_label", { length: 64 }),
    ctaHref: text("cta_href"),
    imageUrl: text("image_url"),
    sortOrder: integer("sort_order").default(1).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("cms_sliders_active_order_idx").on(t.isActive, t.sortOrder),
    index("cms_sliders_school_idx").on(t.schoolId),
  ],
);

export const cmsPrograms = pgTable(
  "cms_programs",
  {
    id: serial("id").primaryKey(),
    foundationId: integer("foundation_id")
      .notNull()
      .references(() => foundations.id, { onDelete: "cascade" }),
    schoolId: integer("school_id").references(() => schools.id, {
      onDelete: "set null",
    }),
    category: varchar("category", { length: 48 }).default("AKADEMIK").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    highlightMetric: varchar("highlight_metric", { length: 64 }),
    sortOrder: integer("sort_order").default(1).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("cms_programs_active_order_idx").on(t.isActive, t.sortOrder),
    index("cms_programs_school_idx").on(t.schoolId),
  ],
);

export const cmsTeams = pgTable(
  "cms_teams",
  {
    id: serial("id").primaryKey(),
    foundationId: integer("foundation_id")
      .notNull()
      .references(() => foundations.id, { onDelete: "cascade" }),
    schoolId: integer("school_id").references(() => schools.id, {
      onDelete: "set null",
    }),
    fullName: text("full_name").notNull(),
    roleTitle: text("role_title").notNull(),
    division: varchar("division", { length: 64 }).default("PIMPINAN").notNull(),
    bio: text("bio"),
    photoUrl: text("photo_url"),
    sortOrder: integer("sort_order").default(1).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("cms_teams_div_order_idx").on(t.division, t.sortOrder),
    index("cms_teams_school_idx").on(t.schoolId),
  ],
);

export const madingSubmissions = pgTable(
  "mading_submissions",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    authorUserId: integer("author_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    authorName: text("author_name").notNull(),
    classroomLabel: varchar("classroom_label", { length: 48 }),
    category: varchar("category", { length: 32 }).default("OPINI").notNull(),
    title: text("title").notNull(),
    content: text("content").notNull(),
    status: varchar("status", { length: 24 }).default("PENDING").notNull(),
    moderatorNote: text("moderator_note"),
    moderatedBy: integer("moderated_by").references(() => users.id, {
      onDelete: "set null",
    }),
    moderatedAt: timestamp("moderated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("mading_school_status_idx").on(t.schoolId, t.status)],
);

export const lmsMaterials = pgTable(
  "lms_materials",
  {
    id: serial("id").primaryKey(),
    schoolId: integer("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "cascade" }),
    classroomId: integer("classroom_id").references(() => classrooms.id, {
      onDelete: "set null",
    }),
    teacherUserId: integer("teacher_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    materialType: varchar("material_type", { length: 24 })
      .default("MODUL")
      .notNull(),
    contentSummary: text("content_summary").notNull(),
    resourceUrl: text("resource_url"),
    dueDate: varchar("due_date", { length: 10 }),
    isPublished: boolean("is_published").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("lms_materials_school_subj_idx").on(t.schoolId, t.subjectId)],
);

export const lmsSubmissions = pgTable(
  "lms_submissions",
  {
    id: serial("id").primaryKey(),
    materialId: integer("material_id")
      .notNull()
      .references(() => lmsMaterials.id, { onDelete: "cascade" }),
    studentProfileId: integer("student_profile_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "cascade" }),
    answerText: text("answer_text").notNull(),
    attachmentUrl: text("attachment_url"),
    score: integer("score"),
    feedback: text("feedback"),
    status: varchar("status", { length: 24 }).default("DIKUMPULKAN").notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex("lms_submissions_mat_stu_uniq").on(t.materialId, t.studentProfileId),
    index("lms_submissions_student_idx").on(t.studentProfileId),
  ],
);

export type PpdbWave = typeof ppdbWaves.$inferSelect;
export type PpdbSetting = typeof ppdbSettings.$inferSelect;
export type PpdbApplicant = typeof ppdbApplicants.$inferSelect;
export type PpdbSelectionExam = typeof ppdbSelectionExams.$inferSelect;
export type CmsSlider = typeof cmsSliders.$inferSelect;
export type CmsProgram = typeof cmsPrograms.$inferSelect;
export type CmsTeam = typeof cmsTeams.$inferSelect;
export type MadingSubmission = typeof madingSubmissions.$inferSelect;
export type LmsMaterial = typeof lmsMaterials.$inferSelect;
export type LmsSubmission = typeof lmsSubmissions.$inferSelect;

// ==================== PHASE 7: THEME, MAINTENANCE & I18N ====================

export const appThemeSettings = pgTable("app_theme_settings", {
  id: serial("id").primaryKey(),
  foundationId: integer("foundation_id")
    .notNull()
    .unique()
    .references(() => foundations.id, { onDelete: "cascade" }),
  accentPreset: varchar("accent_preset", { length: 24 })
    .default("EMERALD")
    .notNull(),
  radiusPreset: varchar("radius_preset", { length: 16 })
    .default("MD")
    .notNull(),
  sidebarStyle: varchar("sidebar_style", { length: 20 })
    .default("INSET")
    .notNull(),
  defaultMode: varchar("default_mode", { length: 16 })
    .default("SYSTEM")
    .notNull(),
  updatedBy: integer("updated_by").references(() => users.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const systemMaintenanceLogs = pgTable(
  "system_maintenance_logs",
  {
    id: serial("id").primaryKey(),
    taskType: varchar("task_type", { length: 32 }).notNull(),
    status: varchar("status", { length: 20 }).default("SUCCESS").notNull(),
    summary: text("summary").notNull(),
    detailsJson: jsonb("details_json").$type<Record<string, unknown>>(),
    executedBy: integer("executed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("sys_maint_task_idx").on(t.taskType, t.createdAt)],
);

export const customTranslations = pgTable(
  "custom_translations",
  {
    id: serial("id").primaryKey(),
    keyCode: varchar("key_code", { length: 96 }).notNull().unique(),
    groupName: varchar("group_name", { length: 40 }).default("SHELL").notNull(),
    valueId: text("value_id").notNull(),
    valueEn: text("value_en").notNull(),
    valuePt: text("value_pt").notNull(),
    valueTet: text("value_tet").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("custom_trans_group_idx").on(t.groupName)],
);

export type AppThemeSetting = typeof appThemeSettings.$inferSelect;
export type SystemMaintenanceLog = typeof systemMaintenanceLogs.$inferSelect;
export type CustomTranslation = typeof customTranslations.$inferSelect;
export type CustomRole = typeof customRoles.$inferSelect;
export type NewCustomRole = typeof customRoles.$inferInsert;
