"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { formatIdr } from "@/lib/format";
import { canAccess } from "@/lib/nav";
import { isGlobalRole } from "@/lib/roles";
import { canWriteSchool } from "@/lib/scope-guard";
import {
  assertSafeExternalWebhookUrl,
  positiveIntId,
  safePgError,
} from "@/lib/security";
import { requireUser } from "@/lib/session";

export type WaResult = { ok: boolean; message: string };

const MAX_BROADCAST_RECIPIENTS = 200;
const BROADCAST_CONCURRENCY = 5;

async function dispatchToGateway(
  cfg: typeof schema.waGatewayConfigs.$inferSelect | undefined,
  phone: string,
  text: string,
): Promise<{ status: "SENT" | "FAILED"; responseText: string }> {
  if (!cfg || !cfg.isConnected || cfg.apiToken === "demo-sandbox-token") {
    return {
      status: "SENT",
      responseText: `Sandbox OK (${cfg?.providerName ?? "Demo"})`,
    };
  }

  // Re-validate webhook URL before every outbound call to block SSRF & DNS rebinding (DEF-013)
  const urlCheck = await assertSafeExternalWebhookUrl(cfg.apiUrl);
  if (!urlCheck.ok) {
    return {
      status: "FAILED",
      responseText: "Endpoint gateway ditolak oleh kebijakan keamanan jaringan.",
    };
  }

  try {
    const res = await fetch(cfg.apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiToken}`,
      },
      body: JSON.stringify({ target: phone, message: text }),
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
    // Never return raw upstream body to prevent non-blind SSRF data exfiltration
    return {
      status: res.ok ? "SENT" : "FAILED",
      responseText: res.ok ? `HTTP ${res.status} OK` : `HTTP ${res.status} Gateway Error`,
    };
  } catch {
    return { status: "FAILED", responseText: "Gateway tidak dapat dihubungi (timeout/network)." };
  }
}

// ==================== 1. WA GATEWAY CONFIG ====================

const gatewaySchema = z.object({
  providerName: z.string().trim().min(2, "Pilih vendor / provider gateway.").max(64),
  apiUrl: z.string().trim().url("Format Endpoint URL tidak valid.").max(512),
  apiToken: z.string().trim().max(512).optional().or(z.literal("")),
  isConnected: z.boolean().default(true),
});

export async function updateWaGatewayAction(input: unknown): Promise<WaResult> {
  const user = await requireUser();
  if (!canAccess(user, "/wa-gateway")) {
    return { ok: false, message: "Hanya Super Admin / Admin Yayasan yang dapat mengubah gateway." };
  }
  const parsed = gatewaySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Konfigurasi tidak valid." };
  }

  // Validate SSRF safety before storing endpoint URL (DEF-013)
  const urlCheck = await assertSafeExternalWebhookUrl(parsed.data.apiUrl);
  if (!urlCheck.ok) {
    return { ok: false, message: urlCheck.message };
  }

  try {
    const [foundation] = await db.select().from(schema.foundations).limit(1);
    if (!foundation) return { ok: false, message: "Data yayasan tidak ditemukan." };

    const [existing] = await db
      .select()
      .from(schema.waGatewayConfigs)
      .where(eq(schema.waGatewayConfigs.foundationId, foundation.id))
      .limit(1);

    const incomingToken = parsed.data.apiToken?.trim() ?? "";
    const resolvedToken =
      incomingToken.length >= 3
        ? incomingToken
        : existing?.apiToken ?? "";

    if (resolvedToken.length < 3) {
      return { ok: false, message: "API Token wajib diisi minimal 3 karakter." };
    }

    if (existing) {
      await db
        .update(schema.waGatewayConfigs)
        .set({
          providerName: parsed.data.providerName,
          apiUrl: parsed.data.apiUrl,
          apiToken: resolvedToken,
          isConnected: parsed.data.isConnected,
          updatedAt: new Date(),
        })
        .where(eq(schema.waGatewayConfigs.id, existing.id));
    } else {
      await db.insert(schema.waGatewayConfigs).values({
        foundationId: foundation.id,
        providerName: parsed.data.providerName,
        apiUrl: parsed.data.apiUrl,
        apiToken: resolvedToken,
        isConnected: parsed.data.isConnected,
      });
    }

    await recordAudit({
      userId: user.id,
      schoolId: user.schoolId,
      action: "UPDATE_WA_GATEWAY",
      entity: "wa_gateway_configs",
      meta: { provider: parsed.data.providerName, tokenUpdated: incomingToken.length >= 3 },
    });

    revalidatePath("/wa-gateway");
    revalidatePath("/broadcast");
    return { ok: true, message: "Konfigurasi WhatsApp Gateway berhasil diperbarui." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const pingSchema = z.object({
  phone: z.string().trim().min(8, "Nomor HP tujuan minimal 8 digit.").max(32),
  message: z.string().trim().min(3, "Pesan uji coba minimal 3 karakter.").max(1000),
});

export async function testWaPingAction(input: unknown): Promise<WaResult> {
  const user = await requireUser();
  if (!canAccess(user, "/wa-gateway")) {
    return { ok: false, message: "Tidak ada akses ke WA Gateway." };
  }
  const parsed = pingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Input tidak valid." };
  }

  try {
    const [cfg] = await db.select().from(schema.waGatewayConfigs).limit(1);
    const result = await dispatchToGateway(cfg, parsed.data.phone, parsed.data.message);

    await db.insert(schema.waBroadcastLogs).values({
      schoolId: user.schoolId,
      targetAudience: "TEST_PING",
      recipientPhone: parsed.data.phone,
      recipientName: "Test Ping",
      message: parsed.data.message,
      status: result.status,
      providerResponse: result.responseText,
      sentBy: user.id,
    });

    await recordAudit({
      userId: user.id,
      schoolId: user.schoolId,
      action: "TEST_WA_PING",
      entity: "wa_broadcast_logs",
      meta: { status: result.status },
    });

    revalidatePath("/wa-gateway");
    revalidatePath("/broadcast");
    return {
      ok: result.status === "SENT",
      message:
        result.status === "SENT"
          ? `Pesan uji coba terkirim (${result.responseText}).`
          : `Gagal mengirim: ${result.responseText}`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 2. BROADCAST COMMAND CENTER ====================

const broadcastSchema = z.object({
  schoolId: z.string().optional(),
  target: z.enum(["ALL_PARENTS", "CLASSROOM", "ARREARS_ONLY"]),
  classroomId: z.string().optional(),
  message: z.string().trim().min(5, "Isi pengumuman minimal 5 karakter.").max(1500),
});

export async function sendWaBroadcastAction(input: unknown): Promise<WaResult> {
  const user = await requireUser();
  if (!canAccess(user, "/broadcast")) {
    return { ok: false, message: "Tidak ada izin mengirim broadcast." };
  }
  const parsed = broadcastSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Formulir broadcast tidak valid." };
  }
  const d = parsed.data;

  // Fail-closed school resolution (DEF-013)
  let targetSchoolId: number | null;
  if (isGlobalRole(user.role)) {
    if (!d.schoolId || d.schoolId === "ALL") {
      targetSchoolId = null;
    } else {
      const parsedSid = positiveIntId.safeParse(Number(d.schoolId));
      if (!parsedSid.success) {
        return { ok: false, message: "Unit sekolah tujuan tidak valid." };
      }
      targetSchoolId = parsedSid.data;
    }
  } else {
    if (!user.schoolId || user.schoolId <= 0) {
      return { ok: false, message: "Akun Anda belum terikat ke unit sekolah." };
    }
    targetSchoolId = user.schoolId;
  }

  if (targetSchoolId !== null && !canWriteSchool(user, targetSchoolId)) {
    return { ok: false, message: "Lembaga di luar cakupan akses Anda." };
  }

  try {
    let classroomFilterId: number | null = null;
    if (d.target === "CLASSROOM" && d.classroomId && d.classroomId !== "ALL") {
      const parsedCls = positiveIntId.safeParse(Number(d.classroomId));
      if (!parsedCls.success) {
        return { ok: false, message: "Kelas tujuan tidak valid." };
      }
      if (targetSchoolId !== null) {
        const [cls] = await db
          .select({ id: schema.classrooms.id })
          .from(schema.classrooms)
          .where(
            and(
              eq(schema.classrooms.id, parsedCls.data),
              eq(schema.classrooms.schoolId, targetSchoolId),
            ),
          )
          .limit(1);
        if (!cls) {
          return { ok: false, message: "Rombel/kelas bukan milik unit sekolah ini." };
        }
      }
      classroomFilterId = parsedCls.data;
    }

    const [students, bills, cfgRows] = await Promise.all([
      targetSchoolId !== null
        ? db
            .select({
              sp: schema.studentProfiles,
              name: schema.users.name,
            })
            .from(schema.studentProfiles)
            .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
            .where(
              and(
                eq(schema.studentProfiles.schoolId, targetSchoolId),
                eq(schema.studentProfiles.status, "AKTIF"),
              ),
            )
        : db
            .select({
              sp: schema.studentProfiles,
              name: schema.users.name,
            })
            .from(schema.studentProfiles)
            .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
            .where(eq(schema.studentProfiles.status, "AKTIF")),
      targetSchoolId !== null
        ? db
            .select({
              studentProfileId: schema.studentBills.studentProfileId,
              amount: schema.studentBills.amount,
              paidAmount: schema.studentBills.paidAmount,
              status: schema.studentBills.status,
            })
            .from(schema.studentBills)
            .where(eq(schema.studentBills.schoolId, targetSchoolId))
        : db
            .select({
              studentProfileId: schema.studentBills.studentProfileId,
              amount: schema.studentBills.amount,
              paidAmount: schema.studentBills.paidAmount,
              status: schema.studentBills.status,
            })
            .from(schema.studentBills),
      db.select().from(schema.waGatewayConfigs).limit(1),
    ]);

    const unpaidByStudent = new Map<number, number>();
    for (const b of bills) {
      if (b.status !== "LUNAS") {
        const rem = Math.max(0, b.amount - b.paidAmount);
        unpaidByStudent.set(b.studentProfileId, (unpaidByStudent.get(b.studentProfileId) ?? 0) + rem);
      }
    }

    let recipients = students;
    if (classroomFilterId !== null) {
      recipients = recipients.filter((s) => s.sp.classroomId === classroomFilterId);
    } else if (d.target === "ARREARS_ONLY") {
      recipients = recipients.filter((s) => (unpaidByStudent.get(s.sp.id) ?? 0) > 0);
    }

    if (recipients.length === 0) {
      return { ok: false, message: "Tidak ada kontak wali murid yang sesuai dengan target audiens." };
    }

    const cappedRecipients = recipients.slice(0, MAX_BROADCAST_RECIPIENTS);
    const cfg = cfgRows[0];
    let sentCount = 0;

    // Bounded concurrency batching so external latency cannot stall event loop
    for (let i = 0; i < cappedRecipients.length; i += BROADCAST_CONCURRENCY) {
      const chunk = cappedRecipients.slice(i, i + BROADCAST_CONCURRENCY);
      const results = await Promise.all(
        chunk.map(async (r) => {
          const arrears = unpaidByStudent.get(r.sp.id) ?? 0;
          const resolvedMsg = d.message
            .replaceAll("{nama_siswa}", r.name)
            .replaceAll("{nama_wali}", r.sp.guardianName)
            .replaceAll("{tagihan}", formatIdr(arrears));

          const dispatch = await dispatchToGateway(cfg, r.sp.guardianWhatsapp, resolvedMsg);
          return { r, resolvedMsg, dispatch };
        }),
      );

      for (const item of results) {
        if (item.dispatch.status === "SENT") sentCount++;
      }

      await db.insert(schema.waBroadcastLogs).values(
        results.map(({ r, resolvedMsg, dispatch }) => ({
          schoolId: r.sp.schoolId,
          targetAudience: d.target,
          recipientPhone: r.sp.guardianWhatsapp,
          recipientName: `${r.sp.guardianName} (Wali ${r.name})`,
          message: resolvedMsg,
          status: dispatch.status,
          providerResponse: dispatch.responseText,
          sentBy: user.id,
        })),
      );
    }

    await recordAudit({
      userId: user.id,
      schoolId: targetSchoolId,
      action: "SEND_WA_BROADCAST",
      entity: "wa_broadcast_logs",
      meta: { target: d.target, total: cappedRecipients.length, sentCount },
    });

    revalidatePath("/broadcast");
    const capNote =
      recipients.length > MAX_BROADCAST_RECIPIENTS
        ? ` (dibatasi ${MAX_BROADCAST_RECIPIENTS} penerima per batch)`
        : "";
    return {
      ok: true,
      message: `Broadcast diproses: ${sentCount}/${cappedRecipients.length} pesan terkirim ke wali murid${capNote}.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
