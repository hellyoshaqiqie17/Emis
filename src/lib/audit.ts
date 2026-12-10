import { headers } from "next/headers";
import { db, schema } from "@/db";
import { logEvent } from "./security";

export async function recordAudit(input: {
  userId: number | null;
  schoolId?: number | null;
  action: string;
  entity?: string;
  entityId?: string | number | null;
  meta?: Record<string, unknown>;
}) {
  try {
    const hdrs = await headers();
    const forwarded = hdrs.get("x-forwarded-for");
    const ip =
      forwarded?.split(",")[0]?.trim() ||
      hdrs.get("x-real-ip") ||
      "127.0.0.1";

    await db.insert(schema.auditLogs).values({
      userId: input.userId,
      schoolId: input.schoolId ?? null,
      action: input.action,
      entity: input.entity ?? null,
      entityId: input.entityId != null ? String(input.entityId) : null,
      ip,
      meta: input.meta ?? null,
    });
  } catch (err) {
    logEvent("error", "audit_log_write_failed", {
      action: input.action,
      entity: input.entity,
      error: err instanceof Error ? err.message : "unknown",
    });
  }
}
