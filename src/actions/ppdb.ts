"use server";

import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import {
  computePpdbCompositeScore,
  haversineDistanceKm,
  PPDB_EXAM_STATUSES,
  PPDB_SELECTION_STATUSES,
  PPDB_TRACKS,
  PPDB_VERIF_STATUSES,
} from "@/lib/phase6-helpers";
import { canWriteSchool } from "@/lib/scope-guard";
import { generateUniqueRef, positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";

export type PpdbActionResult = { ok: boolean; message: string };

class TxAbortError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TxAbortError";
  }
}

async function guardRoute(route: string) {
  const user = await requireUser();
  if (!canAccess(user, route)) {
    return { user: null, error: "Anda tidak memiliki izin mengakses modul PPDB." };
  }
  return { user, error: null };
}

function revalidatePpdbPaths() {
  const paths = [
    "/ppdb/manage",
    "/ppdb/manage/verifikasi",
    "/ppdb/manage/ranking-zonasi",
    "/ppdb/manage/gelombang",
    "/ppdb/manage/ujian-seleksi",
    "/spmb/pengaturan",
    "/spmb",
    "/portal-ppdb/dashboard",
  ];
  for (const p of paths) revalidatePath(p);
}

// ==================== GELOMBANG PENDAFTARAN ====================

const waveSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  schoolId: z.coerce.number().int().positive(),
  name: z.string().trim().min(3, "Nama gelombang minimal 3 karakter.").max(140),
  academicYear: z.string().trim().min(4).max(20),
  startDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  quota: z.coerce.number().int().min(1).max(2000),
  registrationFee: z.coerce.number().int().min(0).max(50_000_000),
});

export async function upsertPpdbWaveAction(
  input: unknown,
): Promise<PpdbActionResult> {
  const { user, error } = await guardRoute("/ppdb/manage/gelombang");
  if (!user) return { ok: false, message: error! };

  const parsed = waveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data gelombang tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }
  if (parsed.data.endDate < parsed.data.startDate) {
    return { ok: false, message: "Tanggal selesai gelombang tidak boleh sebelum tanggal mulai." };
  }

  try {
    if (parsed.data.id) {
      const [existing] = await db
        .select()
        .from(schema.ppdbWaves)
        .where(eq(schema.ppdbWaves.id, parsed.data.id))
        .limit(1);
      if (!existing) return { ok: false, message: "Gelombang tidak ditemukan." };
      if (!canWriteSchool(user, existing.schoolId)) {
        return { ok: false, message: "Gelombang berada di luar unit sekolah Anda." };
      }
      await db
        .update(schema.ppdbWaves)
        .set({
          name: parsed.data.name,
          academicYear: parsed.data.academicYear,
          startDate: parsed.data.startDate,
          endDate: parsed.data.endDate,
          quota: parsed.data.quota,
          registrationFee: parsed.data.registrationFee,
        })
        .where(eq(schema.ppdbWaves.id, existing.id));

      await recordAudit({
        userId: user.id,
        schoolId: existing.schoolId,
        action: "UPDATE_PPDB_WAVE",
        entity: "ppdb_waves",
        entityId: existing.id,
      });
      revalidatePpdbPaths();
      return { ok: true, message: `Gelombang "${parsed.data.name}" diperbarui.` };
    }

    const [created] = await db
      .insert(schema.ppdbWaves)
      .values({
        schoolId: parsed.data.schoolId,
        name: parsed.data.name,
        academicYear: parsed.data.academicYear,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        quota: parsed.data.quota,
        registrationFee: parsed.data.registrationFee,
        isActive: true,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_PPDB_WAVE",
      entity: "ppdb_waves",
      entityId: created.id,
    });
    revalidatePpdbPaths();
    return { ok: true, message: `Gelombang "${created.name}" ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function togglePpdbWaveAction(id: number): Promise<PpdbActionResult> {
  const { user, error } = await guardRoute("/ppdb/manage/gelombang");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID gelombang tidak valid." };

  try {
    const [wave] = await db
      .select()
      .from(schema.ppdbWaves)
      .where(eq(schema.ppdbWaves.id, id))
      .limit(1);
    if (!wave) return { ok: false, message: "Gelombang tidak ditemukan." };
    if (!canWriteSchool(user, wave.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db
      .update(schema.ppdbWaves)
      .set({ isActive: !wave.isActive })
      .where(eq(schema.ppdbWaves.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: wave.schoolId,
      action: "TOGGLE_PPDB_WAVE",
      entity: "ppdb_waves",
      entityId: id,
    });
    revalidatePpdbPaths();
    return {
      ok: true,
      message: !wave.isActive ? "Gelombang diaktifkan." : "Gelombang ditutup sementara.",
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deletePpdbWaveAction(id: number): Promise<PpdbActionResult> {
  const { user, error } = await guardRoute("/ppdb/manage/gelombang");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID gelombang tidak valid." };

  try {
    const [wave] = await db
      .select()
      .from(schema.ppdbWaves)
      .where(eq(schema.ppdbWaves.id, id))
      .limit(1);
    if (!wave) return { ok: false, message: "Gelombang tidak ditemukan." };
    if (!canWriteSchool(user, wave.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db.delete(schema.ppdbWaves).where(eq(schema.ppdbWaves.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: wave.schoolId,
      action: "DELETE_PPDB_WAVE",
      entity: "ppdb_waves",
      entityId: id,
    });
    revalidatePpdbPaths();
    return { ok: true, message: `Gelombang "${wave.name}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== PENGATURAN SYARAT & ZONASI PPDB ====================

const optionalCoord = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
  z.number().finite().optional(),
);

const settingsSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  isOpen: z.boolean(),
  maxZoneRadiusKm: z.coerce.number().min(0.5).max(100),
  minAverageScore: z.coerce.number().min(0).max(100),
  requireKk: z.boolean(),
  requireAkta: z.boolean(),
  requireRapor: z.boolean(),
  requirePhoto: z.boolean(),
  announcementNote: z.string().trim().max(500).optional(),
  schoolLat: optionalCoord.refine((v) => v === undefined || (v >= -90 && v <= 90), {
    message: "Latitude sekolah harus antara -90 dan 90.",
  }),
  schoolLng: optionalCoord.refine((v) => v === undefined || (v >= -180 && v <= 180), {
    message: "Longitude sekolah harus antara -180 dan 180.",
  }),
});

