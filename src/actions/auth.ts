"use server";

import bcrypt from "bcryptjs";
import { and, eq, ne, or, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { SCHOOL_SCOPE_COOKIE, shouldUseSecureCookies } from "@/lib/auth";
import {
  canAccess,
  encodeAllowedPathsMask,
  homeForActor,
  sanitizeAllowedPaths,
} from "@/lib/nav";
import { isGlobalRole } from "@/lib/roles";
import {
  checkLoginRateLimit,
  recordLoginFailure,
  resetLoginRateLimit,
  sanitizeRelativeNextPath,
} from "@/lib/security";
import {
  clearSessionCookies,
  getCurrentUser,
  setSessionCookie,
} from "@/lib/session";
import { matchesStudentGuardianName } from "@/lib/student-portal-helpers";

const DUMMY_BCRYPT_HASH =
  "$2b$10$CwTycUXWue0Thq9StjUM0uJ8l1u3m5d1rJ6a4Y1F3o6W7K1z8L6aK";
const GENERIC_STAFF_ERROR = "Username, email, atau kata sandi salah.";
const GENERIC_STUDENT_ERROR =
  "NIS / username siswa atau kata sandi / nama wali salah.";

const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, "Username, email, atau NIS wajib diisi.")
    .max(120, "Input terlalu panjang."),
  password: z.string().min(1, "Kata sandi atau nama wali wajib diisi.").max(128),
  next: z.string().optional(),
  loginMode: z.enum(["staff", "student"]).optional(),
});

export type LoginState = {
  error?: string;
};

