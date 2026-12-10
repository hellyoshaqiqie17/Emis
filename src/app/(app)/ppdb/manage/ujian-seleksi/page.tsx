import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getPpdbAdminData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { PpdbExamsClient } from "@/components/phase6/ppdb-exams-client";

export const dynamic = "force-dynamic";

export default async function PpdbUjianSeleksiPage() {
  const user = await requireUser();
  if (!canAccess(user, "/ppdb/manage/ujian-seleksi")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getPpdbAdminData(user, activeScope);

  return (
    <PpdbExamsClient
      schools={data.schools}
      waves={data.waves}
      cbtExams={data.cbtExams}
      selectionExams={data.selectionExams}
    />
  );
}
