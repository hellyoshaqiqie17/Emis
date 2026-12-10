import { redirect } from "next/navigation";
import { computeAccountBalances, getScopedAccountingData } from "@/lib/accounting-engine";
import { canAccess, homeForActor } from "@/lib/nav";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { CoaClient } from "@/components/phase4/coa-client";

export const dynamic = "force-dynamic";

export default async function ChartOfAccountPage() {
  const user = await requireUser();
  if (!canAccess(user, "/keuangan/akuntansi/coa")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const { accounts, journals } = await getScopedAccountingData(user, activeScope);
  const balances = computeAccountBalances(accounts, journals);

  return <CoaClient accounts={balances} />;
}
