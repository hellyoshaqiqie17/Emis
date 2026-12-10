import { SignJWT } from "jose/jwt/sign";
import { jwtVerify } from "jose/jwt/verify";
import type { Role } from "./roles";

export const SESSION_COOKIE = "eduroom_session";
export const SCHOOL_SCOPE_COOKIE = "eduroom_school_id";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

export function shouldUseSecureCookies(): boolean {
  if (process.env.COOKIE_SECURE === "false") return false;
  if (process.env.COOKIE_SECURE === "true") return true;
  return process.env.NODE_ENV === "production";
}

export type SessionPayload = {
  sub: string;
  userId: number;
  username: string;
  name: string;
  role: Role;
  schoolId: number | null;
  tokenVersion: number;
  customRoleId?: number | null;
  customPermMask?: string | null;
};

const MIN_SECRET_LENGTH = 32;

export function getAuthSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `AUTH_SECRET environment variable must be set and at least ${MIN_SECRET_LENGTH} characters long.`,
    );
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(getAuthSecretKey());
}

export async function verifySessionToken(
  token: string | undefined,
): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getAuthSecretKey(), {
      algorithms: ["HS256"],
    });
    if (!payload.userId || !payload.role || !payload.username) {
      return null;
    }
    const tokenVersion = Number(payload.tokenVersion ?? 0);
    if (!Number.isInteger(tokenVersion) || tokenVersion < 1) {
      return null;
    }
    return {
      sub: String(payload.userId),
      userId: Number(payload.userId),
      username: String(payload.username),
      name: String(payload.name ?? payload.username),
      role: payload.role as Role,
      schoolId:
        payload.schoolId === null || payload.schoolId === undefined
          ? null
          : Number(payload.schoolId),
      tokenVersion,
      customRoleId:
        payload.customRoleId !== null &&
        payload.customRoleId !== undefined &&
        Number.isInteger(Number(payload.customRoleId)) &&
        Number(payload.customRoleId) > 0
          ? Number(payload.customRoleId)
          : null,
      customPermMask:
        typeof payload.customPermMask === "string" && payload.customPermMask.length > 0
          ? payload.customPermMask
          : null,
    };
  } catch {
    return null;
  }
}
