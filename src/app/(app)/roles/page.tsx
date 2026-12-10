import { and, asc, count, eq, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { CustomRoleRow } from "@/actions/roles";
import {
  ADMIN_LEMBAGA_RESTRICTED_PATHS,
  PERMISSION_TREE,
} from "@/lib/nav";
import { USER_MANAGERS } from "@/lib/roles";
import { getActiveSchoolScope, requireRoles } from "@/lib/session";
import { RolesClient } from "@/components/roles/roles-client";

export const dynamic = "force-dynamic";

export default async function RolesManagementPage() {
  const current = await requireRoles(USER_MANAGERS);
  const scopeSchoolId = await getActiveSchoolScope(current);

  const [schools, roleRows, usageCounts] = await Promise.all([
    current.role === "ADMIN_LEMBAGA"
      ? current.schoolId
        ? db
            .select({
              id: schema.schools.id,
              name: schema.schools.name,
              level: schema.schools.level,
            })
            .from(schema.schools)
            .where(eq(schema.schools.id, current.schoolId))
            .orderBy(asc(schema.schools.id))
        : Promise.resolve([])
      : db
          .select({
            id: schema.schools.id,
            name: schema.schools.name,
            level: schema.schools.level,
          })
          .from(schema.schools)
          .orderBy(asc(schema.schools.id)),
    db
      .select({
        id: schema.customRoles.id,
        name: schema.customRoles.name,
        code: schema.customRoles.code,
        description: schema.customRoles.description,
        scope: schema.customRoles.scope,
        schoolId: schema.customRoles.schoolId,
        schoolName: schema.schools.name,
        allowedPaths: schema.customRoles.allowedPaths,
        isActive: schema.customRoles.isActive,
        createdAt: schema.customRoles.createdAt,
        updatedAt: schema.customRoles.updatedAt,
      })
      .from(schema.customRoles)
      .leftJoin(
        schema.schools,
        eq(schema.customRoles.schoolId, schema.schools.id),
      )
      .where(
        current.role === "ADMIN_LEMBAGA"
          ? current.schoolId
            ? and(
                eq(schema.customRoles.scope, "UNIT"),
                eq(schema.customRoles.schoolId, current.schoolId),
              )
            : sql`false`
          : scopeSchoolId
            ? eq(schema.customRoles.schoolId, scopeSchoolId)
            : undefined,
      )
      .orderBy(asc(schema.customRoles.id)),
    db
      .select({
        customRoleId: schema.users.customRoleId,
        total: count(),
      })
      .from(schema.users)
      .where(isNotNull(schema.users.customRoleId))
      .groupBy(schema.users.customRoleId),
  ]);

  const countMap = new Map<number, number>();
  for (const row of usageCounts) {
    if (row.customRoleId !== null) {
      countMap.set(row.customRoleId, Number(row.total ?? 0));
    }
  }

  const roles: CustomRoleRow[] = roleRows.map((r) => ({
    id: r.id,
    name: r.name,
    code: r.code,
    description: r.description,
    scope: r.scope === "GLOBAL" ? "GLOBAL" : "UNIT",
    schoolId: r.schoolId,
    schoolName: r.schoolName ?? null,
    allowedPaths: Array.isArray(r.allowedPaths) ? r.allowedPaths : [],
    isActive: r.isActive,
    assignedCount: countMap.get(r.id) ?? 0,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));

  return (
    <RolesClient
      roles={roles}
      schools={schools}
      permissionTree={PERMISSION_TREE}
      restrictedPaths={
        current.role === "ADMIN_LEMBAGA"
          ? Array.from(ADMIN_LEMBAGA_RESTRICTED_PATHS)
          : []
      }
      currentUserRole={current.role}
      currentUserSchoolId={current.schoolId}
    />
  );
}
