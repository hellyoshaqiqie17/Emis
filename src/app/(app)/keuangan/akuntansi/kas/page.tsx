import { redirect } from "next/navigation";
import { getScopedAccountingData } from "@/lib/accounting-engine";
import { canAccess, homeForActor } from "@/lib/nav";
import { isGlobalRole } from "@/lib/roles";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { CashBookClient } from "@/components/phase4/cash-book-client";

export const dynamic = "force-dynamic";

export default async function BukuKasPage() {
  const user = await requireUser();
  if (!canAccess(user, "/keuangan/akuntansi/kas")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const { schools, accounts, journals } = await getScopedAccountingData(
    user,
    activeScope,
  );

  return (
    <CashBookClient
      schools={schools}
      accounts={accounts}
      journals={journals}
      isGlobalUser={isGlobalRole(user.role)}
    />
  );
}
