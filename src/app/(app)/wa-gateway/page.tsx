import { db, schema } from "@/db";
import { requirePageAccess } from "@/lib/session";
import { getFoundationInfo, getMasterOptions } from "@/lib/site-data";
import {
  WaGatewayClient,
  type SafeWaGatewayConfig,
} from "@/components/phase2/wa-gateway-client";

export const dynamic = "force-dynamic";

function maskSecretToken(token: string | null | undefined): string {
  if (!token) return "";
  if (token === "demo-sandbox-token") return "demo-sandbox-token";
  if (token.length <= 4) return "****";
  return `${"*".repeat(Math.min(12, token.length - 4))}${token.slice(-4)}`;
}

export default async function WaGatewayPage() {
  const user = await requirePageAccess("/wa-gateway");
  const [rows, foundation, providerRows] = await Promise.all([
    db.select().from(schema.waGatewayConfigs).limit(1),
    getFoundationInfo(),
    getMasterOptions("WA_PROVIDER"),
  ]);

  const raw = rows[0] ?? null;
  // Never pass plaintext API tokens to client RSC payloads (DEF-013)
  const safeConfig: SafeWaGatewayConfig | null = raw
    ? {
        id: raw.id,
        providerName: raw.providerName,
        apiUrl: raw.apiUrl,
        isConnected: raw.isConnected,
        hasToken: Boolean(raw.apiToken),
        maskedToken: maskSecretToken(raw.apiToken),
      }
    : null;

  return (
    <WaGatewayClient
      config={safeConfig}
      providers={providerRows.map((p) => ({
        name: p.label,
        defaultUrl: p.extraValue ?? "",
      }))}
      foundationName={foundation.shortName}
      defaultPhone={user.phone ?? foundation.phone ?? ""}
    />
  );
}
