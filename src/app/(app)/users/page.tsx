import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  ADMIN_LEMBAGA_RESTRICTED_PATHS,
  PERMISSION_TREE,
} from "@/lib/nav";
import { isGlobalRole, USER_MANAGERS } from "@/lib/roles";
import { getActiveSchoolScope, requireRoles } from "@/lib/session";
import {
  UsersClient,
  type CustomRoleOption,
  type SafeUserRow,
} from "@/components/users/users-client";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const current = await requireRoles(USER_MANAGERS);
  const scopeSchoolId = await getActiveSchoolScope(current);
  const global = isGlobalRole(current.role);

  const userSelectFields = {
    id: schema.users.id,
    name: schema.users.name,
    username: schema.users.username,
    email: schema.users.email,
    role: schema.users.role,
    customRoleId: schema.users.customRoleId,
    customAllowedPaths: schema.users.customAllowedPaths,
    customRoleName: schema.customRoles.name,
    customRoleIsActive: schema.customRoles.isActive,
    schoolId: schema.users.schoolId,
    rfid: schema.users.rfid,
    phone: schema.users.phone,
    isActive: schema.users.isActive,
  };

  const [schoolList, userList, customRoleRows] = await Promise.all([
    !global && current.schoolId
      ? db
          .select({
            id: schema.schools.id,
            name: schema.schools.name,
            level: schema.schools.level,
          })
          .from(schema.schools)
          .where(eq(schema.schools.id, current.schoolId))
      : global
        ? db
            .select({
              id: schema.schools.id,
              name: schema.schools.name,
              level: schema.schools.level,
            })
            .from(schema.schools)
            .orderBy(asc(schema.schools.id))
        : Promise.resolve([]),
    scopeSchoolId
      ? db
          .select(userSelectFields)
          .from(schema.users)
          .leftJoin(
            schema.customRoles,
            eq(schema.users.customRoleId, schema.customRoles.id),
          )
          .where(eq(schema.users.schoolId, scopeSchoolId))
          .orderBy(asc(schema.users.id))
      : global
        ? db
            .select(userSelectFields)
            .from(schema.users)
            .leftJoin(
              schema.customRoles,
              eq(schema.users.customRoleId, schema.customRoles.id),
            )
            .orderBy(asc(schema.users.id))
        : Promise.resolve([]),
    current.role === "ADMIN_LEMBAGA"
      ? current.schoolId
        ? db
            .select({
              id: schema.customRoles.id,
              name: schema.customRoles.name,
              code: schema.customRoles.code,
              scope: schema.customRoles.scope,
              schoolId: schema.customRoles.schoolId,
            })
            .from(schema.customRoles)
            .where(
              and(
                eq(schema.customRoles.isActive, true),
                eq(schema.customRoles.scope, "UNIT"),
                eq(schema.customRoles.schoolId, current.schoolId),
              ),
            )
            .orderBy(asc(schema.customRoles.name))
        : Promise.resolve([])
      : db
          .select({
            id: schema.customRoles.id,
            name: schema.customRoles.name,
            code: schema.customRoles.code,
            scope: schema.customRoles.scope,
            schoolId: schema.customRoles.schoolId,
          })
          .from(schema.customRoles)
          .where(eq(schema.customRoles.isActive, true))
          .orderBy(asc(schema.customRoles.name)),
  ]);

  const schoolNameMap = new Map(schoolList.map((s) => [s.id, s.name]));

  const safeRows: SafeUserRow[] = userList.map((u) => ({
    ...u,
    customAllowedPaths: Array.isArray(u.customAllowedPaths)
      ? u.customAllowedPaths
      : null,
    customRoleName: u.customRoleName ?? null,
    customRoleIsActive: u.customRoleIsActive ?? null,
    schoolName: u.schoolId ? (schoolNameMap.get(u.schoolId) ?? null) : null,
  }));

  const customRoleOptions: CustomRoleOption[] = customRoleRows.map((r) => ({
    id: r.id,
    name: r.name,
    code: r.code,
    scope: r.scope === "GLOBAL" ? "GLOBAL" : "UNIT",
    schoolId: r.schoolId,
  }));

  return (
    <UsersClient
      users={safeRows}
      schools={schoolList}
      customRoles={customRoleOptions}
      permissionTree={PERMISSION_TREE}
      restrictedPaths={
        current.role === "ADMIN_LEMBAGA"
          ? Array.from(ADMIN_LEMBAGA_RESTRICTED_PATHS)
          : []
      }
      currentUserId={current.id}
      currentUserRole={current.role}
      currentUserSchoolId={current.schoolId}
    />
  );
}
