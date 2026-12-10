import { and, eq, ne } from "drizzle-orm";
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
  hashDeviceToken,
  haversineMeters,
  parseQrScanInput,
  QR_AUTO_CHECKOUT_COOLDOWN_MS,
  verifyQrPin,
  verifyQrSlotToken,
} from "@/lib/qr-attendance";
import { safePgError } from "@/lib/security";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const scanBodySchema = z.object({
  rawInput: z.string().trim().min(4).max(180),
  deviceId: z.string().trim().max(128).optional().nullable(),
  latitude: z.number().finite().min(-90).max(90).optional().nullable(),
  longitude: z.number().finite().min(-180).max(180).optional().nullable(),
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

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, code: "UNAUTHORIZED", message: "Sesi login Anda telah berakhir. Silakan login ulang." },
      { status: 401 },
    );
  }
  if (!canAccess(user, "/area-siswa/absensi-qr")) {
    return NextResponse.json(
      { ok: false, code: "FORBIDDEN", message: "Akun Anda tidak memiliki akses scan QR siswa." },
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

  const parsedBody = scanBodySchema.safeParse(bodyJson);
  if (!parsedBody.success) {
    return NextResponse.json(
      { ok: false, code: "BAD_REQUEST", message: "Data QR tidak valid." },
      { status: 400 },
    );
  }

  const { rawInput, deviceId, latitude, longitude } = parsedBody.data;
  const parsedInput = parseQrScanInput(rawInput);
  if (!parsedInput) {
    return NextResponse.json(
      {
        ok: false,
        code: "INVALID_FORMAT",
        message: "QR Code tidak dikenali. Pastikan memindai QR Absensi resmi dari layar guru/admin.",
      },
      { status: 400 },
    );
  }

  const now = new Date();
  const nowMs = now.getTime();
  const today = todayIsoDate(now);
  const jkt = jakartaTimeParts(now);
  const ipAddress = extractClientIp(request);
  const userAgent = request.headers.get("user-agent")?.slice(0, 255) ?? null;

  try {
    // Load student profile & classroom if role is SISWA
    const [studentProfile] =
      user.role === "SISWA"
        ? await db
            .select({
              id: schema.studentProfiles.id,
              nis: schema.studentProfiles.nis,
              classroomId: schema.studentProfiles.classroomId,
            })
            .from(schema.studentProfiles)
            .where(eq(schema.studentProfiles.userId, user.id))
            .limit(1)
        : [];

    let session: schema.QrAttendanceSession | undefined;
    let verifiedSlot: number | null = null;

    if (parsedInput.kind === "QR") {
      const [found] = await db
        .select()
        .from(schema.qrAttendanceSessions)
        .where(eq(schema.qrAttendanceSessions.sessionCode, parsedInput.sessionCode))
        .limit(1);

      if (!found) {
        return NextResponse.json(
          {
            ok: false,
            code: "SESSION_NOT_FOUND",
            message: "Sesi QR tidak ditemukan. Minta guru/admin membuat sesi QR hari ini.",
          },
          { status: 404 },
        );
      }
      session = found;

      const verify = verifyQrSlotToken({
        session,
        slot: parsedInput.slot,
        sig: parsedInput.sig,
        nowMs,
      });

      if (!verify.ok) {
        // Log rejected attempt for anti-fraud visibility when student belongs to same school
        if (user.role === "SISWA" && user.schoolId === session.schoolId) {
          const deviceHash = hashDeviceToken(deviceId, session.schoolId, today);
          await db.insert(schema.qrAttendanceScans).values({
            sessionId: session.id,
            schoolId: session.schoolId,
            userId: user.id,
            direction: "STUDENT_SCANS_SESSION",
            date: today,
            scanType: session.mode === "PULANG" ? "PULANG" : "MASUK",
            attendanceStatus: "REJECTED",
            resultCode: verify.code,
            qrSlot: parsedInput.slot,
            deviceHash,
            ipAddress,
            userAgent,
            message: verify.message,
          });
        }
        return NextResponse.json(
          { ok: false, code: verify.code, message: verify.message },
          { status: 400 },
        );
      }
      verifiedSlot = verify.slot;
    } else {
      // 6-digit rotating backup PIN mode
      const targetSchoolId = user.schoolId;
      const candidateSessions = targetSchoolId
        ? await db
            .select()
            .from(schema.qrAttendanceSessions)
            .where(
              and(
                eq(schema.qrAttendanceSessions.schoolId, targetSchoolId),
                eq(schema.qrAttendanceSessions.date, today),
                eq(schema.qrAttendanceSessions.status, "ACTIVE"),
              ),
            )
        : await db
            .select()
            .from(schema.qrAttendanceSessions)
            .where(
              and(
                eq(schema.qrAttendanceSessions.date, today),
                eq(schema.qrAttendanceSessions.status, "ACTIVE"),
              ),
            );

      // Filter by classroom match for SISWA before verifying PIN
      const eligible = candidateSessions.filter((s) => {
        if (user.role !== "SISWA") return true;
        if (s.classroomId === null) return true;
        return studentProfile?.classroomId === s.classroomId;
      });

      for (const candidate of eligible) {
        const verify = verifyQrPin({
          session: candidate,
          pin: parsedInput.pin,
          nowMs,
        });
        if (verify.ok) {
          session = candidate;
          verifiedSlot = verify.slot;
          break;
        }
      }

      if (!session || verifiedSlot === null) {
        return NextResponse.json(
          {
            ok: false,
            code: "EXPIRED_QR",
            message:
              "Kode 6-digit salah atau sudah kedaluwarsa (berganti setiap 10 detik). Lihat kode terbaru di layar guru.",
          },
          { status: 400 },
        );
      }
    }

    const [school] = await db
      .select()
      .from(schema.schools)
      .where(eq(schema.schools.id, session.schoolId))
      .limit(1);
    if (!school) {
      return NextResponse.json(
        { ok: false, code: "SCHOOL_NOT_FOUND", message: "Data lembaga tidak ditemukan." },
        { status: 404 },
      );
    }

    const [sessionClass] = session.classroomId
      ? await db
          .select({ name: schema.classrooms.name })
          .from(schema.classrooms)
          .where(eq(schema.classrooms.id, session.classroomId))
          .limit(1)
      : [];

    // Admin / Management Preview Mode (does not corrupt student attendance table)
    if (user.role !== "SISWA") {
      return NextResponse.json({
        ok: true,
        previewOnly: true,
        scanType: session.mode === "PULANG" ? "PULANG" : "MASUK",
        status: "HADIR",
        timeWib: jkt.hhmm,
        date: today,
        schoolName: school.name,
        classroomName: sessionClass?.name ?? "Semua Kelas",
        sessionTitle: session.title,
        studentName: `${user.name} (Mode Pratinjau Admin)`,
        message:
          "Verifikasi kriptografi QR 10 detik berhasil (Mode Pratinjau Admin — data presensi siswa tidak diubah).",
      });
    }

    // Tenant isolation check
    if (!user.schoolId || user.schoolId !== session.schoolId) {
      return NextResponse.json(
        {
          ok: false,
          code: "WRONG_SCHOOL",
          message: "QR Code ini milik unit lembaga lain di luar sekolah Anda.",
        },
        { status: 403 },
      );
    }

    const deviceHash = hashDeviceToken(deviceId, session.schoolId, today);

    // Classroom isolation check
    if (
      session.classroomId !== null &&
      studentProfile?.classroomId !== session.classroomId
    ) {
      const msg = `QR ini khusus untuk kelas ${sessionClass?.name ?? "tertentu"}, bukan kelas Anda.`;
      await db.insert(schema.qrAttendanceScans).values({
        sessionId: session.id,
        schoolId: session.schoolId,
        userId: user.id,
        date: today,
        scanType: session.mode === "PULANG" ? "PULANG" : "MASUK",
        attendanceStatus: "REJECTED",
        resultCode: "WRONG_CLASS",
        qrSlot: verifiedSlot,
        deviceHash,
        ipAddress,
        userAgent,
        message: msg,
      });
      return NextResponse.json(
        { ok: false, code: "WRONG_CLASS", message: msg },
        { status: 403 },
      );
    }

    // Optional GPS Geofence check
    let distanceMeters: number | null = null;
    if (session.requireGps && school.latitude !== null && school.longitude !== null) {
      if (typeof latitude !== "number" || typeof longitude !== "number") {
        return NextResponse.json(
          {
            ok: false,
            code: "GPS_REQUIRED",
            message:
              "Sesi ini mewajibkan verifikasi lokasi GPS sekolah. Aktifkan izin lokasi di browser HP Anda lalu coba lagi.",
          },
          { status: 400 },
        );
      }
      distanceMeters = haversineMeters(
        latitude,
        longitude,
        school.latitude,
        school.longitude,
      );
      const maxRadius = Math.max(30, school.zoneRadiusM || 150);
      if (distanceMeters > maxRadius) {
        const msg = `Lokasi Anda terlalu jauh (${distanceMeters} m dari sekolah, batas maksimal ${maxRadius} m).`;
        await db.insert(schema.qrAttendanceScans).values({
          sessionId: session.id,
          schoolId: session.schoolId,
          userId: user.id,
          date: today,
          scanType: session.mode === "PULANG" ? "PULANG" : "MASUK",
          attendanceStatus: "REJECTED",
          resultCode: "OUT_OF_RADIUS",
          qrSlot: verifiedSlot,
          deviceHash,
          ipAddress,
          userAgent,
          distanceMeters,
          message: msg,
        });
        return NextResponse.json(
          { ok: false, code: "OUT_OF_RADIUS", message: msg },
          { status: 403 },
        );
      }
    }

    // Resolve student's classroom grade level for operational rule lookup
    let studentClassroomName: string | null = sessionClass?.name ?? null;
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
        studentClassroomName = cls.name;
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
          eq(schema.attendances.userId, user.id),
          eq(schema.attendances.date, today),
        ),
      )
      .limit(1);

    if (todayRec && (todayRec.status === "IZIN" || todayRec.status === "SAKIT")) {
      return NextResponse.json(
        {
          ok: false,
          code: "ALREADY_LEAVE",
          message: `Status Anda hari ini sudah tercatat ${todayRec.status}. Hubungi wali kelas/TU jika ingin mengubah.`,
        },
        { status: 409 },
      );
    }

    const hasCheckedIn = Boolean(
      todayRec && !(todayRec.status === "ALPA" && !todayRec.checkInTime),
    );
    const targetScanType: "MASUK" | "PULANG" =
      session.mode === "MASUK"
        ? "MASUK"
        : session.mode === "PULANG"
          ? "PULANG"
          : hasCheckedIn
            ? "PULANG"
            : "MASUK";

    // Anti-Titip-Absen Device Lock: block using one device for multiple students in the same session
    if (session.preventMultiAccountDevice && deviceHash) {
      const [conflict] = await db
        .select({ id: schema.qrAttendanceScans.id })
        .from(schema.qrAttendanceScans)
        .where(
          and(
            eq(schema.qrAttendanceScans.sessionId, session.id),
            eq(schema.qrAttendanceScans.scanType, targetScanType),
            eq(schema.qrAttendanceScans.resultCode, "OK"),
            eq(schema.qrAttendanceScans.deviceHash, deviceHash),
            ne(schema.qrAttendanceScans.userId, user.id),
          ),
        )
        .limit(1);

      if (conflict) {
        const msg =
          "Perangkat ini sudah dipakai untuk presensi siswa lain pada sesi ini (proteksi anti titip absen).";
        await db.insert(schema.qrAttendanceScans).values({
          sessionId: session.id,
          schoolId: session.schoolId,
          userId: user.id,
          date: today,
          scanType: targetScanType,
          attendanceStatus: "REJECTED",
          resultCode: "SHARED_DEVICE",
          qrSlot: verifiedSlot,
          deviceHash,
          ipAddress,
          userAgent,
          distanceMeters,
          message: msg,
        });
        return NextResponse.json(
          { ok: false, code: "SHARED_DEVICE", message: msg },
          { status: 403 },
        );
      }
    }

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
            message: `Anda sudah tercatat presensi masuk hari ini (pukul ${inStr} WIB, status ${todayRec.status}).`,
          },
          { status: 409 },
        );
      }

      if (session.enforceSchedule && rule) {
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
              message: `Batas waktu scan masuk (${rule.scanInEnd} WIB) telah berakhir. Hubungi guru/TU.`,
            },
            { status: 400 },
          );
        }
      }

      let status: "HADIR" | "TERLAMBAT" = "HADIR";
      if (session.lateAfterTime) {
        if (jkt.totalMin > timeToMinutes(session.lateAfterTime)) {
          status = "TERLAMBAT";
        }
      } else if (session.enforceSchedule) {
        const openTime = rule?.openTime ?? school.openTime;
        const tolerance = rule?.lateToleranceMin ?? 15;
        if (jkt.totalMin > timeToMinutes(openTime) + tolerance) {
          status = "TERLAMBAT";
        }
      }

      const noteText = `QR Dinamis (${session.sessionCode})${distanceMeters !== null ? ` · GPS ${distanceMeters}m` : ""}`;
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
            userId: user.id,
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
              message: "Presensi masuk Anda hari ini sudah tercatat sebelumnya.",
            },
            { status: 409 },
          );
        }
        attendanceId = inserted.id;
      }

      const okMsg =
        status === "HADIR"
          ? "Presensi Masuk Berhasil (Tepat Waktu)"
          : "Presensi Masuk Tercatat (Terlambat)";

      await db.insert(schema.qrAttendanceScans).values({
        sessionId: session.id,
        schoolId: school.id,
        userId: user.id,
        attendanceId,
        date: today,
        scanType: "MASUK",
        attendanceStatus: status,
        resultCode: "OK",
        qrSlot: verifiedSlot,
        deviceHash,
        ipAddress,
        userAgent,
        distanceMeters,
        message: okMsg,
      });

      await recordAudit({
        userId: user.id,
        schoolId: school.id,
        action: "SCAN_QR_ATTENDANCE",
        entity: "attendances",
        entityId: attendanceId,
        meta: {
          sessionId: session.id,
          sessionCode: session.sessionCode,
          scanType: "MASUK",
          status,
          qrSlot: verifiedSlot,
        },
      });

      revalidatePath("/area-siswa/belajar");
      revalidatePath("/area-siswa/absensi-qr");
      revalidatePath("/akademik/absensi/qr");
      revalidatePath("/akademik/absensi/input");
      revalidatePath("/laporan/absensi");
      revalidatePath("/laporan/siswa/detail");
      revalidatePath("/orangtua/dashboard");
      revalidatePath("/dashboard");

      return NextResponse.json({
        ok: true,
        scanType: "MASUK",
        status,
        timeWib: jkt.hhmm,
        date: today,
        schoolName: school.name,
        classroomName: studentClassroomName ?? "Umum",
        sessionTitle: session.title,
        studentName: user.name,
        message: okMsg,
      });
    }

    // ==================== HANDLE PULANG ====================
    if (!todayRec || !hasCheckedIn) {
      return NextResponse.json(
        {
          ok: false,
          code: "NOT_CHECKED_IN",
          message:
            "Anda belum tercatat presensi masuk hari ini. Lakukan scan masuk terlebih dahulu atau hubungi guru.",
        },
        { status: 400 },
      );
    }

    if (todayRec.checkOutTime) {
      return NextResponse.json(
        {
          ok: false,
          code: "DUPLICATE",
          message: "Anda sudah tercatat presensi masuk dan pulang hari ini.",
        },
        { status: 409 },
      );
    }

    if (
      session.mode === "AUTO" &&
      todayRec.checkInTime &&
      nowMs - todayRec.checkInTime.getTime() < QR_AUTO_CHECKOUT_COOLDOWN_MS
    ) {
      return NextResponse.json(
        {
          ok: false,
          code: "COOLDOWN",
          message:
            "Anda baru saja melakukan presensi masuk (< 15 menit). Tunggu jeda sebelum scan pulang.",
        },
        { status: 429 },
      );
    }

    if (session.enforceSchedule && rule) {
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
    const outMsg = "Presensi Pulang Berhasil Tercatat";

    await db.insert(schema.qrAttendanceScans).values({
      sessionId: session.id,
      schoolId: school.id,
      userId: user.id,
      attendanceId: todayRec.id,
      date: today,
      scanType: "PULANG",
      attendanceStatus: outStatus,
      resultCode: "OK",
      qrSlot: verifiedSlot,
      deviceHash,
      ipAddress,
      userAgent,
      distanceMeters,
      message: outMsg,
    });

    await recordAudit({
      userId: user.id,
      schoolId: school.id,
      action: "SCAN_QR_ATTENDANCE",
      entity: "attendances",
      entityId: todayRec.id,
      meta: {
        sessionId: session.id,
        sessionCode: session.sessionCode,
        scanType: "PULANG",
        status: outStatus,
        qrSlot: verifiedSlot,
      },
    });

    revalidatePath("/area-siswa/belajar");
    revalidatePath("/area-siswa/absensi-qr");
    revalidatePath("/akademik/absensi/qr");
    revalidatePath("/laporan/absensi");
    revalidatePath("/dashboard");

    return NextResponse.json({
      ok: true,
      scanType: "PULANG",
      status: outStatus,
      timeWib: jkt.hhmm,
      date: today,
      schoolName: school.name,
      classroomName: studentClassroomName ?? "Umum",
      sessionTitle: session.title,
      studentName: user.name,
      message: outMsg,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, code: "SERVER_ERROR", message: safePgError(err) },
      { status: 500 },
    );
  }
}
