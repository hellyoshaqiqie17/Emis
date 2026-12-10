import { redirect } from "next/navigation";
import { requirePageAccess } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function StudentExamIndexPage() {
  await requirePageAccess("/area-siswa/ujian");
  redirect("/area-siswa/belajar");
}
