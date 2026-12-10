import { and, asc, desc, eq, gte, lt, lte, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { formatDateTime, formatIdr } from "@/lib/format";
import { canAccess, NAV_LEAVES, roleDisplayName } from "@/lib/nav";
import { todayIsoDate } from "@/lib/phase1-constants";
import { isGlobalRole } from "@/lib/roles";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { getSystemPhases } from "@/lib/site-data";
import {
  DashboardClient,
  type ActivityFeedItem,
  type KpiItem,
  type QuickActionTile,
} from "@/components/dashboard/dashboard-client";

export const dynamic = "force-dynamic";

function jakartaHourNow(): number {
  const raw = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    hour: "numeric",
    hour12: false,
  }).format(new Date());
  const h = Number.parseInt(raw, 10);
  return Number.isFinite(h) ? h : 12;
}

function greetingForJakartaHour(hour: number): string {
  if (hour >= 4 && hour <= 10) return "Selamat pagi";
  if (hour >= 11 && hour <= 14) return "Selamat siang";
  if (hour >= 15 && hour <= 18) return "Selamat sore";
  return "Selamat malam";
}

function jakartaMonthBoundsUtc(monthPrefix: string): {
  monthStartUtc: Date;
  nextMonthStartUtc: Date;
} {
  const [yrStr, moStr] = monthPrefix.split("-");
  const yr = Number.parseInt(yrStr, 10);
  const mo = Number.parseInt(moStr, 10);
  // Asia/Jakarta is UTC+07:00 without DST
  const monthStartUtc = new Date(Date.UTC(yr, mo - 1, 1, -7, 0, 0, 0));
  const nextMonthStartUtc = new Date(Date.UTC(yr, mo, 1, -7, 0, 0, 0));
  return { monthStartUtc, nextMonthStartUtc };
}

