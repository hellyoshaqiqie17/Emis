import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getHrPayrollData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { HrSalarySettingsClient } from "@/components/phase5/hr-salary-settings-client";

export const dynamic = "force-dynamic";

export default async function HrSalarySettingsPage() {
  const user = await requireUser();
  if (!canAccess(user, "/hr/salary-settings")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getHrPayrollData(user, activeScope);

  return (
    <HrSalarySettingsClient
      schools={data.schools}
      salarySettings={data.salarySettings}
    />
  );
}
