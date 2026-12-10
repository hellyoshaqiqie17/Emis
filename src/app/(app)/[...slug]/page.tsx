import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function UnknownAppRoutePage() {
  await requireUser();
  // Return clean 404 for unregistered paths instead of exposing internal roadmap/reference branding (DEF-035)
  notFound();
}