export async function savePpdbSettingsAction(
  input: unknown,
): Promise<PpdbActionResult> {
  const { user, error } = await guardRoute("/spmb/pengaturan");
  if (!user) return { ok: false, message: error! };

  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Pengaturan PPDB tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(schema.ppdbSettings)
        .values({
          schoolId: parsed.data.schoolId,
          isOpen: parsed.data.isOpen,
          maxZoneRadiusKm: parsed.data.maxZoneRadiusKm,
          minAverageScore: parsed.data.minAverageScore,
          requireKk: parsed.data.requireKk,
          requireAkta: parsed.data.requireAkta,
          requireRapor: parsed.data.requireRapor,
          requirePhoto: parsed.data.requirePhoto,
          announcementNote: parsed.data.announcementNote || null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: schema.ppdbSettings.schoolId,
          set: {
            isOpen: parsed.data.isOpen,
            maxZoneRadiusKm: parsed.data.maxZoneRadiusKm,
            minAverageScore: parsed.data.minAverageScore,
            requireKk: parsed.data.requireKk,
            requireAkta: parsed.data.requireAkta,
            requireRapor: parsed.data.requireRapor,
            requirePhoto: parsed.data.requirePhoto,
            announcementNote: parsed.data.announcementNote || null,
            updatedAt: new Date(),
          },
        });

      if (parsed.data.schoolLat !== undefined && parsed.data.schoolLng !== undefined) {
        await tx
          .update(schema.schools)
          .set({
            latitude: parsed.data.schoolLat,
            longitude: parsed.data.schoolLng,
            zoneRadiusM: Math.round(parsed.data.maxZoneRadiusKm * 1000),
          })
          .where(eq(schema.schools.id, parsed.data.schoolId));

        // Recalculate applicant distances when school coordinates update (DEF-025)
        const applicants = await tx
          .select({
            id: schema.ppdbApplicants.id,
            latitude: schema.ppdbApplicants.latitude,
            longitude: schema.ppdbApplicants.longitude,
          })
          .from(schema.ppdbApplicants)
          .where(eq(schema.ppdbApplicants.schoolId, parsed.data.schoolId));

        for (const app of applicants) {
          if (app.latitude != null && app.longitude != null) {
            const dist = haversineDistanceKm(
              parsed.data.schoolLat,
              parsed.data.schoolLng,
              app.latitude,
              app.longitude,
            );
            await tx
              .update(schema.ppdbApplicants)
              .set({ distanceKm: dist })
              .where(eq(schema.ppdbApplicants.id, app.id));
          }
        }
      }
    });

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "SAVE_PPDB_SETTINGS",
      entity: "ppdb_settings",
      entityId: parsed.data.schoolId,
    });
    revalidatePpdbPaths();
    return { ok: true, message: "Pengaturan syarat & zonasi PPDB unit disimpan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== PENDAFTAR, VERIFIKASI & SELEKSI ZONASI ====================

const applicantSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  waveId: z.coerce.number().int().positive().optional().nullable(),
  fullName: z.string().trim().min(2, "Nama calon siswa wajib diisi.").max(140),
  nisn: z.string().trim().max(32).optional(),
  gender: z.enum(["L", "P"]),
  originSchool: z.string().trim().min(2, "Asal sekolah wajib diisi.").max(160),
  track: z.enum(PPDB_TRACKS).default("ZONASI"),
  parentName: z.string().trim().min(2, "Nama wali wajib diisi.").max(120),
  parentPhone: z.string().trim().min(6, "Nomor WhatsApp wajib diisi.").max(32),
  address: z.string().trim().min(5, "Alamat lengkap wajib diisi.").max(300),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  reportScore: z.coerce.number().min(0).max(100).default(80),
});

