"use server";

import bcrypt from "bcryptjs";
import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import {
  ADMIN_LEMBAGA_RESTRICTED_PATHS,
  extractAllowedBasePaths,
  sanitizeAllowedPaths,
} from "@/lib/nav";
import { isGlobalRole, ROLES, USER_MANAGERS, type Role } from "@/lib/roles";
import { positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";

const createUserSchema = z.object({
  name: z.string().trim().min(2, "Nama lengkap minimal 2 karakter."),
  username: z
    .string()
    .trim()
    .min(3, "Username minimal 3 karakter.")
    .max(64)
    .regex(/^[a-zA-Z0-9._-]+$/, "Username hanya boleh huruf, angka, titik, _ atau -."),
  email: z.string().trim().email("Format email tidak valid.").optional().or(z.literal("")),
  password: z.string().min(6, "Kata sandi minimal 6 karakter."),
  role: z.enum(ROLES),
  customRoleId: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable().optional().default(null),
  ),
  accessMode: z.enum(["role", "custom_menus"]).optional().default("role"),
  customScope: z.enum(["UNIT", "GLOBAL"]).optional().default("UNIT"),
  customAllowedPaths: z.array(z.string()).nullable().optional().default(null),
  schoolId: z.preprocess(
    (v) => (v === "" || v === "all" || v === null || v === undefined ? null : Number(v)),
    z.number().int().positive().nullable(),
  ),
  rfid: z.string().trim().max(64).optional().or(z.literal("")),
  phone: z.string().trim().max(32).optional().or(z.literal("")),
  isActive: z.boolean().default(true),
});

const updateUserSchema = createUserSchema.extend({
  password: z.string().min(6, "Kata sandi minimal 6 karakter.").optional().or(z.literal("")),
});

export type UserActionResult = {
  ok: boolean;
  message: string;
};

