import { redirect } from "next/navigation";
import { getScopedAccountingData } from "@/lib/accounting-engine";
import { canAccess, homeForActor } from "@/lib/nav";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { CashFlowClient } from "@/components/phase4/cash-flow-client";

export const dynamic = "force-dynamic";

export default async function ArusKasPage() {
  const user = await requireUser();
  if (!canAccess(user, "/keuangan/akuntansi/laporan/arus-kas")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const { schools, accounts, journals } = await getScopedAccountingData(
    user,
    activeScope,
  );

  return <CashFlowClient schools={schools} accounts={accounts} journals={journals} />;
}
