import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePageAccess } from "@/lib/session";
import { ProfileClient } from "@/components/profile/profile-client";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await requirePageAccess("/profile");
  let schoolName: string | null = null;
  if (user.schoolId) {
    const [school] = await db
      .select({ name: schema.schools.name })
      .from(schema.schools)
      .where(eq(schema.schools.id, user.schoolId))
      .limit(1);
    schoolName = school?.name ?? null;
  }

  return <ProfileClient user={user} schoolName={schoolName} />;
}
