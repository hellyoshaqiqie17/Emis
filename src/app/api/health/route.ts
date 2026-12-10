import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { logEvent } from "@/lib/security";

export const dynamic = "force-dynamic";

const HEALTH_TIMEOUT_MS = 2000;

export async function GET() {
  const timestamp = new Date().toISOString();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      db.execute(sql`SELECT 1`),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("DB health check timeout")),
          HEALTH_TIMEOUT_MS,
        );
      }),
    ]);
    return NextResponse.json(
      { ok: true, status: "healthy", timestamp },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    logEvent("error", "health.readiness_failed", {
      reason: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json(
      { ok: false, status: "unhealthy", timestamp },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  } finally {
    if (timer) clearTimeout(timer);
  }
}
