import { getScopedAccountingSummary } from "@/lib/accounting-engine";
import { todayIsoDate } from "@/lib/phase1-constants";
import { getActiveSchoolScope, requirePageAccess } from "@/lib/session";
import { getFoundationInfo } from "@/lib/site-data";
import { BalanceSheetClient } from "@/components/phase4/balance-sheet-client";

export const dynamic = "force-dynamic";

export default async function NeracaPage() {
  const user = await requirePageAccess("/keuangan/akuntansi/laporan/neraca");
  const activeScope = await getActiveSchoolScope(user);
  const [foundation, { schools, accounts, journals }] = await Promise.all([
    getFoundationInfo(),
    getScopedAccountingSummary(user, activeScope),
  ]);

  return (
    <BalanceSheetClient
      schools={schools}
      accounts={accounts}
      journals={journals}
      foundationName={foundation.name}
      defaultAsOfDate={todayIsoDate()}
    />
  );
}
