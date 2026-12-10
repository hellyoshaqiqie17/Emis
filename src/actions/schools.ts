"use server";

import { count, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { haversineDistanceKm } from "@/lib/phase6-helpers";
import { SCHOOL_MANAGERS } from "@/lib/roles";
import { positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";

const schoolSchema = z.object({
  name: z.string().trim().min(2, "Nama lembaga minimal 2 karakter."),
  level: z.enum(schema.SCHOOL_LEVELS),
  npsn: z.string().trim().max(16).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  openTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Format jam masuk harus HH:MM (mis. 07:00)."),
  closeTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Format jam pulang harus HH:MM (mis. 14:00)."),
  latitude: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().min(-90).max(90).nullable(),
  ),
  longitude: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().min(-180).max(180).nullable(),
  ),
  zoneRadiusM: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(10).max(50000).nullable(),
  ),
});

export type ActionResult = {
  ok: boolean;
  message: string;
};

function canManageSchool(role: string, targetSchoolId: number | null, userSchoolId: number | null) {
  if ((SCHOOL_MANAGERS as readonly string[]).includes(role)) return true;
  if (role === "ADMIN_LEMBAGA" && targetSchoolId && userSchoolId && targetSchoolId === userSchoolId) {
    return true;
  }
  return false;
}

export async function createSchoolAction(input: unknown): Promise<ActionResult> {
  const current = await requireUser();
  if (!(SCHOOL_MANAGERS as readonly string[]).includes(current.role)) {
    return { ok: false, message: "Hanya Super Admin / Admin Yayasan yang dapat menambah unit lembaga." };
  }

  const parsed = schoolSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  try {
    const [foundation] = await db.select().from(schema.foundations).limit(1);
    if (!foundation) {
      return { ok: false, message: "Data yayasan induk belum tersedia." };
    }

    const [dup] = await db
      .select({ id: schema.schools.id })
      .from(schema.schools)
      .where(sql`lower(trim(${schema.schools.name})) = lower(trim(${parsed.data.name}))`)
      .limit(1);
    if (dup) {
      return {
        ok: false,
        message: `Unit lembaga dengan nama "${parsed.data.name}" sudah terdaftar.`,
      };
    }

    const [created] = await db
      .insert(schema.schools)
      .values({
        foundationId: foundation.id,
        name: parsed.data.name,
        level: parsed.data.level,
        npsn: parsed.data.npsn || null,
        address: parsed.data.address || null,
        openTime: parsed.data.openTime,
        closeTime: parsed.data.closeTime,
        latitude: parsed.data.latitude,
        longitude: parsed.data.longitude,
        zoneRadiusM: parsed.data.zoneRadiusM,
      })
      .returning();

    await recordAudit({
      userId: current.id,
      schoolId: created.id,
      action: "CREATE_SCHOOL",
      entity: "schools",
      entityId: created.id,
      meta: { name: created.name, level: created.level },
    });

    revalidatePath("/", "layout");
    revalidatePath("/master/sekolah");
    revalidatePath("/dashboard");
    return { ok: true, message: `Unit lembaga "${created.name}" berhasil ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function updateSchoolAction(id: number, input: unknown): Promise<ActionResult> {
  const current = await requireUser();
  if (!positiveIntId.safeParse(id).success) {
    return { ok: false, message: "ID lembaga tidak valid." };
  }
  if (!canManageSchool(current.role, id, current.schoolId)) {
    return { ok: false, message: "Anda tidak memiliki izin untuk mengubah unit lembaga ini." };
  }

  const parsed = schoolSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  try {
    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(schema.schools)
        .where(eq(schema.schools.id, id))
        .limit(1);
      if (!existing) return null;

      const [row] = await tx
        .update(schema.schools)
        .set({
          name: parsed.data.name,
          level: parsed.data.level,
          npsn: parsed.data.npsn || null,
          address: parsed.data.address || null,
          openTime: parsed.data.openTime,
          closeTime: parsed.data.closeTime,
          latitude: parsed.data.latitude,
          longitude: parsed.data.longitude,
          zoneRadiusM: parsed.data.zoneRadiusM,
        })
        .where(eq(schema.schools.id, id))
        .returning();

      // Recalculate PPDB zonasi distances when school coordinates change (DEF-025)
      if (
        existing.latitude !== parsed.data.latitude ||
        existing.longitude !== parsed.data.longitude
      ) {
        const applicants = await tx
          .select({
            id: schema.ppdbApplicants.id,
            latitude: schema.ppdbApplicants.latitude,
            longitude: schema.ppdbApplicants.longitude,
          })
          .from(schema.ppdbApplicants)
          .where(eq(schema.ppdbApplicants.schoolId, id));

        for (const app of applicants) {
          const dist =
            parsed.data.latitude != null &&
            parsed.data.longitude != null &&
            app.latitude != null &&
            app.longitude != null
              ? haversineDistanceKm(
                  parsed.data.latitude,
                  parsed.data.longitude,
                  app.latitude,
                  app.longitude,
                )
              : null;
          await tx
            .update(schema.ppdbApplicants)
            .set({ distanceKm: dist })
            .where(eq(schema.ppdbApplicants.id, app.id));
        }
      }

      return row;
    });

    if (!updated) {
      return { ok: false, message: "Lembaga tidak ditemukan." };
    }

    await recordAudit({
      userId: current.id,
      schoolId: id,
      action: "UPDATE_SCHOOL",
      entity: "schools",
      entityId: id,
      meta: { name: updated.name, level: updated.level },
    });

    revalidatePath("/", "layout");
    revalidatePath("/master/sekolah");
    revalidatePath("/ppdb/manage");
    revalidatePath("/ppdb/manage/ranking-zonasi");
    revalidatePath("/dashboard");
    return { ok: true, message: `Profil "${updated.name}" berhasil diperbarui.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteSchoolAction(id: number): Promise<ActionResult> {
  const current = await requireUser();
  if (!positiveIntId.safeParse(id).success) {
    return { ok: false, message: "ID lembaga tidak valid." };
  }
  if (!(SCHOOL_MANAGERS as readonly string[]).includes(current.role)) {
    return { ok: false, message: "Hanya Super Admin / Admin Yayasan yang dapat menghapus unit lembaga." };
  }

  try {
    const [{ totalUsers }] = await db
      .select({ totalUsers: count() })
      .from(schema.users)
      .where(eq(schema.users.schoolId, id));

    if (totalUsers > 0) {
      return {
        ok: false,
        message: `Tidak dapat menghapus: masih terdapat ${totalUsers} akun pengguna yang terhubung ke lembaga ini.`,
      };
    }

    const [deleted] = await db
      .delete(schema.schools)
      .where(eq(schema.schools.id, id))
      .returning();

    if (!deleted) {
      return { ok: false, message: "Lembaga tidak ditemukan." };
    }

    await recordAudit({
      userId: current.id,
      schoolId: id,
      action: "DELETE_SCHOOL",
      entity: "schools",
      entityId: id,
      meta: { name: deleted.name },
    });

    revalidatePath("/", "layout");
    revalidatePath("/master/sekolah");
    revalidatePath("/dashboard");
    return { ok: true, message: `Lembaga "${deleted.name}" telah dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