function isBuiltInUserManager(current: {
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

function sameSortedStringArray(
  a: readonly string[] | null | undefined,
  b: readonly string[] | null | undefined,
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((val, i) => val === sb[i]);
}

function canAdminLembagaAccessTarget(
  current: { role: Role; schoolId: number | null },
  target: { role: Role; schoolId: number | null },
): boolean {
  if (current.role !== "ADMIN_LEMBAGA") return true;
  if (current.schoolId === null) return false;
  if (isGlobalRole(target.role)) return false;
  return target.schoolId !== null && target.schoolId === current.schoolId;
}

async function resolveUserRoleAndSchool(
  current: { role: Role; schoolId: number | null },
  input: {
    role: Role;
    customRoleId: number | null;
    accessMode: "role" | "custom_menus";
    customScope: "UNIT" | "GLOBAL";
    customAllowedPaths: string[] | null;
    schoolId: number | null;
  },
  existingCustomRoleId?: number | null,
): Promise<
  | {
      ok: true;
      effectiveRole: Role;
      effectiveCustomRoleId: number | null;
      effectiveCustomAllowedPaths: string[] | null;
      effectiveSchoolId: number | null;
    }
  | { ok: false; message: string }
> {
  if (input.accessMode === "custom_menus") {
    const sanitized = sanitizeAllowedPaths(input.customAllowedPaths ?? []);
    if (sanitized.length === 0) {
      return {
        ok: false,
        message: "Pilih minimal 1 menu atau sub-bagian yang dapat diakses.",
      };
    }

    let effectiveScope: "UNIT" | "GLOBAL" = input.customScope;
    let effectiveSchoolId: number | null =
      effectiveScope === "GLOBAL" ? null : input.schoolId;

    if (current.role === "ADMIN_LEMBAGA") {
      if (current.schoolId === null) {
        return { ok: false, message: "Akun Admin Lembaga Anda belum terikat ke unit sekolah." };
      }
      if (input.customScope !== "UNIT") {
        return {
          ok: false,
          message: "Admin Lembaga tidak dapat membuat akun akses tingkat Yayasan/Global.",
        };
      }
      if (
        extractAllowedBasePaths(sanitized).some((href) =>
          ADMIN_LEMBAGA_RESTRICTED_PATHS.has(href),
        )
      ) {
        return {
          ok: false,
          message: "Admin Lembaga tidak dapat memberikan akses ke modul Yayasan atau IT.",
        };
      }
      effectiveScope = "UNIT";
      effectiveSchoolId = current.schoolId;
    } else if (effectiveScope === "UNIT" && !effectiveSchoolId) {
      return {
        ok: false,
        message: "Pilih unit lembaga untuk akun akses khusus tingkat unit.",
      };
    }

    if (effectiveSchoolId !== null) {
      const [school] = await db
        .select({ id: schema.schools.id })
        .from(schema.schools)
        .where(eq(schema.schools.id, effectiveSchoolId))
        .limit(1);
      if (!school) return { ok: false, message: "Unit lembaga tidak ditemukan." };
    }

    return {
      ok: true,
      effectiveRole: effectiveScope === "GLOBAL" ? "DIREKTUR" : "TATA_USAHA",
      effectiveCustomRoleId: null,
      effectiveCustomAllowedPaths: sanitized,
      effectiveSchoolId,
    };
  }

  if (input.customRoleId !== null) {
    const [customRole] = await db
      .select()
      .from(schema.customRoles)
      .where(eq(schema.customRoles.id, input.customRoleId))
      .limit(1);

    if (!customRole) {
      return { ok: false, message: "Role khusus tidak ditemukan." };
    }
    if (!customRole.isActive && input.customRoleId !== existingCustomRoleId) {
      return { ok: false, message: "Role khusus tersebut sedang nonaktif." };
    }

    if (current.role === "ADMIN_LEMBAGA") {
      if (current.schoolId === null) {
        return { ok: false, message: "Akun Admin Lembaga Anda belum terikat ke unit sekolah." };
      }
      if (customRole.scope !== "UNIT" || customRole.schoolId !== current.schoolId) {
        return {
          ok: false,
          message: "Admin Lembaga hanya dapat menetapkan role khusus unit pada lembaganya sendiri.",
        };
      }
    }

    const effectiveRole: Role = customRole.scope === "GLOBAL" ? "DIREKTUR" : "TATA_USAHA";
    const effectiveSchoolId =
      customRole.scope === "GLOBAL"
        ? null
        : customRole.schoolId ?? (current.role === "ADMIN_LEMBAGA" ? current.schoolId : input.schoolId);

    if (customRole.scope === "UNIT" && !effectiveSchoolId) {
      return { ok: false, message: "Pilih unit lembaga untuk akun role khusus tingkat sekolah." };
    }

    if (effectiveSchoolId !== null) {
      const [school] = await db
        .select({ id: schema.schools.id })
        .from(schema.schools)
        .where(eq(schema.schools.id, effectiveSchoolId))
        .limit(1);
      if (!school) return { ok: false, message: "Unit lembaga tidak ditemukan." };
    }

    return {
      ok: true,
      effectiveRole,
      effectiveCustomRoleId: customRole.id,
      effectiveCustomAllowedPaths: null,
      effectiveSchoolId,
    };
  }

  if (input.role === "SUPER_ADMIN" && current.role !== "SUPER_ADMIN") {
    return { ok: false, message: "Hanya Super Admin yang dapat menetapkan role Super Admin." };
  }

  let effectiveSchoolId = input.schoolId;
  if (current.role === "ADMIN_LEMBAGA") {
    if (current.schoolId === null) {
      return { ok: false, message: "Akun Admin Lembaga Anda belum terikat ke unit sekolah." };
    }
    if (isGlobalRole(input.role)) {
      return { ok: false, message: "Admin Lembaga tidak dapat menetapkan role tingkat Yayasan/IT." };
    }
    effectiveSchoolId = current.schoolId;
  } else if (!isGlobalRole(input.role) && !effectiveSchoolId) {
    return { ok: false, message: "Pilih unit lembaga untuk role tingkat sekolah." };
  } else if (isGlobalRole(input.role)) {
    effectiveSchoolId = null;
  }

  if (effectiveSchoolId !== null) {
    const [school] = await db
      .select({ id: schema.schools.id })
      .from(schema.schools)
      .where(eq(schema.schools.id, effectiveSchoolId))
      .limit(1);
    if (!school) return { ok: false, message: "Unit lembaga tidak ditemukan." };
  }

  return {
    ok: true,
    effectiveRole: input.role,
    effectiveCustomRoleId: null,
    effectiveCustomAllowedPaths: null,
    effectiveSchoolId,
  };
}

export async function createUserAction(input: unknown): Promise<UserActionResult> {
  const current = await requireUser();
  if (!isBuiltInUserManager(current)) {
    return { ok: false, message: "Anda tidak memiliki izin mengelola pengguna." };
  }

  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  const data = parsed.data;
  const username = data.username.toLowerCase();
  const email = data.email ? data.email.toLowerCase() : null;
  const rfid = data.rfid ? data.rfid : null;

  try {
    const resolved = await resolveUserRoleAndSchool(current, {
      role: data.role as Role,
      customRoleId: data.customRoleId ?? null,
      accessMode: data.accessMode,
      customScope: data.customScope,
      customAllowedPaths: data.customAllowedPaths ?? null,
      schoolId: data.schoolId,
    });
    if (!resolved.ok) {
      return { ok: false, message: resolved.message };
    }
    const {
      effectiveRole,
      effectiveCustomRoleId,
      effectiveCustomAllowedPaths,
      effectiveSchoolId,
    } = resolved;

    const [dupUsername] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.username, username))
      .limit(1);
    if (dupUsername) {
      return { ok: false, message: `Username "${username}" sudah digunakan.` };
    }

    if (email) {
      const [dupEmail] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.email, email))
        .limit(1);
      if (dupEmail) {
        return { ok: false, message: `Email "${email}" sudah terdaftar.` };
      }
    }

    if (rfid) {
      const [dupRfid] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.rfid, rfid))
        .limit(1);
      if (dupRfid) {
        return { ok: false, message: `Kartu RFID "${rfid}" sudah terpasang ke akun lain.` };
      }
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const [created] = await db
      .insert(schema.users)
      .values({
        name: data.name,
        username,
        email,
        passwordHash,
        role: effectiveRole,
        customRoleId: effectiveCustomRoleId,
        customAllowedPaths: effectiveCustomAllowedPaths,
        schoolId: effectiveSchoolId,
        rfid,
        phone: data.phone || null,
        isActive: data.isActive,
        hasCustomPassword: true,
      })
      .returning();

    await recordAudit({
      userId: current.id,
      schoolId: created.schoolId,
      action: "CREATE_USER",
      entity: "users",
      entityId: created.id,
      meta: {
        username: created.username,
        role: created.role,
        customRoleId: created.customRoleId,
        customAllowedCount: effectiveCustomAllowedPaths?.length ?? 0,
        schoolId: created.schoolId,
      },
    });

    revalidatePath("/users");
    revalidatePath("/roles");
    revalidatePath("/dashboard");
    return { ok: true, message: `Akun "${created.name}" (${created.username}) berhasil dibuat.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function updateUserAction(id: number, input: unknown): Promise<UserActionResult> {
  const current = await requireUser();
  if (!isBuiltInUserManager(current)) {
    return { ok: false, message: "Anda tidak memiliki izin mengelola pengguna." };
  }

  const idCheck = positiveIntId.safeParse(id);
  if (!idCheck.success) return { ok: false, message: "ID pengguna tidak valid." };

  const parsed = updateUserSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  const data = parsed.data;
  const username = data.username.toLowerCase();
  const email = data.email ? data.email.toLowerCase() : null;
  const rfid = data.rfid ? data.rfid : null;

  if (id === current.id && !data.isActive) {
    return { ok: false, message: "Anda tidak dapat menonaktifkan akun sendiri." };
  }

  try {
    const [target] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, id))
      .limit(1);

    if (!target) {
      return { ok: false, message: "Pengguna tidak ditemukan." };
    }

    if (!canAdminLembagaAccessTarget(current, target)) {
      return { ok: false, message: "Anda hanya dapat mengedit pengguna pada lembaga Anda." };
    }

    if (target.role === "SUPER_ADMIN" && current.role !== "SUPER_ADMIN") {
      return { ok: false, message: "Hanya Super Admin yang dapat mengubah akun Super Admin." };
    }

    const resolved = await resolveUserRoleAndSchool(
      current,
      {
        role: data.role as Role,
        customRoleId: data.customRoleId ?? null,
        accessMode: data.accessMode,
        customScope: data.customScope,
        customAllowedPaths: data.customAllowedPaths ?? null,
        schoolId: data.schoolId,
      },
      target.customRoleId,
    );
    if (!resolved.ok) {
      return { ok: false, message: resolved.message };
    }
    const {
      effectiveRole,
      effectiveCustomRoleId,
      effectiveCustomAllowedPaths,
      effectiveSchoolId,
    } = resolved;

    const customPathsChanged = !sameSortedStringArray(
      effectiveCustomAllowedPaths,
      Array.isArray(target.customAllowedPaths) ? target.customAllowedPaths : null,
    );

    if (
      id === current.id &&
      (effectiveRole !== current.role ||
        effectiveCustomRoleId !== target.customRoleId ||
        customPathsChanged)
    ) {
      return { ok: false, message: "Anda tidak dapat mengubah role akun sendiri." };
    }

    const [dupUsername] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(and(eq(schema.users.username, username), ne(schema.users.id, id)))
      .limit(1);
    if (dupUsername) {
      return { ok: false, message: `Username "${username}" sudah digunakan.` };
    }

    if (email) {
      const [dupEmail] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(and(eq(schema.users.email, email), ne(schema.users.id, id)))
        .limit(1);
      if (dupEmail) {
        return { ok: false, message: `Email "${email}" sudah terdaftar.` };
      }
    }

    if (rfid) {
      const [dupRfid] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(and(eq(schema.users.rfid, rfid), ne(schema.users.id, id)))
        .limit(1);
      if (dupRfid) {
        return { ok: false, message: `Kartu RFID "${rfid}" sudah terpasang ke akun lain.` };
      }
    }

    const mustRotateSession =
      effectiveRole !== target.role ||
      effectiveCustomRoleId !== target.customRoleId ||
      customPathsChanged ||
      data.isActive !== target.isActive ||
      effectiveSchoolId !== target.schoolId ||
      Boolean(data.password);

    const updateValues: Record<string, unknown> = {
      name: data.name,
      username,
      email,
      role: effectiveRole,
      customRoleId: effectiveCustomRoleId,
      customAllowedPaths: effectiveCustomAllowedPaths,
      schoolId: effectiveSchoolId,
      rfid,
      phone: data.phone || null,
      isActive: data.isActive,
    };

    if (data.password) {
      updateValues.passwordHash = await bcrypt.hash(data.password, 10);
      updateValues.hasCustomPassword = true;
    }
    if (mustRotateSession) {
      updateValues.tokenVersion = sql`${schema.users.tokenVersion} + 1`;
    }

    await db.update(schema.users).set(updateValues).where(eq(schema.users.id, id));

    await recordAudit({
      userId: current.id,
      schoolId: effectiveSchoolId,
      action: "UPDATE_USER",
      entity: "users",
      entityId: id,
      meta: {
        username,
        role: effectiveRole,
        customRoleId: effectiveCustomRoleId,
        customAllowedCount: effectiveCustomAllowedPaths?.length ?? 0,
        previousRole: target.role,
        previousCustomRoleId: target.customRoleId,
        schoolId: effectiveSchoolId,
        sessionRotated: mustRotateSession,
      },
    });

    revalidatePath("/users");
    revalidatePath("/roles");
    revalidatePath("/dashboard");
    return { ok: true, message: `Akun "${data.name}" berhasil diperbarui.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function toggleUserStatusAction(id: number): Promise<UserActionResult> {
  const current = await requireUser();
  if (!isBuiltInUserManager(current)) {
    return { ok: false, message: "Anda tidak memiliki izin mengelola pengguna." };
  }
  const idCheck = positiveIntId.safeParse(id);
  if (!idCheck.success) return { ok: false, message: "ID pengguna tidak valid." };
  if (id === current.id) {
    return { ok: false, message: "Tidak dapat menonaktifkan akun Anda sendiri." };
  }

  try {
    const [target] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Pengguna tidak ditemukan." };
    if (!canAdminLembagaAccessTarget(current, target)) {
      return { ok: false, message: "Di luar cakupan lembaga Anda." };
    }
    if (target.role === "SUPER_ADMIN" && current.role !== "SUPER_ADMIN") {
      return { ok: false, message: "Hanya Super Admin yang dapat mengubah status Super Admin." };
    }

    const nextState = !target.isActive;
    await db
      .update(schema.users)
      .set({
        isActive: nextState,
        tokenVersion: sql`${schema.users.tokenVersion} + 1`,
      })
      .where(eq(schema.users.id, id));

    await recordAudit({
      userId: current.id,
      schoolId: target.schoolId,
      action: nextState ? "ACTIVATE_USER" : "DEACTIVATE_USER",
      entity: "users",
      entityId: id,
    });

    revalidatePath("/users");
    return {
      ok: true,
      message: `Akun "${target.name}" ${nextState ? "diaktifkan" : "dinonaktifkan"}.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteUserAction(id: number): Promise<UserActionResult> {
  const current = await requireUser();
  if (!isBuiltInUserManager(current)) {
    return { ok: false, message: "Anda tidak memiliki izin menghapus pengguna." };
  }
  const idCheck = positiveIntId.safeParse(id);
  if (!idCheck.success) return { ok: false, message: "ID pengguna tidak valid." };
  if (id === current.id) {
    return { ok: false, message: "Tidak dapat menghapus akun yang sedang aktif digunakan." };
  }

  try {
    const [target] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, id))
      .limit(1);
    if (!target) return { ok: false, message: "Pengguna tidak ditemukan." };
    if (!canAdminLembagaAccessTarget(current, target)) {
      return { ok: false, message: "Di luar cakupan lembaga Anda." };
    }
    if (target.role === "SUPER_ADMIN" && current.role !== "SUPER_ADMIN") {
      return { ok: false, message: "Hanya Super Admin yang dapat menghapus Super Admin." };
    }

    await db.delete(schema.users).where(eq(schema.users.id, id));

    await recordAudit({
      userId: current.id,
      schoolId: target.schoolId,
      action: "DELETE_USER",
      entity: "users",
      entityId: id,
      meta: { username: target.username, role: target.role },
    });

    revalidatePath("/users");
    revalidatePath("/dashboard");
    return { ok: true, message: `Pengguna "${target.name}" telah dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
