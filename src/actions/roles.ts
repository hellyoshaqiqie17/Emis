"use server";

import { and, count, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import {
  ADMIN_LEMBAGA_RESTRICTED_PATHS,
  extractAllowedBasePaths,
  sanitizeAllowedPaths,
} from "@/lib/nav";
import { ROLES, USER_MANAGERS, type Role } from "@/lib/roles";
import { positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";

export type CustomRoleRow = {
  id: number;
  name: string;
  code: string;
  description: string | null;
  scope: "GLOBAL" | "UNIT";
  schoolId: number | null;
  schoolName: string | null;
  allowedPaths: string[];
  isActive: boolean;
  assignedCount: number;
  createdAt: string;
  updatedAt: string;
};

export type RoleActionResult = {
  ok: boolean;
  message: string;
  id?: number;
};

const roleFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama role minimal 2 karakter.")
    .max(80, "Nama role maksimal 80 karakter."),
  code: z
    .string()
    .trim()
    .min(2, "Kode role minimal 2 karakter.")
    .max(48, "Kode role maksimal 48 karakter.")
    .transform((v) =>
      v
        .toUpperCase()
        .replace(/[^A-Z0-9_-]+/g, "_")
        .replace(/^_+|_+$/g, ""),
    )
    .refine(
      (v) => /^[A-Z0-9_-]{2,48}$/.test(v),
      "Kode role hanya boleh huruf kapital, angka, garis bawah (_), atau tanda hubung (-).",
    ),
  description: z
    .string()
    .trim()
    .max(300, "Deskripsi maksimal 300 karakter.")
    .optional()
    .or(z.literal("")),
  scope: z.enum(["GLOBAL", "UNIT"]),
  schoolId: z.preprocess(
    (v) =>
      v === "" || v === "ALL_UNIT_TEMPLATE" || v === null || v === undefined
        ? null
        : Number(v),
    z.number().int().positive().nullable(),
  ),
  allowedPaths: z
    .array(z.string())
    .min(1, "Pilih minimal 1 modul atau sub-halaman akses."),
  isActive: z.boolean().default(true),
});

function isBuiltInRoleManager(current: {
  role: Role;
  customRoleId: number | null;
  customAllowedPaths: string[] | null;
}): boolean {
  return (
    (USER_MANAGERS as readonly string[]).includes(current.role) &&
    current.customRoleId === null &&
    current.customAllowedPaths === null
  );
}

