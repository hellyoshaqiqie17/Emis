import { desc, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db, schema } from "@/db";
import { canAccess } from "@/lib/nav";
import { todayIsoDate } from "@/lib/phase1-constants";
import { buildRotatingQrPayload } from "@/lib/qr-attendance";
import { canWriteSchool } from "@/lib/scope-guard";
import { positiveIntId } from "@/lib/security";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, message: "Sesi login diperlukan." },
      { status: 401 },
    );
  }
  if (!canAccess(user, "/akademik/absensi/qr")) {
    return NextResponse.json(
      { ok: false, message: "Anda tidak memiliki izin mengakses generator QR absensi." },
      { status: 403 },
    );
  }

  const parsedId = positiveIntId.safeParse(
    request.nextUrl.searchParams.get("sessionId"),
  );
  if (!parsedId.success) {
    return NextResponse.json(
      { ok: false, message: "Parameter sessionId tidak valid." },
      { status: 400 },
    );
  }
  const sessionId = parsedId.data;

  const [session] = await db
    .select()
    .from(schema.qrAttendanceSessions)
    .where(eq(schema.qrAttendanceSessions.id, sessionId))
    .limit(1);

  if (!session) {
    return NextResponse.json(
      { ok: false, message: "Sesi QR tidak ditemukan." },
      { status: 404 },
    );
  }
  if (!canWriteSchool(user, session.schoolId)) {
    return NextResponse.json(
      { ok: false, message: "Sesi berada di luar cakupan lembaga Anda." },
      { status: 403 },
    );
  }

  const [schoolRow, classroomRow, scanRows] = await Promise.all([
    db
      .select({ name: schema.schools.name })
      .from(schema.schools)
      .where(eq(schema.schools.id, session.schoolId))
      .limit(1),
    session.classroomId
      ? db
          .select({ name: schema.classrooms.name })
          .from(schema.classrooms)
          .where(eq(schema.classrooms.id, session.classroomId))
          .limit(1)
      : Promise.resolve([]),
    db
      .select({
        id: schema.qrAttendanceScans.id,
        userId: schema.qrAttendanceScans.userId,
        userName: schema.users.name,
        userRole: schema.users.role,
        nis: schema.studentProfiles.nis,
        classroomName: schema.classrooms.name,
        scanType: schema.qrAttendanceScans.scanType,
        attendanceStatus: schema.qrAttendanceScans.attendanceStatus,
        resultCode: schema.qrAttendanceScans.resultCode,
        distanceMeters: schema.qrAttendanceScans.distanceMeters,
        message: schema.qrAttendanceScans.message,
        scannedAt: schema.qrAttendanceScans.scannedAt,
      })
      .from(schema.qrAttendanceScans)
      .innerJoin(schema.users, eq(schema.qrAttendanceScans.userId, schema.users.id))
      .leftJoin(
        schema.studentProfiles,
        eq(schema.studentProfiles.userId, schema.users.id),
      )
      .leftJoin(
        schema.classrooms,
        eq(schema.studentProfiles.classroomId, schema.classrooms.id),
      )
      .where(eq(schema.qrAttendanceScans.sessionId, session.id))
      .orderBy(desc(schema.qrAttendanceScans.scannedAt))
      .limit(40),
  ]);

  const nowMs = Date.now();
  const isToday = session.date === todayIsoDate(new Date(nowMs));
  const rotating =
    session.status === "ACTIVE" && isToday
      ? buildRotatingQrPayload(session, nowMs)
      : null;

  let totalOk = 0;
  let hadir = 0;
  let terlambat = 0;
  let pulang = 0;
  let rejected = 0;

  for (const r of scanRows) {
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
      serverNowMs: nowMs,
      isToday,
      session: {
        id: session.id,
        schoolId: session.schoolId,
        schoolName: schoolRow[0]?.name ?? "Lembaga",
        classroomId: session.classroomId,
        classroomName: classroomRow[0]?.name ?? null,
        date: session.date,
        sessionCode: session.sessionCode,
        title: session.title,
        mode: session.mode,
        rotationSeconds: session.rotationSeconds,
        lateAfterTime: session.lateAfterTime,
        enforceSchedule: session.enforceSchedule,
        preventMultiAccountDevice: session.preventMultiAccountDevice,
        requireGps: session.requireGps,
        status: session.status,
      },
      rotating,
      stats: { totalOk, hadir, terlambat, pulang, rejected },
      recentScans: scanRows.map((r) => ({
        id: r.id,
        userName: r.userName,
        userRole: r.userRole,
        nis: r.nis ?? null,
        classroomName: r.classroomName ?? null,
        scanType: r.scanType,
        attendanceStatus: r.attendanceStatus,
        resultCode: r.resultCode,
        distanceMeters: r.distanceMeters,
        message: r.message,
        scannedAtIso: r.scannedAt.toISOString(),
        timeWib: new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }).format(r.scannedAt),
      })),
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    },
  );
}