export async function loginAction(
  _prevState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    identifier: formData.get("identifier"),
    password: formData.get("password"),
    next: formData.get("next") || undefined,
    loginMode: formData.get("loginMode") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Input tidak valid." };
  }

  const { identifier, password, next, loginMode } = parsed.data;
  const normalized = identifier.toLowerCase();

  const hdrs = await headers();
  const ip =
    hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    hdrs.get("x-real-ip") ||
    "127.0.0.1";
  const rateKey = `${ip}::${normalized}`;
  const rate = checkLoginRateLimit(rateKey);
  if (!rate.allowed) {
    return {
      error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${Math.ceil(rate.retryAfterSec / 60)} menit.`,
    };
  }

  const mode: "staff" | "student" = loginMode === "student" ? "student" : "staff";
  const genericError =
    mode === "student" ? GENERIC_STUDENT_ERROR : GENERIC_STAFF_ERROR;

  let matchedUser: typeof schema.users.$inferSelect | null = null;
  let loginMethod: "password" | "nis_guardian" = "password";

  if (mode === "staff") {
    // 1. Staff & Umum tab: only non-student accounts may authenticate here
    const [directUser] = await db
      .select()
      .from(schema.users)
      .where(
        or(
          eq(schema.users.username, normalized),
          eq(schema.users.email, normalized),
        ),
      )
      .limit(1);

    if (directUser) {
      const validDirect =
        directUser.isActive &&
        (await bcrypt.compare(password, directUser.passwordHash));

      if (directUser.role === "SISWA") {
        let validStudentSecret = validDirect;
        if (
          !validStudentSecret &&
          directUser.isActive &&
          !directUser.hasCustomPassword
        ) {
          const [prof] = await db
            .select({
              guardianName: schema.studentProfiles.guardianName,
              fatherName: schema.studentProfiles.fatherName,
              motherName: schema.studentProfiles.motherName,
              status: schema.studentProfiles.status,
            })
            .from(schema.studentProfiles)
            .where(eq(schema.studentProfiles.userId, directUser.id))
            .limit(1);
          if (
            prof &&
            prof.status === "AKTIF" &&
            matchesStudentGuardianName(password, prof)
          ) {
            validStudentSecret = true;
          }
        }
        if (validStudentSecret) {
          await recordAudit({
            userId: directUser.id,
            schoolId: directUser.schoolId,
            action: "LOGIN_MODE_MISMATCH",
            entity: "users",
            entityId: directUser.id,
            meta: { loginMode: mode, userRole: directUser.role },
          });
          return {
            error:
              'Akun siswa wajib masuk melalui tab "Portal Siswa (NIS)". Silakan pilih tab Portal Siswa di atas.',
          };
        }
      } else if (validDirect) {
        matchedUser = directUser;
      }
    }

    // Also block student NIS + guardian/password submitted into Staff tab
    if (!matchedUser && !directUser) {
      const nisAttempts = await db
        .select({
          user: schema.users,
          guardianName: schema.studentProfiles.guardianName,
          fatherName: schema.studentProfiles.fatherName,
          motherName: schema.studentProfiles.motherName,
          studentStatus: schema.studentProfiles.status,
        })
        .from(schema.studentProfiles)
        .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
        .where(
          and(
            sql`lower(trim(${schema.studentProfiles.nis})) = ${normalized}`,
            eq(schema.users.role, "SISWA"),
          ),
        )
        .limit(5);

      for (const candidate of nisAttempts) {
        if (!candidate.user.isActive || candidate.studentStatus !== "AKTIF") {
          continue;
        }
        const validBcrypt = await bcrypt.compare(
          password,
          candidate.user.passwordHash,
        );
        const validGuardian =
          !candidate.user.hasCustomPassword &&
          matchesStudentGuardianName(password, candidate);
        if (validBcrypt || validGuardian) {
          await recordAudit({
            userId: candidate.user.id,
            schoolId: candidate.user.schoolId,
            action: "LOGIN_MODE_MISMATCH",
            entity: "users",
            entityId: candidate.user.id,
            meta: { loginMode: mode, userRole: candidate.user.role, via: "nis" },
          });
          return {
            error:
              'Akun siswa wajib masuk melalui tab "Portal Siswa (NIS)". Silakan pilih tab Portal Siswa di atas.',
          };
        }
      }
    }
  } else {
    // 2. Portal Siswa (NIS) tab: ONLY SISWA accounts may authenticate here
    const studentCandidates = await db
      .select({
        user: schema.users,
        guardianName: schema.studentProfiles.guardianName,
        fatherName: schema.studentProfiles.fatherName,
        motherName: schema.studentProfiles.motherName,
        studentStatus: schema.studentProfiles.status,
      })
      .from(schema.users)
      .leftJoin(
        schema.studentProfiles,
        eq(schema.studentProfiles.userId, schema.users.id),
      )
      .where(
        and(
          eq(schema.users.role, "SISWA"),
          or(
            eq(schema.users.username, normalized),
            sql`lower(trim(${schema.studentProfiles.nis})) = ${normalized}`,
          ),
        ),
      )
      .limit(5);

    for (const candidate of studentCandidates) {
      if (!candidate.user.isActive) continue;
      if (candidate.studentStatus && candidate.studentStatus !== "AKTIF") {
        continue;
      }
      const validBcrypt = await bcrypt.compare(
        password,
        candidate.user.passwordHash,
      );
      if (validBcrypt) {
        matchedUser = candidate.user;
        loginMethod = "password";
        break;
      }
      if (
        !candidate.user.hasCustomPassword &&
        candidate.studentStatus === "AKTIF" &&
        matchesStudentGuardianName(password, {
          guardianName: candidate.guardianName ?? "",
          fatherName: candidate.fatherName,
          motherName: candidate.motherName,
        })
      ) {
        matchedUser = candidate.user;
        loginMethod = "nis_guardian";
        break;
      }
    }

    // Reject non-student staff/guru/parent credentials entered into Portal Siswa tab
    if (!matchedUser) {
      const [staffUser] = await db
        .select()
        .from(schema.users)
        .where(
          and(
            ne(schema.users.role, "SISWA"),
            or(
              eq(schema.users.username, normalized),
              eq(schema.users.email, normalized),
            ),
          ),
        )
        .limit(1);

      if (
        staffUser &&
        staffUser.isActive &&
        (await bcrypt.compare(password, staffUser.passwordHash))
      ) {
        await recordAudit({
          userId: staffUser.id,
          schoolId: staffUser.schoolId,
          action: "LOGIN_MODE_MISMATCH",
          entity: "users",
          entityId: staffUser.id,
          meta: { loginMode: mode, userRole: staffUser.role },
        });
        return {
          error:
            'Tab Portal Siswa hanya untuk akun siswa. Akun staf, guru, atau wali silakan masuk melalui tab "Staff & Umum".',
        };
      }
    }
  }

  if (!matchedUser) {
    // Constant-time mitigation against account enumeration
    await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
    recordLoginFailure(rateKey);
    await recordAudit({
      userId: null,
      action: "LOGIN_FAILED",
      entity: "users",
      meta: { reason: "invalid_credentials", loginMode: mode },
    });
    return { error: genericError };
  }

  const user = matchedUser;

  // Resolve custom role or per-user menu checklist permissions and embed compact mask into JWT
  let customAllowedPaths: string[] | null = null;
  let customPermMask: string | null = null;
  if (user.customRoleId !== null) {
    const [customRole] = await db
      .select()
      .from(schema.customRoles)
      .where(eq(schema.customRoles.id, user.customRoleId))
      .limit(1);

    if (!customRole || !customRole.isActive) {
      recordLoginFailure(rateKey);
      return {
        error:
          "Role khusus akun ini sedang dinonaktifkan. Hubungi administrator lembaga.",
      };
    }

    customAllowedPaths = sanitizeAllowedPaths(
      Array.isArray(customRole.allowedPaths) ? customRole.allowedPaths : [],
    );
    customPermMask = encodeAllowedPathsMask(customAllowedPaths);
  } else if (Array.isArray(user.customAllowedPaths)) {
    customAllowedPaths = sanitizeAllowedPaths(user.customAllowedPaths);
    customPermMask = encodeAllowedPathsMask(customAllowedPaths);
  }

  resetLoginRateLimit(rateKey);

  await db
    .update(schema.users)
    .set({ lastSeenAt: new Date() })
    .where(eq(schema.users.id, user.id));

  await setSessionCookie({
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    schoolId: user.schoolId,
    tokenVersion: user.tokenVersion,
    customRoleId: user.customRoleId ?? null,
    customPermMask,
  });

  await recordAudit({
    userId: user.id,
    schoolId: user.schoolId,
    action: "LOGIN",
    entity: "users",
    entityId: user.id,
    meta: {
      role: user.role,
      customRoleId: user.customRoleId ?? null,
      method: loginMethod,
      loginMode: mode,
    },
  });

  const actor = {
    role: user.role,
    customRoleId: user.customRoleId ?? null,
    customAllowedPaths,
  };
  const safeNext = sanitizeRelativeNextPath(next);
  const target =
    safeNext && canAccess(actor, safeNext.split("?")[0] ?? safeNext)
      ? safeNext
      : homeForActor(actor);

  redirect(target);
}

export async function logoutAction() {
  const user = await getCurrentUser();
  if (user) {
    // Increment tokenVersion so any copied/replayed JWT cookie is immediately invalid
    await db
      .update(schema.users)
      .set({ tokenVersion: sql`${schema.users.tokenVersion} + 1` })
      .where(eq(schema.users.id, user.id));

    await recordAudit({
      userId: user.id,
      schoolId: user.schoolId,
      action: "LOGOUT",
      entity: "users",
      entityId: user.id,
    });
  }
  await clearSessionCookies();
  redirect("/login");
}

export async function switchSchoolScopeAction(scope: string) {
  const user = await getCurrentUser();
  if (!user || !isGlobalRole(user.role)) return;

  const store = await cookies();
  const cookieOpts = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: shouldUseSecureCookies(),
    path: "/",
  };

  if (scope === "all") {
    store.set(SCHOOL_SCOPE_COOKIE, "all", cookieOpts);
  } else {
    const id = Number(scope);
    if (Number.isInteger(id) && id > 0) {
      const [exists] = await db
        .select({ id: schema.schools.id })
        .from(schema.schools)
        .where(eq(schema.schools.id, id))
        .limit(1);
      if (exists) {
        store.set(SCHOOL_SCOPE_COOKIE, String(id), cookieOpts);
      }
    }
  }
  revalidatePath("/", "layout");
}
