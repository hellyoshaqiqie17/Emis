import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getScopedRoster } from "@/lib/phase3-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { PromotionsClient } from "@/components/phase3/promotions-client";

export const dynamic = "force-dynamic";

export default async function PenaikanKelasPage() {
  const user = await requireUser();
  if (!canAccess(user, "/kesiswaan/penaikan-kelas")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const { schools, classrooms, studentRows } = await getScopedRoster(
    user,
    activeScope,
  );

  return (
    <PromotionsClient
      schools={schools}
      classrooms={classrooms}
      students={studentRows}
    />
  );
}
