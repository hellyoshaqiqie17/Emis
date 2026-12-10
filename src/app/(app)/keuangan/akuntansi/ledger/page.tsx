import { redirect } from "next/navigation";
import { getScopedAccountingData } from "@/lib/accounting-engine";
import { canAccess, homeForActor } from "@/lib/nav";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { LedgerClient } from "@/components/phase4/ledger-client";

export const dynamic = "force-dynamic";

export default async function BukuBesarPage() {
  const user = await requireUser();
  if (!canAccess(user, "/keuangan/akuntansi/ledger")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const { schools, accounts, journals } = await getScopedAccountingData(
    user,
    activeScope,
  );

  return <LedgerClient schools={schools} accounts={accounts} journals={journals} />;
}
