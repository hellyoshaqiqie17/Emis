import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getHrPayrollData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { HrPayrollClient } from "@/components/phase5/hr-payroll-client";

export const dynamic = "force-dynamic";

export default async function HrPayrollPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; year?: string }>;
}) {
  const user = await requireUser();
  if (!canAccess(user, "/hr/payroll")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const sp = await searchParams;
  const reqMonth = sp.month ? Number(sp.month) : undefined;
  const reqYear = sp.year ? Number(sp.year) : undefined;
  const activeScope = await getActiveSchoolScope(user);
  const data = await getHrPayrollData(user, activeScope, reqMonth, reqYear);

  return (
    <HrPayrollClient
      periodMonth={data.periodMonth}
      periodYear={data.periodYear}
      schools={data.schools}
      payrolls={data.payrolls}
      staffRows={data.staffRows}
    />
  );
}
