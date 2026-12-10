import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import {
  jakartaTimeParts,
  timeToMinutes,
  todayIsoDate,
} from "@/lib/phase1-constants";
import {
  parseStudentQrInput,
  QR_AUTO_CHECKOUT_COOLDOWN_MS,
  verifyStudentQrPin,
  verifyStudentQrToken,
  verifyStudentStaticQrPin,
  verifyStudentStaticQrToken,
} from "@/lib/qr-attendance";
import { canWriteSchool, resolveQuerySchoolId } from "@/lib/scope-guard";
import { positiveIntId, safePgError } from "@/lib/security";
import { getActiveSchoolScope, getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const teacherScanSchema = z.object({
  rawInput: z.string().trim().max(180).optional().nullable(),
  nis: z.string().trim().max(40).optional().nullable(),
  pin: z.string().trim().max(12).optional().nullable(),
  schoolId: z
    .union([z.coerce.number().int().positive(), z.literal(""), z.literal("ALL"), z.null(), z.undefined()])
    .transform((v) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null)),
  classroomId: z
    .union([z.coerce.number().int().positive(), z.literal(""), z.literal("ALL"), z.null(), z.undefined()])
    .transform((v) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null)),
  mode: z.enum(schema.QR_SESSION_MODES).default("AUTO"),
  lateAfterTime: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Format jam harus HH:mm")
    .optional()
    .or(z.literal(""))
    .nullable(),
  enforceSchedule: z.boolean().default(false),
});

function extractClientIp(request: NextRequest): string | null {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp ? realIp.slice(0, 64) : null;
}

export async function GET(request: NextRequest) {
  const operator = await getCurrentUser();
  if (!operator) {
    return NextResponse.json(
      { ok: false, message: "Sesi login diperlukan." },
      { status: 401 },
    );
  }
  if (!canAccess(operator, "/akademik/absensi/qr")) {
    return NextResponse.json(
      { ok: false, message: "Akses ditolak." },
      { status: 403 },
    );
  }

  const activeScope = await getActiveSchoolScope(operator);
  const { global, schoolId: scopedSchoolId } = resolveQuerySchoolId(
    operator,
    activeScope,
  );
  const reqSchool = positiveIntId.safeParse(
    request.nextUrl.searchParams.get("schoolId"),
  );
  const reqClass = positiveIntId.safeParse(
    request.nextUrl.searchParams.get("classroomId"),
  );

  let effectiveSchoolId = scopedSchoolId;
  if (reqSchool.success) {
    if (!canWriteSchool(operator, reqSchool.data)) {
      return NextResponse.json(
        { ok: false, message: "Lembaga di luar cakupan Anda." },
        { status: 403 },
      );
    }
    effectiveSchoolId = reqSchool.data;
  }

  const today = todayIsoDate();

  const whereConds = [eq(schema.qrAttendanceScans.date, today)];
  if (effectiveSchoolId) {
    whereConds.push(eq(schema.qrAttendanceScans.schoolId, effectiveSchoolId));
  } else if (!global) {
    return NextResponse.json({
      ok: true,
      todayIso: today,
      stats: { totalOk: 0, hadir: 0, terlambat: 0, pulang: 0, rejected: 0 },
      recentScans: [],
    });
  }

  const rows = await db
    .select({
      id: schema.qrAttendanceScans.id,
      schoolId: schema.qrAttendanceScans.schoolId,
      schoolName: schema.schools.name,
      userId: schema.qrAttendanceScans.userId,
      userName: schema.users.name,
      nis: schema.studentProfiles.nis,
      classroomId: schema.studentProfiles.classroomId,
      classroomName: schema.classrooms.name,
      direction: schema.qrAttendanceScans.direction,
      scanType: schema.qrAttendanceScans.scanType,
      attendanceStatus: schema.qrAttendanceScans.attendanceStatus,
      resultCode: schema.qrAttendanceScans.resultCode,
      message: schema.qrAttendanceScans.message,
      scannedAt: schema.qrAttendanceScans.scannedAt,
    })
    .from(schema.qrAttendanceScans)
    .innerJoin(schema.users, eq(schema.qrAttendanceScans.userId, schema.users.id))
    .innerJoin(
      schema.schools,
      eq(schema.qrAttendanceScans.schoolId, schema.schools.id),
    )
    .leftJoin(
      schema.studentProfiles,
      eq(schema.studentProfiles.userId, schema.users.id),
    )
    .leftJoin(
      schema.classrooms,
      eq(schema.studentProfiles.classroomId, schema.classrooms.id),
    )
    .where(and(...whereConds))
    .orderBy(desc(schema.qrAttendanceScans.scannedAt))
    .limit(60);

  const filtered = reqClass.success
    ? rows.filter((r) => r.classroomId === reqClass.data)
    : rows;

  let totalOk = 0;
  let hadir = 0;
  let terlambat = 0;
  let pulang = 0;
  let rejected = 0;

  for (const r of filtered) {
    if (r.resultCode === "OK") {
      totalOk += 1;
      if (r.scanType === "PULANG") pulang += 1;
      else if (r.attendanceStatus === "TERLAMBAT") terlambat += 1;
      else hadir += 1;
    } else {
      rejected += 1;
    }
  }

  return NextResponse.json(
    {
      ok: true,
      todayIso: today,
      stats: { totalOk, hadir, terlambat, pulang, rejected },
      recentScans: filtered.slice(0, 40).map((r) => ({
        id: r.id,
        userName: r.userName,
        nis: r.nis ?? null,
        schoolName: r.schoolName,
        classroomName: r.classroomName ?? null,
        direction: r.direction,
        scanType: r.scanType,
        attendanceStatus: r.attendanceStatus,
        resultCode: r.resultCode,
        message: r.message,
        timeWib: new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }).format(r.scannedAt),
      })),
    },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
  );
}

