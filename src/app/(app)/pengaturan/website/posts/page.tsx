import { redirect } from "next/navigation";
import { canAccess, homeForActor } from "@/lib/nav";
import { getCmsAdminData } from "@/lib/phase6-queries";
import { getActiveSchoolScope, requireUser } from "@/lib/session";
import { CmsPostsClient } from "@/components/phase6/cms-posts-client";

export const dynamic = "force-dynamic";

export default async function WebsitePostsPage() {
  const user = await requireUser();
  if (!canAccess(user, "/pengaturan/website/posts")) {
    redirect(homeForActor(user) + "?denied=1");
  }
  const activeScope = await getActiveSchoolScope(user);
  const data = await getCmsAdminData(user, activeScope);

  return <CmsPostsClient schools={data.schools} posts={data.posts} />;
}
