import { redirect } from "next/navigation";
import { getScopedAccountingData } from "@/lib/accounting-engine";
import { canAccess, homeForActor } from "@/lib/nav";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { getFoundationInfo } from "@/lib/site-data";
import { IncomeStatementClient } from "@/components/phase4/income-statement-client";

export const dynamic = "force-dynamic";

export default async function LabaRugiPage() {
  const user = await requireUser();
  if (!canAccess(user, "/keuangan/akuntansi/laporan/laba-rugi")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const [foundation, { schools, accounts, journals }] = await Promise.all([
    getFoundationInfo(),
    getScopedAccountingData(user, activeScope),
  ]);

  return (
    <IncomeStatementClient
      schools={schools}
      accounts={accounts}
      journals={journals}
      foundationName={foundation.name}
      chairmanName={foundation.chairmanName ?? "Pimpinan Yayasan"}
    />
  );
}
