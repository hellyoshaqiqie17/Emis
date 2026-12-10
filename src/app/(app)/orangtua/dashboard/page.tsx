import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getParentPortalData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { PortalOrangtuaClient } from "@/components/phase6/portal-orangtua-client";

export const dynamic = "force-dynamic";

export default async function PortalOrangtuaDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ studentId?: string }>;
}) {
  const user = await requireUser();
  if (!canAccess(user, "/orangtua/dashboard")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const sp = await searchParams;
  const previewStudentId = sp.studentId ? Number(sp.studentId) : undefined;
  const activeScope = await getActiveSchoolScope(user);
  const data = await getParentPortalData(user, activeScope, previewStudentId);

  return (
    <PortalOrangtuaClient
      childrenList={data.children}
      activeChild={data.activeChild}
      classroom={data.classroom}
      bills={data.bills}
      attendances={data.attendances}
      bkCases={data.bkCases}
      bkRules={data.bkRules}
      announcements={data.announcements}
    />
  );
}
