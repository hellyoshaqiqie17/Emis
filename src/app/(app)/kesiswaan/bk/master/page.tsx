import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getBkData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { BkMasterClient } from "@/components/phase5/bk-master-client";

export const dynamic = "force-dynamic";

export default async function KesiswaanBkMasterPage() {
  const user = await requireUser();
  if (!canAccess(user, "/kesiswaan/bk/master")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getBkData(user, activeScope);

  return <BkMasterClient schools={data.schools} rules={data.rules} />;
}
