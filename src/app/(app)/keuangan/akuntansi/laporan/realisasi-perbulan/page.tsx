import { redirect } from "next/navigation";
import { getScopedAccountingData } from "@/lib/accounting-engine";
import { canAccess, homeForActor } from "@/lib/nav";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { MonthlyRealizationClient } from "@/components/phase4/monthly-realization-client";

export const dynamic = "force-dynamic";

export default async function RealisasiPerbulanPage() {
  const user = await requireUser();
  if (!canAccess(user, "/keuangan/akuntansi/laporan/realisasi-perbulan")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const { schools, accounts, journals } = await getScopedAccountingData(
    user,
    activeScope,
  );

  return (
    <MonthlyRealizationClient
      schools={schools}
      accounts={accounts}
      journals={journals}
    />
  );
}
