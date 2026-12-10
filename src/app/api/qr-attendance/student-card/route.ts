import { and, asc, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db, schema } from "@/db";
import { canAccess } from "@/lib/nav";
import { todayIsoDate } from "@/lib/phase1-constants";
import { signStudentStaticQr } from "@/lib/qr-attendance";
import { canWriteSchool, resolveQuerySchoolId } from "@/lib/scope-guard";
import { positiveIntId } from "@/lib/security";
import { getActiveSchoolScope, getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

function formatWibTime(date: Date | null): string | null {
  if (!date) return null;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, message: "Sesi login diperlukan." },
      { status: 401 },
    );
  }
  const canViewCard =
    canAccess(user, "/area-siswa/absensi-qr") ||
    canAccess(user, "/akademik/absensi/qr") ||
    canAccess(user, "/master/siswa");
  if (!canViewCard) {
    return NextResponse.json(
      { ok: false, message: "Akses ditolak." },
      { status: 403 },
    );
  }

  let targetUserId: number | null = null;
  let targetSchoolId: number | null = null;
  let targetName = user.name;
  const isPreview = user.role !== "SISWA";

  if (user.role === "SISWA") {
    if (!user.schoolId) {
      return NextResponse.json(
        { ok: false, message: "Akun siswa belum terdaftar pada unit lembaga." },
        { status: 400 },
      );
    }
    targetUserId = user.id;
    targetSchoolId = user.schoolId;
  } else {
    // Admin / Guru / Management preview & export mode: resolve requested or first scoped student
    const reqParam = request.nextUrl.searchParams.get("studentUserId");
    const parsedReq = reqParam ? positiveIntId.safeParse(reqParam) : null;
    if (parsedReq?.success) {
      const [found] = await db
        .select({
          id: schema.users.id,
          name: schema.users.name,
          role: schema.users.role,
          schoolId: schema.users.schoolId,
          isActive: schema.users.isActive,
        })
        .from(schema.users)
        .where(eq(schema.users.id, parsedReq.data))
        .limit(1);
      if (
        !found ||
        found.role !== "SISWA" ||
        !found.isActive ||
        !found.schoolId ||
        !canWriteSchool(user, found.schoolId)
      ) {
        return NextResponse.json(
          { ok: false, message: "Siswa tidak ditemukan dalam cakupan Anda." },
          { status: 404 },
        );
      }
      targetUserId = found.id;
      targetSchoolId = found.schoolId;
      targetName = found.name;
    } else {
      const activeScope = await getActiveSchoolScope(user);
      const { global, schoolId } = resolveQuerySchoolId(user, activeScope);
      const [first] = schoolId
        ? await db
            .select({
              id: schema.users.id,
              name: schema.users.name,
              schoolId: schema.users.schoolId,
            })
            .from(schema.users)
            .where(
              and(
                eq(schema.users.role, "SISWA"),
                eq(schema.users.isActive, true),
                eq(schema.users.schoolId, schoolId),
              ),
            )
            .orderBy(asc(schema.users.name))
            .limit(1)
        : global
          ? await db
              .select({
                id: schema.users.id,
                name: schema.users.name,
                schoolId: schema.users.schoolId,
              })
              .from(schema.users)
              .where(
                and(eq(schema.users.role, "SISWA"), eq(schema.users.isActive, true)),
              )
              .orderBy(asc(schema.users.name))
              .limit(1)
          : [];

      if (!first || !first.schoolId) {
        return NextResponse.json(
          { ok: false, message: "Belum ada akun siswa aktif untuk kartu QR." },
          { status: 404 },
        );
      }
      targetUserId = first.id;
      targetSchoolId = first.schoolId;
      targetName = first.name;
    }
  }

  const nowMs = Date.now();
  const today = todayIsoDate(new Date(nowMs));

  const [schoolRows, profileRows, todayAttRows] = await Promise.all([
    db
      .select({ name: schema.schools.name })
      .from(schema.schools)
      .where(eq(schema.schools.id, targetSchoolId))
      .limit(1),
    db
      .select({
        nis: schema.studentProfiles.nis,
        classroomId: schema.studentProfiles.classroomId,
        classroomName: schema.classrooms.name,
      })
      .from(schema.studentProfiles)
      .leftJoin(
        schema.classrooms,
        eq(schema.studentProfiles.classroomId, schema.classrooms.id),
      )
      .where(eq(schema.studentProfiles.userId, targetUserId))
      .limit(1),
    db
      .select()
      .from(schema.attendances)
      .where(
        and(
          eq(schema.attendances.schoolId, targetSchoolId),
          eq(schema.attendances.userId, targetUserId),
          eq(schema.attendances.date, today),
        ),
      )
      .limit(1),
  ]);

  const staticQr = signStudentStaticQr({
    id: targetUserId,
    schoolId: targetSchoolId,
  });

  const att = todayAttRows[0] ?? null;

  return NextResponse.json(
    {
      ok: true,
      mode: "STATIC",
      isPreview,
      dateIso: today,
      student: {
        userId: targetUserId,
        name: targetName,
        nis: profileRows[0]?.nis ?? null,
        classroomName: profileRows[0]?.classroomName ?? null,
        schoolId: targetSchoolId,
        schoolName: schoolRows[0]?.name ?? "Lembaga",
      },
      staticQr: {
        token: staticQr.token,
        cardPin: staticQr.cardPin,
      },
      todayAtt: att
        ? {
            status: att.status,
            source: att.source,
            checkInWib: formatWibTime(att.checkInTime),
            checkOutWib: formatWibTime(att.checkOutTime),
            notes: att.notes,
          }
        : null,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    },
  );
}
