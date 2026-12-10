import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getBkData } from "@/lib/phase5-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { BkCreateClient } from "@/components/phase5/bk-create-client";

export const dynamic = "force-dynamic";

export default async function KesiswaanBkCreatePage() {
  const user = await requireUser();
  if (!canAccess(user, "/kesiswaan/bk/create")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getBkData(user, activeScope);

  return (
    <BkCreateClient
      schools={data.schools}
      classrooms={data.classrooms}
      students={data.studentRows}
      rules={data.rules}
    />
  );
}
