import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  SCHOOL_SCOPE_COOKIE,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  signSessionToken,
  shouldUseSecureCookies,
  verifySessionToken,
} from "./auth";
import { canAccess, homeForActor, sanitizeAllowedPaths } from "./nav";
import { isGlobalRole, type Role } from "./roles";

export type CurrentUser = {
  id: number;
  name: string;
  username: string;
  email: string | null;
  role: Role;
  customRoleId: number | null;
  customRoleName: string | null;
  customAllowedPaths: string[] | null;
  schoolId: number | null;
  rfid: string | null;
  phone: string | null;
  isActive: boolean;
  hasCustomPassword: boolean;
  tokenVersion: number;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const [user] = await db
    .select({
      id: schema.users.id,
      name: schema.users.name,
      username: schema.users.username,
      email: schema.users.email,
      role: schema.users.role,
      customRoleId: schema.users.customRoleId,
      userCustomAllowedPaths: schema.users.customAllowedPaths,
      customRoleRowId: schema.customRoles.id,
      customRoleName: schema.customRoles.name,
      customRoleIsActive: schema.customRoles.isActive,
      customRoleAllowedPaths: schema.customRoles.allowedPaths,
      schoolId: schema.users.schoolId,
      rfid: schema.users.rfid,
      phone: schema.users.phone,
      isActive: schema.users.isActive,
      hasCustomPassword: schema.users.hasCustomPassword,
      tokenVersion: schema.users.tokenVersion,
      lastSeenAt: schema.users.lastSeenAt,
    })
    .from(schema.users)
    .leftJoin(
      schema.customRoles,
      eq(schema.users.customRoleId, schema.customRoles.id),
    )
    .where(eq(schema.users.id, payload.userId))
    .limit(1);

  // Immediately revoke sessions when account is missing, deactivated, or tokenVersion changed
  if (!user || !user.isActive || user.tokenVersion !== payload.tokenVersion) {
    return null;
  }

  // Fail-closed if an assigned custom role is deactivated or missing
  if (
    user.customRoleId !== null &&
    (!user.customRoleRowId || !user.customRoleIsActive)
  ) {
    return null;
  }

  // Refresh online heartbeat at most once per 5 minutes (reduces write-on-read contention)
  const now = new Date();
  if (!user.lastSeenAt || now.getTime() - user.lastSeenAt.getTime() > 300_000) {
    await db
      .update(schema.users)
      .set({ lastSeenAt: now })
      .where(eq(schema.users.id, user.id));
  }

  const hasCustomRole =
    user.customRoleId !== null && Boolean(user.customRoleRowId);
  const hasDirectCustomMenus =
    !hasCustomRole && Array.isArray(user.userCustomAllowedPaths);

  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role,
    customRoleId: hasCustomRole ? user.customRoleId : null,
    customRoleName: hasCustomRole ? (user.customRoleName ?? null) : null,
    customAllowedPaths: hasCustomRole
      ? sanitizeAllowedPaths(
          Array.isArray(user.customRoleAllowedPaths)
            ? user.customRoleAllowedPaths
            : [],
        )
      : hasDirectCustomMenus
        ? sanitizeAllowedPaths(user.userCustomAllowedPaths ?? [])
        : null,
    schoolId: user.schoolId,
    rfid: user.rfid,
    phone: user.phone,
    isActive: user.isActive,
    hasCustomPassword: user.hasCustomPassword,
    tokenVersion: user.tokenVersion,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    const store = await cookies();
    const hasCookie = Boolean(store.get(SESSION_COOKIE)?.value);
    // Route through clear-session handler when stale/revoked cookie exists to prevent redirect loop
    redirect(hasCookie ? "/api/auth/clear-session" : "/login");
  }
  return user;
}

export async function requirePageAccess(pathname: string): Promise<CurrentUser> {
  const user = await requireUser();
  if (!canAccess(user, pathname)) {
    redirect(homeForActor(user) + "?denied=1");
  }
  return user;
}

export async function requireRoles(allowedRoles: readonly Role[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (
    user.role !== "SUPER_ADMIN" &&
    (user.customRoleId !== null ||
      user.customAllowedPaths !== null ||
      !allowedRoles.includes(user.role))
  ) {
    redirect(homeForActor(user) + "?denied=1");
  }
  return user;
}

/**
 * Multi-tenant scope resolver:
 * - Unit-bound roles are always locked to their own user.schoolId.
 * - Global roles (SUPER_ADMIN, ADMIN_YAYASAN, etc.) may filter by active unit cookie or see all (null).
 */
export async function getActiveSchoolScope(user: CurrentUser): Promise<number | null> {
  if (!isGlobalRole(user.role)) {
    return user.schoolId;
  }
  const store = await cookies();
  const raw = store.get(SCHOOL_SCOPE_COOKIE)?.value;
  if (!raw || raw === "all") return null;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function setSessionCookie(user: {
  id: number;
  username: string;
  name: string;
  role: Role;
  schoolId: number | null;
  tokenVersion: number;
  customRoleId?: number | null;
  customPermMask?: string | null;
}) {
  const token = await signSessionToken({
    sub: String(user.id),
    userId: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    schoolId: user.schoolId,
    tokenVersion: user.tokenVersion,
    customRoleId: user.customRoleId ?? null,
    customPermMask: user.customPermMask ?? null,
  });

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(),
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearSessionCookies() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(SCHOOL_SCOPE_COOKIE);
}
