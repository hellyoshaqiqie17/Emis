import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getPpdbPortalData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { PortalPpdbClient } from "@/components/phase6/portal-ppdb-client";

export const dynamic = "force-dynamic";

export default async function PortalPpdbDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ applicantId?: string }>;
}) {
  const user = await requireUser();
  if (!canAccess(user, "/portal-ppdb/dashboard")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const sp = await searchParams;
  const previewApplicantId = sp.applicantId ? Number(sp.applicantId) : undefined;
  const activeScope = await getActiveSchoolScope(user);
  const data = await getPpdbPortalData(user, activeScope, previewApplicantId);

  return (
    <PortalPpdbClient
      schools={data.schools}
      applicants={data.applicants}
      activeApplicant={data.activeApplicant}
      waves={data.waves}
      settings={data.settings}
      selectionExams={data.selectionExams}
    />
  );
}