export async function createCustomRoleAction(
  input: unknown,
): Promise<RoleActionResult> {
  const current = await requireUser();
  if (!isBuiltInRoleManager(current)) {
    return {
      ok: false,
      message: "Anda tidak memiliki izin mengelola role khusus.",
    };
  }

  const parsed = roleFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data role tidak valid.",
    };
  }

  const data = parsed.data;
  if ((ROLES as readonly string[]).includes(data.code)) {
    return {
      ok: false,
      message: `Kode "${data.code}" merupakan kode role bawaan sistem. Gunakan kode lain.`,
    };
  }

  const sanitizedPaths = sanitizeAllowedPaths(data.allowedPaths);
  if (sanitizedPaths.length === 0) {
    return {
      ok: false,
      message: "Pilih minimal 1 modul atau sub-halaman akses yang valid.",
    };
  }

  let effectiveScope: "GLOBAL" | "UNIT" = data.scope;
  let effectiveSchoolId: number | null =
    data.scope === "GLOBAL" ? null : data.schoolId;

  if (current.role === "ADMIN_LEMBAGA") {
    if (!current.schoolId) {
      return {
        ok: false,
        message: "Akun Admin Lembaga belum terhubung ke unit sekolah.",
      };
    }
    if (
      data.scope !== "UNIT" ||
      (data.schoolId !== null && data.schoolId !== current.schoolId)
    ) {
      return {
        ok: false,
        message:
          "Admin Lembaga hanya dapat membuat role tingkat unit pada lembaganya sendiri.",
      };
    }
    if (
      extractAllowedBasePaths(sanitizedPaths).some((href) =>
        ADMIN_LEMBAGA_RESTRICTED_PATHS.has(href),
      )
    ) {
      return {
        ok: false,
        message:
          "Admin Lembaga tidak dapat memberikan akses ke modul Yayasan atau IT.",
      };
    }
    effectiveScope = "UNIT";
    effectiveSchoolId = current.schoolId;
  }

  try {
    if (effectiveSchoolId !== null) {
      const [school] = await db
        .select({ id: schema.schools.id })
        .from(schema.schools)
        .where(eq(schema.schools.id, effectiveSchoolId))
        .limit(1);
      if (!school) {
        return { ok: false, message: "Unit lembaga tidak ditemukan." };
      }
    }

    const [dupCode] = await db
      .select({ id: schema.customRoles.id })
      .from(schema.customRoles)
      .where(eq(schema.customRoles.code, data.code))
      .limit(1);
    if (dupCode) {
      return {
        ok: false,
        message: `Kode role "${data.code}" sudah digunakan.`,
      };
    }

    const [created] = await db
      .insert(schema.customRoles)
      .values({
        name: data.name,
        code: data.code,
        description: data.description || null,
        scope: effectiveScope,
        schoolId: effectiveSchoolId,
        allowedPaths: sanitizedPaths,
        isActive: data.isActive,
      })
      .returning();

    await recordAudit({
      userId: current.id,
      schoolId: effectiveSchoolId,
      action: "CREATE_CUSTOM_ROLE",
      entity: "custom_roles",
      entityId: created.id,
      meta: {
        name: created.name,
        code: created.code,
        scope: effectiveScope,
        allowedCount: extractAllowedBasePaths(sanitizedPaths).length,
      },
    });

    revalidatePath("/roles");
    revalidatePath("/users");
    revalidatePath("/dashboard");
    return {
      ok: true,
      id: created.id,
      message: `Role khusus "${created.name}" (${extractAllowedBasePaths(sanitizedPaths).length} modul) berhasil dibuat.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function updateCustomRoleAction(
  id: number,
  input: unknown,
): Promise<RoleActionResult> {
  const current = await requireUser();
  if (!isBuiltInRoleManager(current)) {
    return {
      ok: false,
      message: "Anda tidak memiliki izin mengelola role khusus.",
    };
  }
  if (!positiveIntId.safeParse(id).success) {
    return { ok: false, message: "ID role tidak valid." };
  }

  const parsed = roleFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data role tidak valid.",
    };
  }

  const data = parsed.data;
  if ((ROLES as readonly string[]).includes(data.code)) {
    return {
      ok: false,
      message: `Kode "${data.code}" merupakan kode role bawaan sistem. Gunakan kode lain.`,
    };
  }

  const sanitizedPaths = sanitizeAllowedPaths(data.allowedPaths);
  if (sanitizedPaths.length === 0) {
    return {
      ok: false,
      message: "Pilih minimal 1 modul atau sub-halaman akses yang valid.",
    };
  }

  try {
    const [target] = await db
      .select()
      .from(schema.customRoles)
      .where(eq(schema.customRoles.id, id))
      .limit(1);
    if (!target) {
      return { ok: false, message: "Role khusus tidak ditemukan." };
    }

    let effectiveScope: "GLOBAL" | "UNIT" = data.scope;
    let effectiveSchoolId: number | null =
      data.scope === "GLOBAL" ? null : data.schoolId;

    if (current.role === "ADMIN_LEMBAGA") {
      if (
        !current.schoolId ||
        target.scope !== "UNIT" ||
        target.schoolId !== current.schoolId
      ) {
        return {
          ok: false,
          message:
            "Anda hanya dapat mengubah role unit pada lembaga Anda sendiri.",
        };
      }
      if (
        data.scope !== "UNIT" ||
        (data.schoolId !== null && data.schoolId !== current.schoolId)
      ) {
        return {
          ok: false,
          message:
            "Admin Lembaga tidak dapat mengubah cakupan role ke tingkat Global atau unit lain.",
        };
      }
      if (
        extractAllowedBasePaths(sanitizedPaths).some((href) =>
          ADMIN_LEMBAGA_RESTRICTED_PATHS.has(href),
        )
      ) {
        return {
          ok: false,
          message:
            "Admin Lembaga tidak dapat memberikan akses ke modul Yayasan atau IT.",
        };
      }
      effectiveScope = "UNIT";
      effectiveSchoolId = current.schoolId;
    }

    if (effectiveSchoolId !== null) {
      const [school] = await db
        .select({ id: schema.schools.id })
        .from(schema.schools)
        .where(eq(schema.schools.id, effectiveSchoolId))
        .limit(1);
      if (!school) {
        return { ok: false, message: "Unit lembaga tidak ditemukan." };
      }
    }

    const [dupCode] = await db
      .select({ id: schema.customRoles.id })
      .from(schema.customRoles)
      .where(
        and(eq(schema.customRoles.code, data.code), ne(schema.customRoles.id, id)),
      )
      .limit(1);
    if (dupCode) {
      return {
        ok: false,
        message: `Kode role "${data.code}" sudah digunakan.`,
      };
    }

    const assignedUsers = await db
      .select({
        id: schema.users.id,
        schoolId: schema.users.schoolId,
      })
      .from(schema.users)
      .where(eq(schema.users.customRoleId, id));

    if (
      target.scope === "GLOBAL" &&
      effectiveScope === "UNIT" &&
      effectiveSchoolId === null &&
      assignedUsers.length > 0 &&
      assignedUsers.some((u) => u.schoolId === null)
    ) {
      return {
        ok: false,
        message:
          "Pilih unit lembaga spesifik untuk memindahkan akun aktif ke cakupan Unit.",
      };
    }

    await db.transaction(async (tx) => {
      await tx
        .update(schema.customRoles)
        .set({
          name: data.name,
          code: data.code,
          description: data.description || null,
          scope: effectiveScope,
          schoolId: effectiveSchoolId,
          allowedPaths: sanitizedPaths,
          isActive: data.isActive,
          updatedAt: new Date(),
        })
        .where(eq(schema.customRoles.id, id));

      const nextBaseRole: Role =
        effectiveScope === "GLOBAL" ? "DIREKTUR" : "TATA_USAHA";

      for (const member of assignedUsers) {
        const nextMemberSchoolId =
          effectiveScope === "GLOBAL"
            ? null
            : (effectiveSchoolId ?? member.schoolId);

        await tx
          .update(schema.users)
          .set({
            role: nextBaseRole,
            schoolId: nextMemberSchoolId,
            tokenVersion: sql`${schema.users.tokenVersion} + 1`,
          })
          .where(eq(schema.users.id, member.id));
      }
    });

    await recordAudit({
      userId: current.id,
      schoolId: effectiveSchoolId,
      action: "UPDATE_CUSTOM_ROLE",
      entity: "custom_roles",
      entityId: id,
      meta: {
        name: data.name,
        code: data.code,
        scope: effectiveScope,
        allowedCount: sanitizedPaths.length,
        rotatedUsers: assignedUsers.length,
      },
    });

    revalidatePath("/roles");
    revalidatePath("/users");
    revalidatePath("/dashboard");
    return {
      ok: true,
      id,
      message: `Role "${data.name}" berhasil diperbarui (${sanitizedPaths.length} modul aktif).`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function toggleCustomRoleStatusAction(
  id: number,
): Promise<RoleActionResult> {
  const current = await requireUser();
  if (!isBuiltInRoleManager(current)) {
    return {
      ok: false,
      message: "Anda tidak memiliki izin mengelola role khusus.",
    };
  }
  if (!positiveIntId.safeParse(id).success) {
    return { ok: false, message: "ID role tidak valid." };
  }

  try {
    const [target] = await db
      .select()
      .from(schema.customRoles)
      .where(eq(schema.customRoles.id, id))
      .limit(1);
    if (!target) {
      return { ok: false, message: "Role khusus tidak ditemukan." };
    }

    if (
      current.role === "ADMIN_LEMBAGA" &&
      (target.scope !== "UNIT" || target.schoolId !== current.schoolId)
    ) {
      return { ok: false, message: "Di luar cakupan lembaga Anda." };
    }

    const nextActive = !target.isActive;
    await db.transaction(async (tx) => {
      await tx
        .update(schema.customRoles)
        .set({
          isActive: nextActive,
          updatedAt: new Date(),
        })
        .where(eq(schema.customRoles.id, id));

      await tx
        .update(schema.users)
        .set({
          tokenVersion: sql`${schema.users.tokenVersion} + 1`,
        })
        .where(eq(schema.users.customRoleId, id));
    });

    await recordAudit({
      userId: current.id,
      schoolId: target.schoolId,
      action: "TOGGLE_CUSTOM_ROLE",
      entity: "custom_roles",
      entityId: id,
      meta: { code: target.code, isActive: nextActive },
    });

    revalidatePath("/roles");
    revalidatePath("/users");
    return {
      ok: true,
      id,
      message: `Role "${target.name}" ${nextActive ? "diaktifkan" : "dinonaktifkan"}.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteCustomRoleAction(
  id: number,
): Promise<RoleActionResult> {
  const current = await requireUser();
  if (!isBuiltInRoleManager(current)) {
    return {
      ok: false,
      message: "Anda tidak memiliki izin menghapus role khusus.",
    };
  }
  if (!positiveIntId.safeParse(id).success) {
    return { ok: false, message: "ID role tidak valid." };
  }

  try {
    const [target] = await db
      .select()
      .from(schema.customRoles)
      .where(eq(schema.customRoles.id, id))
      .limit(1);
    if (!target) {
      return { ok: false, message: "Role khusus tidak ditemukan." };
    }

    if (
      current.role === "ADMIN_LEMBAGA" &&
      (target.scope !== "UNIT" || target.schoolId !== current.schoolId)
    ) {
      return { ok: false, message: "Di luar cakupan lembaga Anda." };
    }

    const [usageRow] = await db
      .select({ total: count() })
      .from(schema.users)
      .where(eq(schema.users.customRoleId, id));
    const assignedCount = Number(usageRow?.total ?? 0);
    if (assignedCount > 0) {
      return {
        ok: false,
        message: `Role tidak dapat dihapus karena masih digunakan oleh ${assignedCount} akun. Pindahkan atau hapus akun terkait terlebih dahulu.`,
      };
    }

    await db.delete(schema.customRoles).where(eq(schema.customRoles.id, id));

    await recordAudit({
      userId: current.id,
      schoolId: target.schoolId,
      action: "DELETE_CUSTOM_ROLE",
      entity: "custom_roles",
      entityId: id,
      meta: { name: target.name, code: target.code },
    });

    revalidatePath("/roles");
    revalidatePath("/users");
    return {
      ok: true,
      id,
      message: `Role khusus "${target.name}" telah dihapus.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
