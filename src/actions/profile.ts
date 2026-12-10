"use server";

import bcrypt from "bcryptjs";
import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { requireUser, setSessionCookie } from "@/lib/session";
import { matchesStudentGuardianName } from "@/lib/student-portal-helpers";

const profileSchema = z.object({
  name: z.string().trim().min(2, "Nama lengkap minimal 2 karakter."),
  email: z.string().trim().email("Format email tidak valid.").optional().or(z.literal("")),
  phone: z.string().trim().max(32).optional().or(z.literal("")),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi."),
    newPassword: z.string().min(6, "Kata sandi baru minimal 6 karakter."),
    confirmPassword: z.string().min(1, "Konfirmasi kata sandi wajib diisi."),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Konfirmasi kata sandi tidak cocok.",
    path: ["confirmPassword"],
  });

export async function updateProfileAction(input: unknown) {
  const current = await requireUser();
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;
  if (email) {
    const [dup] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(and(eq(schema.users.email, email), ne(schema.users.id, current.id)))
      .limit(1);
    if (dup) {
      return { ok: false, message: `Email "${email}" sudah dipakai oleh akun lain.` };
    }
  }

  const effectiveName = current.role === "SISWA" ? current.name : parsed.data.name;

  await db
    .update(schema.users)
    .set({
      name: effectiveName,
      email,
      phone: parsed.data.phone || null,
    })
    .where(eq(schema.users.id, current.id));

  await recordAudit({
    userId: current.id,
    schoolId: current.schoolId,
    action: "UPDATE_PROFILE",
    entity: "users",
    entityId: current.id,
  });

  revalidatePath("/profile");
  revalidatePath("/", "layout");
  return { ok: true, message: "Profil berhasil diperbarui." };
}

export async function changePasswordAction(input: unknown) {
  const current = await requireUser();
  const parsed = passwordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data tidak valid." };
  }

  const [record] = await db
    .select({
      passwordHash: schema.users.passwordHash,
      hasCustomPassword: schema.users.hasCustomPassword,
    })
    .from(schema.users)
    .where(eq(schema.users.id, current.id))
    .limit(1);

  if (!record) return { ok: false, message: "Akun tidak ditemukan." };

  let valid = await bcrypt.compare(parsed.data.currentPassword, record.passwordHash);
  if (!valid && current.role === "SISWA" && !record.hasCustomPassword) {
    const [prof] = await db
      .select({
        guardianName: schema.studentProfiles.guardianName,
        fatherName: schema.studentProfiles.fatherName,
        motherName: schema.studentProfiles.motherName,
      })
      .from(schema.studentProfiles)
      .where(eq(schema.studentProfiles.userId, current.id))
      .limit(1);
    if (prof && matchesStudentGuardianName(parsed.data.currentPassword, prof)) {
      valid = true;
    }
  }
  if (!valid) {
    return { ok: false, message: "Kata sandi saat ini salah." };
  }

  const nextHash = await bcrypt.hash(parsed.data.newPassword, 10);
  const [updated] = await db
    .update(schema.users)
    .set({
      passwordHash: nextHash,
      hasCustomPassword: true,
      tokenVersion: sql`${schema.users.tokenVersion} + 1`,
    })
    .where(eq(schema.users.id, current.id))
    .returning({ tokenVersion: schema.users.tokenVersion });

  if (updated) {
    await setSessionCookie({
      id: current.id,
      username: current.username,
      name: current.name,
      role: current.role,
      schoolId: current.schoolId,
      tokenVersion: updated.tokenVersion,
    });
  }

  await recordAudit({
    userId: current.id,
    schoolId: current.schoolId,
    action: "CHANGE_PASSWORD",
    entity: "users",
    entityId: current.id,
  });

  return { ok: true, message: "Kata sandi berhasil diperbarui." };
}