export async function POST(request: NextRequest) {
  const operator = await getCurrentUser();
  if (!operator) {
    return NextResponse.json(
      { ok: false, code: "UNAUTHORIZED", message: "Sesi login berakhir. Silakan login ulang." },
      { status: 401 },
    );
  }
  if (!canAccess(operator, "/akademik/absensi/qr")) {
    return NextResponse.json(
      { ok: false, code: "FORBIDDEN", message: "Anda tidak memiliki izin memindai QR siswa." },
      { status: 403 },
    );
  }

  let bodyJson: unknown;
  try {
    bodyJson = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, code: "BAD_REQUEST", message: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = teacherScanSchema.safeParse(bodyJson);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        code: "BAD_REQUEST",
        message: parsed.error.issues[0]?.message ?? "Parameter scan tidak valid.",
      },
      { status: 400 },
    );
  }
  const d = parsed.data;

  const now = new Date();
  const nowMs = now.getTime();
  const today = todayIsoDate(now);
  const jkt = jakartaTimeParts(now);
  const ipAddress = extractClientIp(request);
  const userAgent = request.headers.get("user-agent")?.slice(0, 255) ?? null;

  try {
    let studentUser:
      | {
          id: number;
          name: string;
          role: string;
          schoolId: number | null;
          isActive: boolean;
          tokenVersion: number;
        }
      | undefined;
    let studentProfile:
      | {
          id: number;
          nis: string;
          classroomId: number | null;
        }
      | undefined;
    let verifiedSlot: number | null = null;

    if (d.rawInput && d.rawInput.trim().length > 0) {
      const parsedQr = parseStudentQrInput(d.rawInput);
      if (!parsedQr) {
        return NextResponse.json(
          {
            ok: false,
            code: "INVALID_FORMAT",
            message:
              "QR Code tidak dikenali. Pastikan memindai Kartu QR Siswa resmi (cetakan / layar HP).",
          },
          { status: 400 },
        );
      }

      const [foundUser] = await db
        .select({
          id: schema.users.id,
          name: schema.users.name,
          role: schema.users.role,
          schoolId: schema.users.schoolId,
          isActive: schema.users.isActive,
          tokenVersion: schema.users.tokenVersion,
        })
        .from(schema.users)
        .where(eq(schema.users.id, parsedQr.userId))
        .limit(1);

      if (!foundUser || foundUser.role !== "SISWA" || !foundUser.isActive || !foundUser.schoolId) {
        return NextResponse.json(
          { ok: false, code: "STUDENT_NOT_FOUND", message: "Akun siswa tidak ditemukan atau nonaktif." },
          { status: 404 },
        );
      }

      if (!canWriteSchool(operator, foundUser.schoolId)) {
        return NextResponse.json(
          {
            ok: false,
            code: "WRONG_SCHOOL",
            message: "Siswa ini terdaftar pada unit lembaga lain di luar cakupan akses Anda.",
          },
          { status: 403 },
        );
      }
      if (d.schoolId && foundUser.schoolId !== d.schoolId) {
        return NextResponse.json(
          {
            ok: false,
            code: "WRONG_SCHOOL",
            message: "Siswa ini bukan berasal dari unit lembaga yang sedang dipilih pada scanner.",
          },
          { status: 403 },
        );
      }

      const verify =
        parsedQr.kind === "STUDENT_STATIC_QR"
          ? verifyStudentStaticQrToken({
              student: {
                id: foundUser.id,
                schoolId: foundUser.schoolId,
              },
              sig: parsedQr.sig,
            })
          : verifyStudentQrToken({
              student: {
                id: foundUser.id,
                schoolId: foundUser.schoolId,
                tokenVersion: foundUser.tokenVersion,
              },
              dateIso: parsedQr.dateIso,
              slot: parsedQr.slot,
              sig: parsedQr.sig,
              nowMs,
            });

      if (!verify.ok) {
        await db.insert(schema.qrAttendanceScans).values({
          sessionId: null,
          schoolId: foundUser.schoolId,
          userId: foundUser.id,
          scannedByUserId: operator.id,
          direction: "TEACHER_SCANS_STUDENT",
          date: today,
          scanType: d.mode === "PULANG" ? "PULANG" : "MASUK",
          attendanceStatus: "REJECTED",
          resultCode: verify.code,
          qrSlot: parsedQr.kind === "STUDENT_QR" ? parsedQr.slot : 0,
          ipAddress,
          userAgent,
          message: verify.message,
        });
        return NextResponse.json(
          { ok: false, code: verify.code, message: verify.message, studentName: foundUser.name },
          { status: 400 },
        );
      }

      studentUser = foundUser;
      verifiedSlot = verify.slot;

      const [sp] = await db
        .select({
          id: schema.studentProfiles.id,
          nis: schema.studentProfiles.nis,
          classroomId: schema.studentProfiles.classroomId,
        })
        .from(schema.studentProfiles)
        .where(eq(schema.studentProfiles.userId, foundUser.id))
        .limit(1);
      studentProfile = sp;
    } else if (d.nis && d.pin && /^\d{6}$/.test(d.pin.trim())) {
      // Fallback: Guru enters NIS + Student's rotating 6-digit 10s PIN
      const cleanNis = d.nis.trim();
      const candidates = await db
        .select({
          spId: schema.studentProfiles.id,
          nis: schema.studentProfiles.nis,
          classroomId: schema.studentProfiles.classroomId,
          userId: schema.users.id,
          name: schema.users.name,
          role: schema.users.role,
          schoolId: schema.users.schoolId,
          isActive: schema.users.isActive,
          tokenVersion: schema.users.tokenVersion,
        })
        .from(schema.studentProfiles)
        .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
        .where(eq(schema.studentProfiles.nis, cleanNis));

      const matched = candidates.find(
        (c) =>
          c.role === "SISWA" &&
          c.isActive &&
          c.schoolId !== null &&
          canWriteSchool(operator, c.schoolId) &&
          (!d.schoolId || c.schoolId === d.schoolId),
      );

      if (!matched || !matched.schoolId) {
        return NextResponse.json(
          {
            ok: false,
            code: "STUDENT_NOT_FOUND",
            message: `Siswa dengan NIS "${cleanNis}" tidak ditemukan pada lembaga Anda.`,
          },
          { status: 404 },
        );
      }

      const staticVerify = verifyStudentStaticQrPin({
        student: {
          id: matched.userId,
          schoolId: matched.schoolId,
        },
        pin: d.pin.trim(),
      });
      const verify = staticVerify.ok
        ? staticVerify
        : verifyStudentQrPin({
            student: {
              id: matched.userId,
              schoolId: matched.schoolId,
              tokenVersion: matched.tokenVersion,
            },
            pin: d.pin.trim(),
            nowMs,
          });

      if (!verify.ok) {
        const failMsg = staticVerify.ok ? verify.message : staticVerify.message;
        await db.insert(schema.qrAttendanceScans).values({
          sessionId: null,
          schoolId: matched.schoolId,
          userId: matched.userId,
          scannedByUserId: operator.id,
          direction: "TEACHER_SCANS_STUDENT",
          date: today,
          scanType: d.mode === "PULANG" ? "PULANG" : "MASUK",
          attendanceStatus: "REJECTED",
          resultCode: staticVerify.ok ? verify.code : staticVerify.code,
          ipAddress,
          userAgent,
          message: failMsg,
        });
        return NextResponse.json(
          {
            ok: false,
            code: staticVerify.ok ? verify.code : staticVerify.code,
            message: failMsg,
            studentName: matched.name,
          },
          { status: 400 },
        );
      }

      studentUser = {
        id: matched.userId,
        name: matched.name,
        role: matched.role,
        schoolId: matched.schoolId,
        isActive: matched.isActive,
        tokenVersion: matched.tokenVersion,
      };
      studentProfile = {
        id: matched.spId,
        nis: matched.nis,
        classroomId: matched.classroomId,
      };
      verifiedSlot = verify.slot;
    } else {
        return NextResponse.json(
          {
            ok: false,
            code: "BAD_REQUEST",
            message: "Pindai Kartu QR siswa atau masukkan NIS beserta Kode Kartu 6-Digit.",
          },
          { status: 400 },
        );
    }

    const schoolId = studentUser.schoolId!;
    const [school] = await db
      .select()
      .from(schema.schools)
      .where(eq(schema.schools.id, schoolId))
      .limit(1);
    if (!school) {
      return NextResponse.json(
        { ok: false, code: "SCHOOL_NOT_FOUND", message: "Data lembaga tidak ditemukan." },
        { status: 404 },
      );
    }

    // Class filter validation (if Guru locked scanner to a specific class)
    if (d.classroomId !== null && studentProfile?.classroomId !== d.classroomId) {
      const [filterCls] = await db
        .select({ name: schema.classrooms.name })
        .from(schema.classrooms)
        .where(eq(schema.classrooms.id, d.classroomId))
        .limit(1);
      const msg = `${studentUser.name} bukan anggota Kelas ${filterCls?.name ?? "terpilih"}.`;
      await db.insert(schema.qrAttendanceScans).values({
        sessionId: null,
        schoolId,
        userId: studentUser.id,
        scannedByUserId: operator.id,
        direction: "TEACHER_SCANS_STUDENT",
        date: today,
        scanType: d.mode === "PULANG" ? "PULANG" : "MASUK",
        attendanceStatus: "REJECTED",
        resultCode: "WRONG_CLASS",
        qrSlot: verifiedSlot,
        ipAddress,
        userAgent,
        message: msg,
      });
      return NextResponse.json(
        { ok: false, code: "WRONG_CLASS", message: msg, studentName: studentUser.name },
        { status: 403 },
      );
    }

    let classroomName: string | null = null;
    let gradeScope = "GLOBAL";
    if (studentProfile?.classroomId) {
      const [cls] = await db
        .select({
          name: schema.classrooms.name,
          gradeLevel: schema.classrooms.gradeLevel,
        })
        .from(schema.classrooms)
        .where(eq(schema.classrooms.id, studentProfile.classroomId))
        .limit(1);
      if (cls) {
        classroomName = cls.name;
        if (cls.gradeLevel) gradeScope = cls.gradeLevel;
      }
    }

    const rules = await db
      .select()
      .from(schema.operationalRules)
      .where(
        and(
          eq(schema.operationalRules.schoolId, school.id),
          eq(schema.operationalRules.dayOfWeek, jkt.dayOfWeekId),
        ),
      );
    const rule =
      rules.find((r) => r.gradeScope === gradeScope) ??
      rules.find((r) => r.gradeScope === "GLOBAL");

    const [todayRec] = await db
      .select()
      .from(schema.attendances)
      .where(
        and(
          eq(schema.attendances.schoolId, school.id),
          eq(schema.attendances.userId, studentUser.id),
          eq(schema.attendances.date, today),
        ),
      )
      .limit(1);

    if (todayRec && (todayRec.status === "IZIN" || todayRec.status === "SAKIT")) {
      return NextResponse.json(
        {
          ok: false,
          code: "ALREADY_LEAVE",
          message: `${studentUser.name} sudah tercatat ${todayRec.status} hari ini.`,
          studentName: studentUser.name,
        },
        { status: 409 },
      );
    }

    const hasCheckedIn = Boolean(
      todayRec && !(todayRec.status === "ALPA" && !todayRec.checkInTime),
    );
    const targetScanType: "MASUK" | "PULANG" =
      d.mode === "MASUK"
        ? "MASUK"
        : d.mode === "PULANG"
          ? "PULANG"
          : hasCheckedIn
            ? "PULANG"
            : "MASUK";

    // ==================== HANDLE MASUK ====================
    if (targetScanType === "MASUK") {
      if (hasCheckedIn && todayRec) {
        const inStr = todayRec.checkInTime
          ? new Intl.DateTimeFormat("id-ID", {
              timeZone: "Asia/Jakarta",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            }).format(todayRec.checkInTime)
          : "-";
        return NextResponse.json(
          {
            ok: false,
            code: "DUPLICATE",
            message: `${studentUser.name} sudah presensi masuk hari ini pukul ${inStr} WIB (${todayRec.status}).`,
            studentName: studentUser.name,
          },
          { status: 409 },
        );
      }

      if (d.enforceSchedule && rule) {
        const scanInStart = timeToMinutes(rule.scanInStart);
        const scanInEnd = timeToMinutes(rule.scanInEnd);
        if (jkt.totalMin < scanInStart) {
          return NextResponse.json(
            {
              ok: false,
              code: "OUTSIDE_SCHEDULE",
              message: `Belum masuk jam presensi masuk (dibuka pukul ${rule.scanInStart} WIB).`,
            },
            { status: 400 },
          );
        }
        if (jkt.totalMin > scanInEnd) {
          return NextResponse.json(
            {
              ok: false,
              code: "OUTSIDE_SCHEDULE",
              message: `Batas waktu scan masuk (${rule.scanInEnd} WIB) telah berakhir.`,
            },
            { status: 400 },
          );
        }
      }

      let status: "HADIR" | "TERLAMBAT" = "HADIR";
      if (d.lateAfterTime) {
        if (jkt.totalMin > timeToMinutes(d.lateAfterTime)) {
          status = "TERLAMBAT";
        }
      } else if (d.enforceSchedule) {
        const openTime = rule?.openTime ?? school.openTime;
        const tolerance = rule?.lateToleranceMin ?? 15;
        if (jkt.totalMin > timeToMinutes(openTime) + tolerance) {
          status = "TERLAMBAT";
        }
      }

      const noteText = `QR Siswa (dipindai oleh ${operator.name})`;
      let attendanceId: number;

      if (todayRec) {
        await db
          .update(schema.attendances)
          .set({
            checkInTime: now,
            status,
            source: "QR_DYNAMIC",
            notes: noteText,
          })
          .where(eq(schema.attendances.id, todayRec.id));
        attendanceId = todayRec.id;
      } else {
        const [inserted] = await db
          .insert(schema.attendances)
          .values({
            schoolId: school.id,
            userId: studentUser.id,
            date: today,
            checkInTime: now,
            status,
            source: "QR_DYNAMIC",
            notes: noteText,
          })
          .onConflictDoNothing()
          .returning({ id: schema.attendances.id });

        if (!inserted) {
          return NextResponse.json(
            {
              ok: false,
              code: "DUPLICATE",
              message: `${studentUser.name} sudah tercatat presensi masuk hari ini.`,
              studentName: studentUser.name,
            },
            { status: 409 },
          );
        }
        attendanceId = inserted.id;
      }

      const okMsg =
        status === "HADIR"
          ? `${studentUser.name} tercatat HADIR (${jkt.hhmm} WIB)`
          : `${studentUser.name} tercatat TERLAMBAT (${jkt.hhmm} WIB)`;

      await db.insert(schema.qrAttendanceScans).values({
        sessionId: null,
        schoolId: school.id,
        userId: studentUser.id,
        scannedByUserId: operator.id,
        attendanceId,
        direction: "TEACHER_SCANS_STUDENT",
        date: today,
        scanType: "MASUK",
        attendanceStatus: status,
        resultCode: "OK",
        qrSlot: verifiedSlot,
        ipAddress,
        userAgent,
        message: okMsg,
      });

      await recordAudit({
        userId: operator.id,
        schoolId: school.id,
        action: "TEACHER_SCAN_STUDENT_QR",
        entity: "attendances",
        entityId: attendanceId,
        meta: {
          studentUserId: studentUser.id,
          scanType: "MASUK",
          status,
          qrSlot: verifiedSlot,
        },
      });

      revalidatePath("/akademik/absensi/qr");
      revalidatePath("/akademik/absensi/input");
      revalidatePath("/area-siswa/absensi-qr");
      revalidatePath("/area-siswa/belajar");
      revalidatePath("/laporan/absensi");
      revalidatePath("/laporan/siswa/detail");
      revalidatePath("/dashboard");
      revalidatePath("/orangtua/dashboard");

      return NextResponse.json({
        ok: true,
        scanType: "MASUK",
        status,
        timeWib: jkt.hhmm,
        date: today,
        studentName: studentUser.name,
        nis: studentProfile?.nis ?? null,
        classroomName: classroomName ?? "Umum",
        schoolName: school.name,
        scannedBy: operator.name,
        message: okMsg,
      });
    }

    // ==================== HANDLE PULANG ====================
    if (!todayRec || !hasCheckedIn) {
      return NextResponse.json(
        {
          ok: false,
          code: "NOT_CHECKED_IN",
          message: `${studentUser.name} belum tercatat presensi masuk hari ini.`,
          studentName: studentUser.name,
        },
        { status: 400 },
      );
    }

    if (todayRec.checkOutTime) {
      return NextResponse.json(
        {
          ok: false,
          code: "DUPLICATE",
          message: `${studentUser.name} sudah tercatat presensi masuk dan pulang hari ini.`,
          studentName: studentUser.name,
        },
        { status: 409 },
      );
    }

    if (
      d.mode === "AUTO" &&
      todayRec.checkInTime &&
      nowMs - todayRec.checkInTime.getTime() < QR_AUTO_CHECKOUT_COOLDOWN_MS
    ) {
      return NextResponse.json(
        {
          ok: false,
          code: "COOLDOWN",
          message: `${studentUser.name} baru saja dipindai masuk (< 15 menit). Ganti mode ke "Khusus Absen Pulang" atau tunggu jeda.`,
          studentName: studentUser.name,
        },
        { status: 429 },
      );
    }

    if (d.enforceSchedule && rule) {
      const scanOutStart = timeToMinutes(rule.scanOutStart);
      const scanOutEnd = timeToMinutes(rule.scanOutEnd);
      if (jkt.totalMin < scanOutStart) {
        return NextResponse.json(
          {
            ok: false,
            code: "OUTSIDE_SCHEDULE",
            message: `Belum masuk jam presensi pulang (dibuka pukul ${rule.scanOutStart} WIB).`,
          },
          { status: 400 },
        );
      }
      if (jkt.totalMin > scanOutEnd) {
        return NextResponse.json(
          {
            ok: false,
            code: "OUTSIDE_SCHEDULE",
            message: `Jam presensi pulang (${rule.scanOutEnd} WIB) telah berakhir.`,
          },
          { status: 400 },
        );
      }
    }

    await db
      .update(schema.attendances)
      .set({ checkOutTime: now })
      .where(eq(schema.attendances.id, todayRec.id));

    const outStatus = todayRec.status === "TERLAMBAT" ? "TERLAMBAT" : "HADIR";
    const outMsg = `${studentUser.name} tercatat PULANG (${jkt.hhmm} WIB)`;

    await db.insert(schema.qrAttendanceScans).values({
      sessionId: null,
      schoolId: school.id,
      userId: studentUser.id,
      scannedByUserId: operator.id,
      attendanceId: todayRec.id,
      direction: "TEACHER_SCANS_STUDENT",
      date: today,
      scanType: "PULANG",
      attendanceStatus: outStatus,
      resultCode: "OK",
      qrSlot: verifiedSlot,
      ipAddress,
      userAgent,
      message: outMsg,
    });

    await recordAudit({
      userId: operator.id,
      schoolId: school.id,
      action: "TEACHER_SCAN_STUDENT_QR",
      entity: "attendances",
      entityId: todayRec.id,
      meta: {
        studentUserId: studentUser.id,
        scanType: "PULANG",
        status: outStatus,
        qrSlot: verifiedSlot,
      },
    });

    revalidatePath("/akademik/absensi/qr");
    revalidatePath("/akademik/absensi/input");
    revalidatePath("/area-siswa/absensi-qr");
    revalidatePath("/area-siswa/belajar");
    revalidatePath("/laporan/absensi");
    revalidatePath("/laporan/siswa/detail");
    revalidatePath("/dashboard");
    revalidatePath("/orangtua/dashboard");

    return NextResponse.json({
      ok: true,
      scanType: "PULANG",
      status: outStatus,
      timeWib: jkt.hhmm,
      date: today,
      studentName: studentUser.name,
      nis: studentProfile?.nis ?? null,
      classroomName: classroomName ?? "Umum",
      schoolName: school.name,
      scannedBy: operator.name,
      message: outMsg,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, code: "SERVER_ERROR", message: safePgError(err) },
      { status: 500 },
    );
  }
}