export async function createPpdbApplicantAction(
  input: unknown,
): Promise<PpdbActionResult> {
  const { user, error } = await guardRoute("/ppdb/manage");
  if (!user) return { ok: false, message: error! };

  const parsed = applicantSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data pendaftar tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    if (parsed.data.waveId) {
      const [wave] = await db
        .select({ id: schema.ppdbWaves.id })
        .from(schema.ppdbWaves)
        .where(
          and(
            eq(schema.ppdbWaves.id, parsed.data.waveId),
            eq(schema.ppdbWaves.schoolId, parsed.data.schoolId),
          ),
        )
        .limit(1);
      if (!wave) return { ok: false, message: "Gelombang pendaftaran bukan milik unit sekolah ini." };
    }

    const [school] = await db
      .select()
      .from(schema.schools)
      .where(eq(schema.schools.id, parsed.data.schoolId))
      .limit(1);

    const distanceKm =
      school?.latitude != null &&
      school?.longitude != null &&
      parsed.data.latitude != null &&
      parsed.data.longitude != null
        ? haversineDistanceKm(
            school.latitude,
            school.longitude,
            parsed.data.latitude,
            parsed.data.longitude,
          )
        : null;

    const regNo = generateUniqueRef("PPDB");
    const [created] = await db
      .insert(schema.ppdbApplicants)
      .values({
        schoolId: parsed.data.schoolId,
        waveId: parsed.data.waveId ?? null,
        registrationNo: regNo,
        fullName: parsed.data.fullName,
        nisn: parsed.data.nisn || null,
        gender: parsed.data.gender,
        originSchool: parsed.data.originSchool,
        track: parsed.data.track,
        parentName: parsed.data.parentName,
        parentPhone: parsed.data.parentPhone,
        address: parsed.data.address,
        latitude: parsed.data.latitude ?? null,
        longitude: parsed.data.longitude ?? null,
        distanceKm,
        reportScore: parsed.data.reportScore,
        verificationStatus: "PENDING",
        selectionStatus: "MENUNGGU",
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_PPDB_APPLICANT",
      entity: "ppdb_applicants",
      entityId: created.id,
      meta: { registrationNo: regNo },
    });
    revalidatePpdbPaths();
    return { ok: true, message: `Pendaftar ${created.fullName} (${regNo}) ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const verifySchema = z.object({
  id: z.coerce.number().int().positive(),
  docKk: z.boolean(),
  docAkta: z.boolean(),
  docRapor: z.boolean(),
  docPhoto: z.boolean(),
  verificationStatus: z.enum(PPDB_VERIF_STATUSES),
  verificationNote: z.string().trim().max(400).optional(),
});

export async function verifyPpdbApplicantAction(
  input: unknown,
): Promise<PpdbActionResult> {
  const { user, error } = await guardRoute("/ppdb/manage/verifikasi");
  if (!user) return { ok: false, message: error! };

  const parsed = verifySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Data verifikasi tidak valid." };
  }

  try {
    const [app] = await db
      .select()
      .from(schema.ppdbApplicants)
      .where(eq(schema.ppdbApplicants.id, parsed.data.id))
      .limit(1);
    if (!app) return { ok: false, message: "Pendaftar tidak ditemukan." };
    if (!canWriteSchool(user, app.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db
      .update(schema.ppdbApplicants)
      .set({
        docKk: parsed.data.docKk,
        docAkta: parsed.data.docAkta,
        docRapor: parsed.data.docRapor,
        docPhoto: parsed.data.docPhoto,
        verificationStatus: parsed.data.verificationStatus,
        verificationNote: parsed.data.verificationNote || null,
      })
      .where(eq(schema.ppdbApplicants.id, app.id));

    await recordAudit({
      userId: user.id,
      schoolId: app.schoolId,
      action: "VERIFY_PPDB_APPLICANT",
      entity: "ppdb_applicants",
      entityId: app.id,
      meta: { status: parsed.data.verificationStatus },
    });
    revalidatePpdbPaths();
    return {
      ok: true,
      message: `Berkas ${app.fullName} ditandai ${parsed.data.verificationStatus}.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const selectionUpdateSchema = z.object({
  id: z.coerce.number().int().positive(),
  selectionStatus: z.enum(PPDB_SELECTION_STATUSES),
  cbtScore: z.coerce.number().min(0).max(100).optional().nullable(),
});

export async function updatePpdbSelectionAction(
  input: unknown,
): Promise<PpdbActionResult> {
  const { user, error } = await guardRoute("/ppdb/manage/ranking-zonasi");
  if (!user) return { ok: false, message: error! };

  const parsed = selectionUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Status seleksi tidak valid." };
  }

  try {
    const [app] = await db
      .select()
      .from(schema.ppdbApplicants)
      .where(eq(schema.ppdbApplicants.id, parsed.data.id))
      .limit(1);
    if (!app) return { ok: false, message: "Pendaftar tidak ditemukan." };
    if (!canWriteSchool(user, app.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db
      .update(schema.ppdbApplicants)
      .set({
        selectionStatus: parsed.data.selectionStatus,
        cbtScore:
          parsed.data.cbtScore !== undefined ? parsed.data.cbtScore : app.cbtScore,
      })
      .where(eq(schema.ppdbApplicants.id, app.id));

    await recordAudit({
      userId: user.id,
      schoolId: app.schoolId,
      action: "UPDATE_PPDB_SELECTION",
      entity: "ppdb_applicants",
      entityId: app.id,
      meta: { selectionStatus: parsed.data.selectionStatus },
    });
    revalidatePpdbPaths();
    return {
      ok: true,
      message: `Status seleksi ${app.fullName} diubah menjadi ${parsed.data.selectionStatus}.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function autoRankZonasiAction(
  schoolId: number,
  waveId?: number | null,
): Promise<PpdbActionResult> {
  const { user, error } = await guardRoute("/ppdb/manage/ranking-zonasi");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(schoolId).success || !canWriteSchool(user, schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }
  if (waveId !== undefined && waveId !== null && !positiveIntId.safeParse(waveId).success) {
    return { ok: false, message: "ID gelombang tidak valid." };
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [[setting], [wave], [{ cbtExamCount }], verified] = await Promise.all([
        tx
          .select()
          .from(schema.ppdbSettings)
          .where(eq(schema.ppdbSettings.schoolId, schoolId))
          .limit(1),
        waveId
          ? tx
              .select()
              .from(schema.ppdbWaves)
              .where(and(eq(schema.ppdbWaves.id, waveId), eq(schema.ppdbWaves.schoolId, schoolId)))
              .limit(1)
          : tx
              .select()
              .from(schema.ppdbWaves)
              .where(and(eq(schema.ppdbWaves.schoolId, schoolId), eq(schema.ppdbWaves.isActive, true)))
              .limit(1),
        tx
          .select({ cbtExamCount: count() })
          .from(schema.ppdbSelectionExams)
          .where(eq(schema.ppdbSelectionExams.schoolId, schoolId)),
        tx
          .select()
          .from(schema.ppdbApplicants)
          .where(
            and(
              eq(schema.ppdbApplicants.schoolId, schoolId),
              eq(schema.ppdbApplicants.verificationStatus, "VERIFIED"),
            ),
          ),
      ]);

      if (waveId && !wave) {
        throw new TxAbortError("Gelombang pendaftaran bukan milik unit sekolah ini.");
      }

      const candidates = waveId ? verified.filter((a) => a.waveId === waveId) : verified;
      if (candidates.length === 0) {
        throw new TxAbortError("Belum ada pendaftar berstatus VERIFIED untuk diperingkat.");
      }

      const maxZoneRadiusKm = setting?.maxZoneRadiusKm ?? 5;
      const quota = wave?.quota ?? 60;
      const reserveQuota = Math.max(1, Math.ceil(quota * 0.2));
      const requireCbt = cbtExamCount > 0;

      const ranked = [...candidates]
        .map((app) => ({
          app,
          score: computePpdbCompositeScore({
            track: app.track,
            distanceKm: app.distanceKm,
            maxZoneRadiusKm,
            reportScore: app.reportScore,
            cbtScore: app.cbtScore,
            requireCbt,
          }),
        }))
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          const distA = a.app.distanceKm ?? 999999;
          const distB = b.app.distanceKm ?? 999999;
          if (distA !== distB) return distA - distB;
          return a.app.id - b.app.id;
        });

      for (let i = 0; i < ranked.length; i += 1) {
        const nextStatus =
          i < quota
            ? "DITERIMA"
            : i < quota + reserveQuota
              ? "CADANGAN"
              : "TIDAK_LULUS";
        await tx
          .update(schema.ppdbApplicants)
          .set({ selectionStatus: nextStatus })
          .where(eq(schema.ppdbApplicants.id, ranked[i].app.id));
      }

      return { count: ranked.length, quota };
    });

    await recordAudit({
      userId: user.id,
      schoolId,
      action: "AUTO_RANK_PPDB_ZONASI",
      entity: "ppdb_applicants",
      entityId: schoolId,
      meta: result,
    });
    revalidatePpdbPaths();
    return {
      ok: true,
      message: `Pemeringkatan otomatis selesai untuk ${result.count} pendaftar terverifikasi (Kuota ${result.quota}).`,
    };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== UJIAN SELEKSI PPDB ====================

const selectionExamSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  waveId: z.coerce.number().int().positive().optional().nullable(),
  cbtExamId: z.coerce.number().int().positive().optional().nullable(),
  title: z.string().trim().min(3, "Judul ujian seleksi wajib diisi.").max(180),
  examDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().trim().regex(/^\d{2}:\d{2}$/),
  durationMinutes: z.coerce.number().int().min(10).max(300),
  passingScore: z.coerce.number().int().min(1).max(100),
  roomName: z.string().trim().max(120).optional(),
  status: z.enum(PPDB_EXAM_STATUSES).default("TERJADWAL"),
});

export async function createPpdbSelectionExamAction(
  input: unknown,
): Promise<PpdbActionResult> {
  const { user, error } = await guardRoute("/ppdb/manage/ujian-seleksi");
  if (!user) return { ok: false, message: error! };

  const parsed = selectionExamSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data jadwal ujian tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    // Verify waveId and cbtExamId belong to schoolId (DEF-014)
    if (parsed.data.waveId) {
      const [wave] = await db
        .select({ id: schema.ppdbWaves.id })
        .from(schema.ppdbWaves)
        .where(
          and(
            eq(schema.ppdbWaves.id, parsed.data.waveId),
            eq(schema.ppdbWaves.schoolId, parsed.data.schoolId),
          ),
        )
        .limit(1);
      if (!wave) return { ok: false, message: "Gelombang pendaftaran bukan milik unit sekolah ini." };
    }
    if (parsed.data.cbtExamId) {
      const [cbt] = await db
        .select({ id: schema.cbtExams.id })
        .from(schema.cbtExams)
        .where(
          and(
            eq(schema.cbtExams.id, parsed.data.cbtExamId),
            eq(schema.cbtExams.schoolId, parsed.data.schoolId),
          ),
        )
        .limit(1);
      if (!cbt) return { ok: false, message: "Jadwal CBT bukan milik unit sekolah ini." };
    }

    const [created] = await db
      .insert(schema.ppdbSelectionExams)
      .values({
        schoolId: parsed.data.schoolId,
        waveId: parsed.data.waveId ?? null,
        cbtExamId: parsed.data.cbtExamId ?? null,
        title: parsed.data.title,
        examDate: parsed.data.examDate,
        startTime: parsed.data.startTime,
        durationMinutes: parsed.data.durationMinutes,
        passingScore: parsed.data.passingScore,
        roomName: parsed.data.roomName || null,
        status: parsed.data.status,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_PPDB_EXAM",
      entity: "ppdb_selection_exams",
      entityId: created.id,
    });
    revalidatePpdbPaths();
    return { ok: true, message: `Jadwal ujian "${created.title}" ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deletePpdbSelectionExamAction(
  id: number,
): Promise<PpdbActionResult> {
  const { user, error } = await guardRoute("/ppdb/manage/ujian-seleksi");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID jadwal ujian tidak valid." };

  try {
    const [exam] = await db
      .select()
      .from(schema.ppdbSelectionExams)
      .where(eq(schema.ppdbSelectionExams.id, id))
      .limit(1);
    if (!exam) return { ok: false, message: "Jadwal ujian tidak ditemukan." };
    if (!canWriteSchool(user, exam.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db.delete(schema.ppdbSelectionExams).where(eq(schema.ppdbSelectionExams.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: exam.schoolId,
      action: "DELETE_PPDB_EXAM",
      entity: "ppdb_selection_exams",
      entityId: id,
    });
    revalidatePpdbPaths();
    return { ok: true, message: `Jadwal ujian "${exam.title}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
