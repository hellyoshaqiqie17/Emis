import { isGlobalRole } from "./roles";
import type { CurrentUser } from "./session";

export function canWriteSchool(
  user: CurrentUser,
  targetSchoolId: number,
): boolean {
  if (!Number.isInteger(targetSchoolId) || targetSchoolId <= 0) return false;
  if (isGlobalRole(user.role)) return true;
  return user.schoolId !== null && user.schoolId === targetSchoolId;
}

export function resolveQuerySchoolId(
  user: CurrentUser,
  scopeSchoolId: number | null,
): { global: boolean; schoolId: number | null } {
  const global = isGlobalRole(user.role);
  if (global) return { global: true, schoolId: scopeSchoolId };
  return { global: false, schoolId: user.schoolId };
}