export default async function DashboardPage() {
  const user = await requirePageAccess("/dashboard");
  const scopeSchoolId = await getActiveSchoolScope(user);
  const global = isGlobalRole(user.role);
  const today = todayIsoDate();
  const monthPrefix = today.slice(0, 7);
  const { monthStartUtc, nextMonthStartUtc } = jakartaMonthBoundsUtc(monthPrefix);
  const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000);

  const canSeeFinance = canAccess(user, "/keuangan/dashboard");
  const canExportPdf = canAccess(user, "/yayasan/export-pdf");
  const canMonitorKbm = canAccess(user, "/yayasan/monitoring-kbm");
  const canOpenKiosk = canAccess(user, "/kiosk");
  const canManageSchools = canAccess(user, "/master/sekolah");

  const canQuery = Boolean(scopeSchoolId || global);

  const [
    phases,
    schools,
    userStatsRows,
    onlineAggRows,
    classrooms,
    studentAggRows,
    attendanceMixRows,
    classPresentRows,
    recentAttendances,
    recentAudits,
    todayLeavesRows,
    billAggRows,
    monthlyIncomeRows,
    recentPayments,
  ] = await Promise.all([
    getSystemPhases(),
    scopeSchoolId
      ? db
          .select()
          .from(schema.schools)
          .where(eq(schema.schools.id, scopeSchoolId))
          .orderBy(asc(schema.schools.id))
      : global
        ? db.select().from(schema.schools).orderBy(asc(schema.schools.id))
        : Promise.resolve([]),
    // SQL-aggregated user counts instead of loading all 5,000+ users into JS memory
    canQuery
      ? db
          .select({
            totalUsers: sql<number>`count(*)::int`,
            activeTeachers: sql<number>`count(*) filter (where ${schema.users.role} in ('GURU', 'USTADZ', 'WALI_KELAS') and ${schema.users.isActive} = true)::int`,
          })
          .from(schema.users)
          .where(scopeSchoolId ? eq(schema.users.schoolId, scopeSchoolId) : undefined)
      : Promise.resolve([{ totalUsers: 0, activeTeachers: 0 }]),
    canQuery
      ? db
          .select({
            total: sql<number>`count(*)::int`,
            guru: sql<number>`count(*) filter (where ${schema.users.role} in ('GURU', 'USTADZ', 'WALI_KELAS'))::int`,
            siswa: sql<number>`count(*) filter (where ${schema.users.role} = 'SISWA')::int`,
          })
          .from(schema.users)
          .where(
            scopeSchoolId
              ? and(
                  gte(schema.users.lastSeenAt, fifteenMinAgo),
                  eq(schema.users.schoolId, scopeSchoolId),
                )
              : gte(schema.users.lastSeenAt, fifteenMinAgo),
          )
      : Promise.resolve([{ total: 0, guru: 0, siswa: 0 }]),
    scopeSchoolId
      ? db
          .select()
          .from(schema.classrooms)
          .where(eq(schema.classrooms.schoolId, scopeSchoolId))
          .orderBy(asc(schema.classrooms.name))
      : global
        ? db
            .select()
            .from(schema.classrooms)
            .orderBy(asc(schema.classrooms.name))
        : Promise.resolve([]),
    // SQL-aggregated active student demographics by school, classroom & gender
    canQuery
      ? db
          .select({
            schoolId: schema.studentProfiles.schoolId,
            classroomId: schema.studentProfiles.classroomId,
            gender: schema.studentProfiles.gender,
            count: sql<number>`count(*)::int`,
          })
          .from(schema.studentProfiles)
          .where(
            scopeSchoolId
              ? and(
                  eq(schema.studentProfiles.schoolId, scopeSchoolId),
                  eq(schema.studentProfiles.status, "AKTIF"),
                )
              : eq(schema.studentProfiles.status, "AKTIF"),
          )
          .groupBy(
            schema.studentProfiles.schoolId,
            schema.studentProfiles.classroomId,
            schema.studentProfiles.gender,
          )
      : Promise.resolve([]),
    // SQL-aggregated today's attendance mix split by SISWA vs PTK
    canQuery
      ? db
          .select({
            isStudent: sql<boolean>`(${schema.users.role} = 'SISWA')`,
            status: schema.attendances.status,
            count: sql<number>`count(*)::int`,
          })
          .from(schema.attendances)
          .innerJoin(schema.users, eq(schema.attendances.userId, schema.users.id))
          .where(
            scopeSchoolId
              ? and(
                  eq(schema.attendances.schoolId, scopeSchoolId),
                  eq(schema.attendances.date, today),
                )
              : eq(schema.attendances.date, today),
          )
          .groupBy(sql`(${schema.users.role} = 'SISWA')`, schema.attendances.status)
      : Promise.resolve([]),
    // SQL-aggregated present students per classroom today
    canQuery
      ? db
          .select({
            classroomId: schema.studentProfiles.classroomId,
            presentCount: sql<number>`count(distinct ${schema.attendances.userId})::int`,
          })
          .from(schema.attendances)
          .innerJoin(
            schema.studentProfiles,
            eq(schema.attendances.userId, schema.studentProfiles.userId),
          )
          .where(
            and(
              ...(scopeSchoolId
                ? [eq(schema.attendances.schoolId, scopeSchoolId)]
                : []),
              eq(schema.attendances.date, today),
              eq(schema.studentProfiles.status, "AKTIF"),
              or(
                eq(schema.attendances.status, "HADIR"),
                eq(schema.attendances.status, "TERLAMBAT"),
              ),
            ),
          )
          .groupBy(schema.studentProfiles.classroomId)
      : Promise.resolve([]),
    // Only the 6 most recent attendance events for the live feed
    canQuery
      ? db
          .select({
            id: schema.attendances.id,
            schoolId: schema.attendances.schoolId,
            source: schema.attendances.source,
            status: schema.attendances.status,
            checkInTime: schema.attendances.checkInTime,
            createdAt: schema.attendances.createdAt,
            userName: schema.users.name,
          })
          .from(schema.attendances)
          .leftJoin(schema.users, eq(schema.attendances.userId, schema.users.id))
          .where(
            scopeSchoolId
              ? and(
                  eq(schema.attendances.schoolId, scopeSchoolId),
                  eq(schema.attendances.date, today),
                )
              : eq(schema.attendances.date, today),
          )
          .orderBy(desc(schema.attendances.createdAt))
          .limit(6)
      : Promise.resolve([]),
    scopeSchoolId
      ? db
          .select({
            id: schema.auditLogs.id,
            action: schema.auditLogs.action,
            entity: schema.auditLogs.entity,
            ip: schema.auditLogs.ip,
            createdAt: schema.auditLogs.createdAt,
            userName: schema.users.name,
            username: schema.users.username,
          })
          .from(schema.auditLogs)
          .leftJoin(schema.users, eq(schema.auditLogs.userId, schema.users.id))
          .where(
            or(
              eq(schema.auditLogs.schoolId, scopeSchoolId),
              eq(schema.users.schoolId, scopeSchoolId),
            ),
          )
          .orderBy(desc(schema.auditLogs.createdAt))
          .limit(8)
      : global
        ? db
            .select({
              id: schema.auditLogs.id,
              action: schema.auditLogs.action,
              entity: schema.auditLogs.entity,
              ip: schema.auditLogs.ip,
              createdAt: schema.auditLogs.createdAt,
              userName: schema.users.name,
              username: schema.users.username,
            })
            .from(schema.auditLogs)
            .leftJoin(schema.users, eq(schema.auditLogs.userId, schema.users.id))
            .orderBy(desc(schema.auditLogs.createdAt))
            .limit(8)
        : Promise.resolve([]),
    canQuery
      ? db
          .select({ count: sql<number>`count(*)::int` })
          .from(schema.leaveRequests)
          .where(
            and(
              ...(scopeSchoolId
                ? [eq(schema.leaveRequests.schoolId, scopeSchoolId)]
                : []),
              lte(schema.leaveRequests.startDate, today),
              gte(schema.leaveRequests.endDate, today),
            ),
          )
      : Promise.resolve([{ count: 0 }]),
    // SQL-aggregated billing KPIs instead of loading all bills into JS memory (DEF-027)
    canSeeFinance && canQuery
      ? db
          .select({
            totalBilled: sql<number>`coalesce(sum(${schema.studentBills.amount}), 0)::double precision`,
            totalPaidOnBills: sql<number>`coalesce(sum(least(${schema.studentBills.amount}, ${schema.studentBills.paidAmount})), 0)::double precision`,
            totalArrears: sql<number>`coalesce(sum(case when ${schema.studentBills.status} <> 'LUNAS' then greatest(0, ${schema.studentBills.amount} - ${schema.studentBills.paidAmount}) else 0 end), 0)::double precision`,
            unpaidStudentCount: sql<number>`count(distinct case when ${schema.studentBills.status} <> 'LUNAS' then ${schema.studentBills.studentProfileId} end)::int`,
          })
          .from(schema.studentBills)
          .where(
            scopeSchoolId
              ? eq(schema.studentBills.schoolId, scopeSchoolId)
              : undefined,
          )
      : Promise.resolve([]),
    // Full calendar-month SQL sum of payments (fixes DEF-028 truncated .limit(8) KPI)
    canSeeFinance && canQuery
      ? db
          .select({
            incomeMonth: sql<number>`coalesce(sum(${schema.paymentTransactions.amountPaid}), 0)::double precision`,
          })
          .from(schema.paymentTransactions)
          .where(
            scopeSchoolId
              ? and(
                  eq(schema.paymentTransactions.schoolId, scopeSchoolId),
                  gte(schema.paymentTransactions.paidAt, monthStartUtc),
                  lt(schema.paymentTransactions.paidAt, nextMonthStartUtc),
                )
              : and(
                  gte(schema.paymentTransactions.paidAt, monthStartUtc),
                  lt(schema.paymentTransactions.paidAt, nextMonthStartUtc),
                ),
          )
      : Promise.resolve([]),
    canSeeFinance && canQuery
      ? db
          .select({
            id: schema.paymentTransactions.id,
            receiptNo: schema.paymentTransactions.receiptNo,
            amountPaid: schema.paymentTransactions.amountPaid,
            method: schema.paymentTransactions.method,
            paidAt: schema.paymentTransactions.paidAt,
            studentName: schema.users.name,
          })
          .from(schema.paymentTransactions)
          .leftJoin(
            schema.studentProfiles,
            eq(schema.paymentTransactions.studentProfileId, schema.studentProfiles.id),
          )
          .leftJoin(
            schema.users,
            eq(schema.studentProfiles.userId, schema.users.id),
          )
          .where(
            scopeSchoolId
              ? eq(schema.paymentTransactions.schoolId, scopeSchoolId)
              : undefined,
          )
          .orderBy(desc(schema.paymentTransactions.paidAt))
          .limit(8)
      : Promise.resolve([]),
  ]);

  let maleStudents = 0;
  let femaleStudents = 0;
  const classGenderCounts = new Map<number, { male: number; female: number; total: number }>();
  for (const row of studentAggRows) {
    const cnt = Number(row.count ?? 0);
    if (row.gender === "L") maleStudents += cnt;
    else if (row.gender === "P") femaleStudents += cnt;
    if (row.classroomId !== null) {
      const cur = classGenderCounts.get(row.classroomId) ?? { male: 0, female: 0, total: 0 };
      if (row.gender === "L") cur.male += cnt;
      else if (row.gender === "P") cur.female += cnt;
      cur.total += cnt;
      classGenderCounts.set(row.classroomId, cur);
    }
  }
  const totalStudentsCount = maleStudents + femaleStudents;
  const malePct =
    totalStudentsCount > 0
      ? Math.round((maleStudents / totalStudentsCount) * 100)
      : 0;
  const femalePct = totalStudentsCount > 0 ? 100 - malePct : 0;

  const totalUsersCount = Number(userStatsRows[0]?.totalUsers ?? 0);
  const activeTeachers = Number(userStatsRows[0]?.activeTeachers ?? 0);
  const onlineTotal = Number(onlineAggRows[0]?.total ?? 0);
  const onlineGuru = Number(onlineAggRows[0]?.guru ?? 0);
  const onlineSiswa = Number(onlineAggRows[0]?.siswa ?? 0);
  const todayLeavesCount = Number(todayLeavesRows[0]?.count ?? 0);

  const schoolNameMap = new Map(schools.map((s) => [s.id, s.name]));

  // Attendance breakdown (Siswa vs PTK) from SQL aggregate buckets
  type MixBucket = { hadir: number; terlambat: number; izinSakit: number; alpa: number };
  const studentBucket: MixBucket = { hadir: 0, terlambat: 0, izinSakit: 0, alpa: 0 };
  const staffBucket: MixBucket = { hadir: 0, terlambat: 0, izinSakit: 0, alpa: 0 };
  const overallBucket: MixBucket = { hadir: 0, terlambat: 0, izinSakit: 0, alpa: 0 };

  for (const row of attendanceMixRows) {
    const cnt = Number(row.count ?? 0);
    const target = row.isStudent ? studentBucket : staffBucket;
    if (row.status === "HADIR") {
      target.hadir += cnt;
      overallBucket.hadir += cnt;
    } else if (row.status === "TERLAMBAT") {
      target.terlambat += cnt;
      overallBucket.terlambat += cnt;
    } else if (row.status === "IZIN" || row.status === "SAKIT") {
      target.izinSakit += cnt;
      overallBucket.izinSakit += cnt;
    } else if (row.status === "ALPA") {
      target.alpa += cnt;
      overallBucket.alpa += cnt;
    }
  }

  function finalizeAttendance(b: MixBucket) {
    const total = b.hadir + b.terlambat + b.izinSakit + b.alpa;
    const presentPct =
      total > 0 ? Math.round(((b.hadir + b.terlambat) / total) * 100) : 0;
    return { ...b, total, presentPct };
  }

  const overallMix = finalizeAttendance(overallBucket);
  const studentMix = finalizeAttendance(studentBucket);
  const staffMix = finalizeAttendance(staffBucket);

  const classPresentMap = new Map<number, number>();
  for (const row of classPresentRows) {
    if (row.classroomId !== null) {
      classPresentMap.set(row.classroomId, Number(row.presentCount ?? 0));
    }
  }

  const classAttendanceRows = classrooms
    .map((c) => {
      const total = classGenderCounts.get(c.id)?.total ?? 0;
      const present = classPresentMap.get(c.id) ?? 0;
      const pct = total > 0 ? Math.round((present / total) * 100) : 0;
      return {
        id: c.id,
        name: c.name,
        schoolName: schoolNameMap.get(c.schoolId) ?? "Unit",
        present,
        total,
        pct,
      };
    })
    .filter((row) => row.total > 0)
    .sort((a, b) => b.pct - a.pct || b.total - a.total)
    .slice(0, 6);

  // Dates & Greeting
  const now = new Date();
  const todayFormatted = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(now);
  const monthLabel = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(now);

  const greeting = `${greetingForJakartaHour(jakartaHourNow())}, ${user.name}`;
  const activeSchoolName =
    scopeSchoolId && schools[0]
      ? schools[0].name
      : global
        ? "Yayasan (Semua Unit)"
        : "Unit Lembaga";

  // Finance aggregations computed directly in SQL (DEF-027, DEF-028)
  const billAgg = billAggRows[0];
  const incomeMonth = Number(monthlyIncomeRows[0]?.incomeMonth ?? 0);
  const totalArrears = Number(billAgg?.totalArrears ?? 0);
  const unpaidStudentCount = Number(billAgg?.unpaidStudentCount ?? 0);
  const totalBilled = Number(billAgg?.totalBilled ?? 0);
  const totalPaidOnBills = Number(billAgg?.totalPaidOnBills ?? 0);
  const feePct =
    totalBilled > 0 ? Math.round((totalPaidOnBills / totalBilled) * 100) : 0;

  const kpis: KpiItem[] = [
    {
      id: "students",
      label: "Siswa Aktif",
      value: String(totalStudentsCount),
      context: `L: ${maleStudents}, P: ${femaleStudents}`,
      tone: "blue",
      icon: "graduation",
    },
    {
      id: "teachers",
      label: "Guru & PTK Aktif",
      value: String(activeTeachers),
      context: `${todayLeavesCount} izin hari ini`,
      tone: "violet",
      icon: "users",
    },
    {
      id: "classes",
      label: "Rombel Kelas",
      value: String(classrooms.length),
      context: `Di ${schools.length} unit aktif`,
      tone: "emerald",
      icon: "layers",
    },
    {
      id: "attendance",
      label: "Rata-rata Kehadiran",
      value: `${overallMix.presentPct}%`,
      context: `${overallMix.hadir + overallMix.terlambat}/${overallMix.total} tercatat hari ini`,
      tone: "sky",
      icon: "check",
    },
    canSeeFinance
      ? {
          id: "income",
          label: "Pemasukan Bulan Ini",
          value: formatIdr(incomeMonth),
          context: monthLabel,
          tone: "emerald",
          icon: "wallet",
        }
      : {
          id: "online",
          label: "Pengguna Online",
          value: String(onlineTotal),
          context: `Guru ${onlineGuru}, Siswa ${onlineSiswa}`,
          tone: "emerald",
          icon: "activity",
        },
    canSeeFinance
      ? {
          id: "arrears",
          label: "Total Tunggakan SPP",
          value: formatIdr(totalArrears),
          context: `${unpaidStudentCount} siswa belum lunas`,
          tone: "amber",
          icon: "alert",
        }
      : {
          id: "accounts",
          label: "Total Akun Unit",
          value: String(totalUsersCount),
          context: "Akun aktif unit",
          tone: "amber",
          icon: "shield",
        },
  ];

  // Role-filtered Quick Actions (max 4 live destinations)
  const candidateActions: QuickActionTile[] = [
    {
      id: "qa-students",
      label: "Kelola Siswa",
      href: "/master/siswa",
      tone: "blue",
      icon: "users",
    },
    {
      id: "qa-attendance",
      label: "Input Presensi",
      href: "/akademik/absensi/input",
      tone: "sky",
      icon: "check",
    },
    {
      id: "qa-cashier",
      label: "Loket Kasir SPP",
      href: "/keuangan/pembayaran",
      tone: "emerald",
      icon: "wallet",
    },
    {
      id: "qa-export",
      label: "Export Laporan",
      href: "/yayasan/export-pdf",
      tone: "violet",
      icon: "report",
    },
    {
      id: "qa-calendar",
      label: "Smart Kalender",
      href: "/kalender",
      tone: "blue",
      icon: "calendar",
    },
    {
      id: "qa-kiosk",
      label: "Kiosk Presensi",
      href: "/kiosk",
      tone: "sky",
      icon: "radio",
    },
    {
      id: "qa-kbm",
      label: "Monitoring KBM",
      href: "/yayasan/monitoring-kbm",
      tone: "emerald",
      icon: "radio",
    },
    {
      id: "qa-profile",
      label: "Profil & Sandi",
      href: "/profile",
      tone: "violet",
      icon: "profile",
    },
  ];
  const quickActions = candidateActions
    .filter((a) => canAccess(user, a.href))
    .slice(0, 4);

  // Merged real activity feed sorted descending
  const rawFeed: Array<ActivityFeedItem & { ts: number }> = [
    ...recentAudits.map((log) => ({
      id: `audit-${log.id}`,
      category: "AUDIT" as const,
      title: log.action,
      subtitle: `${log.userName ?? log.username ?? "System"}${log.entity ? ` · ${log.entity}` : ""}`,
      badge: log.ip ?? "127.0.0.1",
      timeLabel: formatDateTime(log.createdAt),
      ts: log.createdAt.getTime(),
    })),
    ...recentPayments.map((p) => ({
      id: `pay-${p.id}`,
      category: "KEUANGAN" as const,
      title: `Pembayaran ${p.receiptNo}`,
      subtitle: `${p.studentName ?? "Siswa"} · ${formatIdr(p.amountPaid)}`,
      badge: p.method,
      timeLabel: formatDateTime(p.paidAt),
      href: "/keuangan/pembayaran",
      ts: p.paidAt.getTime(),
    })),
    ...recentAttendances.map((a) => {
      const eventTime = a.checkInTime ?? a.createdAt;
      return {
        id: `att-${a.id}`,
        category: "PRESENSI" as const,
        title: a.userName ?? "Pengguna",
        subtitle: `${schoolNameMap.get(a.schoolId) ?? "Unit"} · ${a.source}`,
        badge: a.status,
        timeLabel: formatDateTime(eventTime),
        href: "/laporan/absensi",
        ts: eventTime.getTime(),
      };
    }),
  ];

  const activityFeed: ActivityFeedItem[] = rawFeed
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 12)
    .map((item) => ({
      id: item.id,
      category: item.category,
      title: item.title,
      subtitle: item.subtitle,
      badge: item.badge,
      timeLabel: item.timeLabel,
      href: item.href,
    }));

  const unitBreakdowns = schools.map((school) => {
    const unitClasses = classrooms.filter((c) => c.schoolId === school.id);
    return {
      id: school.id,
      name: school.name,
      level: school.level,
      classCount: unitClasses.length,
      classes: unitClasses.map((c) => {
        const counts = classGenderCounts.get(c.id) ?? { male: 0, female: 0, total: 0 };
        return {
          id: c.id,
          name: c.name,
          male: counts.male,
          female: counts.female,
          total: counts.total,
        };
      }),
    };
  });

  return (
    <DashboardClient
      greeting={greeting}
      activeSchoolName={activeSchoolName}
      todayFormatted={todayFormatted}
      roleLabel={roleDisplayName(user)}
      canExportPdf={canExportPdf}
      canMonitorKbm={canMonitorKbm}
      canOpenKiosk={canOpenKiosk}
      canSeeFinance={canSeeFinance}
      canManageSchools={canManageSchools}
      kpis={kpis}
      classAttendanceRows={classAttendanceRows}
      overallAttendancePct={overallMix.presentPct}
      attendanceMix={{
        students: studentMix,
        staff: staffMix,
      }}
      quickActions={quickActions}
      feeSummary={
        canSeeFinance
          ? {
              monthLabel,
              collected: totalPaidOnBills,
              collectedFormatted: formatIdr(totalPaidOnBills),
              pending: totalArrears,
              pendingFormatted: formatIdr(totalArrears),
              targetFormatted: formatIdr(totalBilled),
              pct: feePct,
            }
          : null
      }
      demographics={{
        male: maleStudents,
        female: femaleStudents,
        malePct,
        femalePct,
        total: totalStudentsCount,
        onlineTotal,
        onlineGuru,
        onlineSiswa,
      }}
      activityFeed={activityFeed}
      unitBreakdowns={unitBreakdowns}
      phases={phases.map((p) => ({
        id: p.id,
        phaseNumber: p.phaseNumber,
        title: p.title,
        isActive: p.isActive,
      }))}
      totalRegisteredRoutes={NAV_LEAVES.length}
    />
  );
}
