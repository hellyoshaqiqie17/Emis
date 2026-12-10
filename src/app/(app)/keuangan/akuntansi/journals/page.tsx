import { redirect } from "next/navigation";
import { getScopedAccountingData } from "@/lib/accounting-engine";
import { canAccess, homeForActor } from "@/lib/nav";
import { isGlobalRole } from "@/lib/roles";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { JournalsClient } from "@/components/phase4/journals-client";

export const dynamic = "force-dynamic";

export default async function JurnalUmumPage() {
  const user = await requireUser();
  if (!canAccess(user, "/keuangan/akuntansi/journals")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const { schools, accounts, journals } = await getScopedAccountingData(
    user,
    activeScope,
  );

  return (
    <JournalsClient
      schools={schools}
      accounts={accounts}
      journals={journals}
      isGlobalUser={isGlobalRole(user.role)}
    />
  );
}
