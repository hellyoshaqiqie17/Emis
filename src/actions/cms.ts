"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import {
  CMS_POST_CATS,
  MADING_CATEGORIES,
  MADING_STATUSES,
  slugifyTitle,
} from "@/lib/phase6-helpers";
import { isGlobalRole } from "@/lib/roles";
import { canWriteSchool } from "@/lib/scope-guard";
import { isSafeHttpUrl, positiveIntId, safePgError } from "@/lib/security";
import { requireUser, type CurrentUser } from "@/lib/session";

export type CmsActionResult = { ok: boolean; message: string };

function canManageCmsSchool(user: CurrentUser, schoolId: number | null): string | null {
  if (schoolId !== null) {
    if (!canWriteSchool(user, schoolId)) {
      return "Unit sekolah di luar cakupan akses Anda.";
    }
    return null;
  }
  if (!isGlobalRole(user.role)) {
    return "Hanya admin tingkat Yayasan yang dapat mengelola konten global.";
  }
  return null;
}

async function guardCmsRoute(route: string) {
  const user = await requireUser();
  if (!canAccess(user, route)) {
    return { user: null, error: "Anda tidak memiliki izin mengelola CMS Website." };
  }
  return { user, error: null };
}

function isSafeCmsHref(raw: string | undefined): boolean {
  if (!raw) return true;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("\\")) {
    return true;
  }
  return isSafeHttpUrl(trimmed);
}

function revalidateCmsPaths() {
  const paths = [
    "/",
    "/lembaga",
    "/spmb",
    "/informasi",
    "/hubungi-kami",
    "/pengaturan/website/sliders",
    "/pengaturan/website/programs",
    "/pengaturan/website/posts",
    "/pengaturan/admin/cms/pages",
    "/pengaturan/admin/cms/teams",
    "/pengaturan/website/mading/moderasi",
    "/pengaturan/admin/cms/settings",
    "/area-siswa/belajar",
  ];
  for (const p of paths) revalidatePath(p);
}

// ==================== SLIDERS ====================

const sliderSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  schoolId: z.coerce.number().int().positive().optional().nullable(),
  eyebrow: z.string().trim().max(64).optional(),
  title: z.string().trim().min(3, "Judul slider wajib diisi.").max(180),
  subtitle: z.string().trim().max(320).optional(),
  ctaLabel: z.string().trim().max(64).optional(),
  ctaHref: z.string().trim().max(200).optional(),
  imageUrl: z.string().trim().max(400).optional(),
  sortOrder: z.coerce.number().int().min(1).max(100).default(1),
});

export async function upsertCmsSliderAction(
  input: unknown,
): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/website/sliders");
  if (!user) return { ok: false, message: error! };

  const parsed = sliderSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data slider tidak valid." };
  }
  if (!isSafeCmsHref(parsed.data.ctaHref)) {
    return { ok: false, message: "Tautan CTA hanya mendukung path lokal (/) atau URL https://." };
  }
  if (parsed.data.imageUrl && !isSafeHttpUrl(parsed.data.imageUrl)) {
    return { ok: false, message: "URL gambar hanya mendukung protokol http:// atau https://." };
  }

  const requestedSchoolId = parsed.data.schoolId ?? null;
  const targetErr = canManageCmsSchool(user, requestedSchoolId);
  if (targetErr) return { ok: false, message: targetErr };

  try {
    if (parsed.data.id) {
      const [existing] = await db
        .select()
        .from(schema.cmsSliders)
        .where(eq(schema.cmsSliders.id, parsed.data.id))
        .limit(1);
      if (!existing) return { ok: false, message: "Slider tidak ditemukan." };
      // Verify tenant ownership on EXISTING record before update (DEF-006)
      const existErr = canManageCmsSchool(user, existing.schoolId);
      if (existErr) return { ok: false, message: existErr };

      const finalSchoolId = isGlobalRole(user.role) ? requestedSchoolId : existing.schoolId;
      await db
        .update(schema.cmsSliders)
        .set({
          schoolId: finalSchoolId,
          eyebrow: parsed.data.eyebrow || null,
          title: parsed.data.title,
          subtitle: parsed.data.subtitle || null,
          ctaLabel: parsed.data.ctaLabel || null,
          ctaHref: parsed.data.ctaHref || null,
          imageUrl: parsed.data.imageUrl || null,
          sortOrder: parsed.data.sortOrder,
        })
        .where(eq(schema.cmsSliders.id, existing.id));

      await recordAudit({
        userId: user.id,
        schoolId: finalSchoolId,
        action: "UPDATE_CMS_SLIDER",
        entity: "cms_sliders",
        entityId: existing.id,
      });
      revalidateCmsPaths();
      return { ok: true, message: "Slider tampilan diperbarui." };
    }

    const [foundation] = await db.select().from(schema.foundations).limit(1);
    if (!foundation) return { ok: false, message: "Data yayasan tidak ditemukan." };

    const [created] = await db
      .insert(schema.cmsSliders)
      .values({
        foundationId: foundation.id,
        schoolId: requestedSchoolId,
        eyebrow: parsed.data.eyebrow || null,
        title: parsed.data.title,
        subtitle: parsed.data.subtitle || null,
        ctaLabel: parsed.data.ctaLabel || null,
        ctaHref: parsed.data.ctaHref || null,
        imageUrl: parsed.data.imageUrl || null,
        sortOrder: parsed.data.sortOrder,
        isActive: true,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: created.schoolId,
      action: "CREATE_CMS_SLIDER",
      entity: "cms_sliders",
      entityId: created.id,
    });
    revalidateCmsPaths();
    return { ok: true, message: `Slider "${created.title}" ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function toggleCmsSliderAction(id: number): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/website/sliders");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID slider tidak valid." };

  try {
    const [item] = await db
      .select()
      .from(schema.cmsSliders)
      .where(eq(schema.cmsSliders.id, id))
      .limit(1);
    if (!item) return { ok: false, message: "Slider tidak ditemukan." };
    const scopeErr = canManageCmsSchool(user, item.schoolId);
    if (scopeErr) return { ok: false, message: scopeErr };

    await db
      .update(schema.cmsSliders)
      .set({ isActive: !item.isActive })
      .where(eq(schema.cmsSliders.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: item.schoolId,
      action: "TOGGLE_CMS_SLIDER",
      entity: "cms_sliders",
      entityId: id,
      meta: { isActive: !item.isActive },
    });
    revalidateCmsPaths();
    return { ok: true, message: !item.isActive ? "Slider diaktifkan." : "Slider disembunyikan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteCmsSliderAction(id: number): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/website/sliders");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID slider tidak valid." };

  try {
    const [item] = await db
      .select()
      .from(schema.cmsSliders)
      .where(eq(schema.cmsSliders.id, id))
      .limit(1);
    if (!item) return { ok: false, message: "Slider tidak ditemukan." };
    const scopeErr = canManageCmsSchool(user, item.schoolId);
    if (scopeErr) return { ok: false, message: scopeErr };

    await db.delete(schema.cmsSliders).where(eq(schema.cmsSliders.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: item.schoolId,
      action: "DELETE_CMS_SLIDER",
      entity: "cms_sliders",
      entityId: id,
    });
    revalidateCmsPaths();
    return { ok: true, message: "Slider dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== PROGRAM UNGGULAN ====================

const programSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  schoolId: z.coerce.number().int().positive().optional().nullable(),
  category: z.string().trim().min(2).max(48),
  title: z.string().trim().min(3, "Nama program wajib diisi.").max(160),
  description: z.string().trim().min(5, "Deskripsi program wajib diisi.").max(500),
  highlightMetric: z.string().trim().max(64).optional(),
  sortOrder: z.coerce.number().int().min(1).max(100).default(1),
});

export async function upsertCmsProgramAction(
  input: unknown,
): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/website/programs");
  if (!user) return { ok: false, message: error! };

  const parsed = programSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data program tidak valid." };
  }
  const requestedSchoolId = parsed.data.schoolId ?? null;
  const targetErr = canManageCmsSchool(user, requestedSchoolId);
  if (targetErr) return { ok: false, message: targetErr };

  try {
    if (parsed.data.id) {
      const [existing] = await db
        .select()
        .from(schema.cmsPrograms)
        .where(eq(schema.cmsPrograms.id, parsed.data.id))
        .limit(1);
      if (!existing) return { ok: false, message: "Program tidak ditemukan." };
      // Verify tenant ownership on EXISTING record before update (DEF-006)
      const existErr = canManageCmsSchool(user, existing.schoolId);
      if (existErr) return { ok: false, message: existErr };

      const finalSchoolId = isGlobalRole(user.role) ? requestedSchoolId : existing.schoolId;
      await db
        .update(schema.cmsPrograms)
        .set({
          schoolId: finalSchoolId,
          category: parsed.data.category,
          title: parsed.data.title,
          description: parsed.data.description,
          highlightMetric: parsed.data.highlightMetric || null,
          sortOrder: parsed.data.sortOrder,
        })
        .where(eq(schema.cmsPrograms.id, existing.id));

      await recordAudit({
        userId: user.id,
        schoolId: finalSchoolId,
        action: "UPDATE_CMS_PROGRAM",
        entity: "cms_programs",
        entityId: existing.id,
      });
      revalidateCmsPaths();
      return { ok: true, message: `Program "${parsed.data.title}" diperbarui.` };
    }

    const [foundation] = await db.select().from(schema.foundations).limit(1);
    if (!foundation) return { ok: false, message: "Data yayasan tidak ditemukan." };

    const [created] = await db
      .insert(schema.cmsPrograms)
      .values({
        foundationId: foundation.id,
        schoolId: requestedSchoolId,
        category: parsed.data.category,
        title: parsed.data.title,
        description: parsed.data.description,
        highlightMetric: parsed.data.highlightMetric || null,
        sortOrder: parsed.data.sortOrder,
        isActive: true,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: created.schoolId,
      action: "CREATE_CMS_PROGRAM",
      entity: "cms_programs",
      entityId: created.id,
    });
    revalidateCmsPaths();
    return { ok: true, message: `Program unggulan "${created.title}" ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function toggleCmsProgramAction(id: number): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/website/programs");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID program tidak valid." };

  try {
    const [item] = await db
      .select()
      .from(schema.cmsPrograms)
      .where(eq(schema.cmsPrograms.id, id))
      .limit(1);
    if (!item) return { ok: false, message: "Program tidak ditemukan." };
    const scopeErr = canManageCmsSchool(user, item.schoolId);
    if (scopeErr) return { ok: false, message: scopeErr };

    await db
      .update(schema.cmsPrograms)
      .set({ isActive: !item.isActive })
      .where(eq(schema.cmsPrograms.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: item.schoolId,
      action: "TOGGLE_CMS_PROGRAM",
      entity: "cms_programs",
      entityId: id,
    });
    revalidateCmsPaths();
    return { ok: true, message: !item.isActive ? "Program diaktifkan." : "Program dinonaktifkan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteCmsProgramAction(id: number): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/website/programs");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID program tidak valid." };

  try {
    const [item] = await db
      .select()
      .from(schema.cmsPrograms)
      .where(eq(schema.cmsPrograms.id, id))
      .limit(1);
    if (!item) return { ok: false, message: "Program tidak ditemukan." };
    const scopeErr = canManageCmsSchool(user, item.schoolId);
    if (scopeErr) return { ok: false, message: scopeErr };

    await db.delete(schema.cmsPrograms).where(eq(schema.cmsPrograms.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: item.schoolId,
      action: "DELETE_CMS_PROGRAM",
      entity: "cms_programs",
      entityId: id,
    });
    revalidateCmsPaths();
    return { ok: true, message: "Program unggulan dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== BERITA & PENGUMUMAN PUBLIK ====================

const postSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  schoolId: z.coerce.number().int().positive().optional().nullable(),
  category: z.enum(CMS_POST_CATS).default("BERITA"),
  title: z.string().trim().min(3, "Judul artikel minimal 3 karakter.").max(180),
  summary: z.string().trim().min(5, "Ringkasan wajib diisi.").max(400),
  content: z.string().trim().min(10, "Isi berita minimal 10 karakter.").max(8000),
  publishedDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function upsertPublicPostAction(
  input: unknown,
): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/website/posts");
  if (!user) return { ok: false, message: error! };

  const parsed = postSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data artikel tidak valid." };
  }
  const requestedSchoolId = parsed.data.schoolId ?? null;
  const targetErr = canManageCmsSchool(user, requestedSchoolId);
  if (targetErr) return { ok: false, message: targetErr };

  try {
    if (parsed.data.id) {
      const [existing] = await db
        .select()
        .from(schema.publicPosts)
        .where(eq(schema.publicPosts.id, parsed.data.id))
        .limit(1);
      if (!existing) return { ok: false, message: "Artikel tidak ditemukan." };
      // Verify tenant ownership on EXISTING record before update (DEF-006)
      const existErr = canManageCmsSchool(user, existing.schoolId);
      if (existErr) return { ok: false, message: existErr };

      const finalSchoolId = isGlobalRole(user.role) ? requestedSchoolId : existing.schoolId;
      await db
        .update(schema.publicPosts)
        .set({
          schoolId: finalSchoolId,
          category: parsed.data.category,
          title: parsed.data.title,
          summary: parsed.data.summary,
          content: parsed.data.content,
          publishedDate: parsed.data.publishedDate,
        })
        .where(eq(schema.publicPosts.id, existing.id));

      await recordAudit({
        userId: user.id,
        schoolId: finalSchoolId,
        action: "UPDATE_PUBLIC_POST",
        entity: "public_posts",
        entityId: existing.id,
      });
      revalidateCmsPaths();
      return { ok: true, message: `Artikel "${parsed.data.title}" diperbarui.` };
    }

    const [foundation] = await db.select().from(schema.foundations).limit(1);
    if (!foundation) return { ok: false, message: "Data yayasan tidak ditemukan." };

    const baseSlug = slugifyTitle(parsed.data.title);
    const slug = `${baseSlug}-${String(Date.now()).slice(-4)}-${Math.floor(10 + Math.random() * 89)}`;
    const [created] = await db
      .insert(schema.publicPosts)
      .values({
        foundationId: foundation.id,
        schoolId: requestedSchoolId,
        category: parsed.data.category,
        slug,
        title: parsed.data.title,
        summary: parsed.data.summary,
        content: parsed.data.content,
        publishedDate: parsed.data.publishedDate,
        isPublished: true,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: created.schoolId,
      action: "CREATE_PUBLIC_POST",
      entity: "public_posts",
      entityId: created.id,
    });
    revalidateCmsPaths();
    return { ok: true, message: `Artikel "${created.title}" diterbitkan ke /informasi.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function togglePublicPostAction(id: number): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/website/posts");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID artikel tidak valid." };

  try {
    const [post] = await db
      .select()
      .from(schema.publicPosts)
      .where(eq(schema.publicPosts.id, id))
      .limit(1);
    if (!post) return { ok: false, message: "Artikel tidak ditemukan." };
    const scopeErr = canManageCmsSchool(user, post.schoolId);
    if (scopeErr) return { ok: false, message: scopeErr };

    await db
      .update(schema.publicPosts)
      .set({ isPublished: !post.isPublished })
      .where(eq(schema.publicPosts.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: post.schoolId,
      action: "TOGGLE_PUBLIC_POST",
      entity: "public_posts",
      entityId: id,
    });
    revalidateCmsPaths();
    return {
      ok: true,
      message: !post.isPublished ? "Artikel dipublikasikan." : "Artikel disimpan sebagai draft.",
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deletePublicPostAction(id: number): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/website/posts");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID artikel tidak valid." };

  try {
    const [post] = await db
      .select()
      .from(schema.publicPosts)
      .where(eq(schema.publicPosts.id, id))
      .limit(1);
    if (!post) return { ok: false, message: "Artikel tidak ditemukan." };
    const scopeErr = canManageCmsSchool(user, post.schoolId);
    if (scopeErr) return { ok: false, message: scopeErr };

    await db.delete(schema.publicPosts).where(eq(schema.publicPosts.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: post.schoolId,
      action: "DELETE_PUBLIC_POST",
      entity: "public_posts",
      entityId: id,
    });
    revalidateCmsPaths();
    return { ok: true, message: "Artikel dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== HALAMAN PROFIL WEB ====================

const pageSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  slug: z.string().trim().min(2).max(64),
  eyebrow: z.string().trim().min(2).max(64),
  title: z.string().trim().min(2).max(160),
  subtitle: z.string().trim().min(2).max(300),
  body: z.string().trim().min(10).max(8000),
  sortOrder: z.coerce.number().int().min(1).max(100).default(1),
});

export async function upsertCmsPageAction(
  input: unknown,
): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/admin/cms/pages");
  if (!user) return { ok: false, message: error! };
  const globalErr = canManageCmsSchool(user, null);
  if (globalErr) return { ok: false, message: globalErr };

  const parsed = pageSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data halaman tidak valid." };
  }

  try {
    const cleanSlug = slugifyTitle(parsed.data.slug);
    if (parsed.data.id) {
      const [existing] = await db
        .select()
        .from(schema.cmsPages)
        .where(eq(schema.cmsPages.id, parsed.data.id))
        .limit(1);
      if (!existing) return { ok: false, message: "Halaman tidak ditemukan." };

      await db
        .update(schema.cmsPages)
        .set({
          slug: cleanSlug,
          eyebrow: parsed.data.eyebrow,
          title: parsed.data.title,
          subtitle: parsed.data.subtitle,
          body: parsed.data.body,
          sortOrder: parsed.data.sortOrder,
          updatedAt: new Date(),
        })
        .where(eq(schema.cmsPages.id, parsed.data.id));
      await recordAudit({
        userId: user.id,
        action: "UPDATE_CMS_PAGE",
        entity: "cms_pages",
        entityId: parsed.data.id,
      });
      revalidateCmsPaths();
      revalidatePath(`/profil/${cleanSlug}`);
      return { ok: true, message: `Halaman /profil/${cleanSlug} diperbarui.` };
    }

    const [dup] = await db
      .select({ id: schema.cmsPages.id })
      .from(schema.cmsPages)
      .where(eq(schema.cmsPages.slug, cleanSlug))
      .limit(1);
    if (dup) return { ok: false, message: `Slug "${cleanSlug}" sudah dipakai.` };

    const [foundation] = await db.select().from(schema.foundations).limit(1);
    if (!foundation) return { ok: false, message: "Data yayasan tidak ditemukan." };

    const [created] = await db
      .insert(schema.cmsPages)
      .values({
        foundationId: foundation.id,
        slug: cleanSlug,
        eyebrow: parsed.data.eyebrow,
        title: parsed.data.title,
        subtitle: parsed.data.subtitle,
        body: parsed.data.body,
        sortOrder: parsed.data.sortOrder,
        isPublished: true,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      action: "CREATE_CMS_PAGE",
      entity: "cms_pages",
      entityId: created.id,
    });
    revalidateCmsPaths();
    revalidatePath(`/profil/${cleanSlug}`);
    return { ok: true, message: `Halaman /profil/${created.slug} dibuat.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function toggleCmsPageAction(id: number): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/admin/cms/pages");
  if (!user) return { ok: false, message: error! };
  const globalErr = canManageCmsSchool(user, null);
  if (globalErr) return { ok: false, message: globalErr };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID halaman tidak valid." };

  try {
    const [page] = await db
      .select()
      .from(schema.cmsPages)
      .where(eq(schema.cmsPages.id, id))
      .limit(1);
    if (!page) return { ok: false, message: "Halaman tidak ditemukan." };

    await db
      .update(schema.cmsPages)
      .set({ isPublished: !page.isPublished })
      .where(eq(schema.cmsPages.id, id));
    await recordAudit({
      userId: user.id,
      action: "TOGGLE_CMS_PAGE",
      entity: "cms_pages",
      entityId: id,
    });
    revalidateCmsPaths();
    revalidatePath(`/profil/${page.slug}`);
    return { ok: true, message: !page.isPublished ? "Halaman dipublikasikan." : "Halaman disembunyikan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteCmsPageAction(id: number): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/admin/cms/pages");
  if (!user) return { ok: false, message: error! };
  const globalErr = canManageCmsSchool(user, null);
  if (globalErr) return { ok: false, message: globalErr };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID halaman tidak valid." };

  try {
    await db.delete(schema.cmsPages).where(eq(schema.cmsPages.id, id));
    await recordAudit({
      userId: user.id,
      action: "DELETE_CMS_PAGE",
      entity: "cms_pages",
      entityId: id,
    });
    revalidateCmsPaths();
    return { ok: true, message: "Halaman profil dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== STRUKTUR ORGANISASI WEB ====================

const teamSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  schoolId: z.coerce.number().int().positive().optional().nullable(),
  fullName: z.string().trim().min(2).max(140),
  roleTitle: z.string().trim().min(2).max(140),
  division: z.string().trim().min(2).max(64),
  bio: z.string().trim().max(400).optional(),
  sortOrder: z.coerce.number().int().min(1).max(100).default(1),
});

export async function upsertCmsTeamAction(
  input: unknown,
): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/admin/cms/teams");
  if (!user) return { ok: false, message: error! };

  const parsed = teamSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data pengurus tidak valid." };
  }
  const requestedSchoolId = parsed.data.schoolId ?? null;
  const targetErr = canManageCmsSchool(user, requestedSchoolId);
  if (targetErr) return { ok: false, message: targetErr };

  try {
    if (parsed.data.id) {
      const [existing] = await db
        .select()
        .from(schema.cmsTeams)
        .where(eq(schema.cmsTeams.id, parsed.data.id))
        .limit(1);
      if (!existing) return { ok: false, message: "Data struktur tidak ditemukan." };
      // Verify tenant ownership on EXISTING record before update (DEF-006)
      const existErr = canManageCmsSchool(user, existing.schoolId);
      if (existErr) return { ok: false, message: existErr };

      const finalSchoolId = isGlobalRole(user.role) ? requestedSchoolId : existing.schoolId;
      await db
        .update(schema.cmsTeams)
        .set({
          schoolId: finalSchoolId,
          fullName: parsed.data.fullName,
          roleTitle: parsed.data.roleTitle,
          division: parsed.data.division,
          bio: parsed.data.bio || null,
          sortOrder: parsed.data.sortOrder,
        })
        .where(eq(schema.cmsTeams.id, existing.id));

      await recordAudit({
        userId: user.id,
        schoolId: finalSchoolId,
        action: "UPDATE_CMS_TEAM",
        entity: "cms_teams",
        entityId: existing.id,
      });
      revalidateCmsPaths();
      return { ok: true, message: `Profil "${parsed.data.fullName}" diperbarui.` };
    }

    const [foundation] = await db.select().from(schema.foundations).limit(1);
    if (!foundation) return { ok: false, message: "Data yayasan tidak ditemukan." };

    const [created] = await db
      .insert(schema.cmsTeams)
      .values({
        foundationId: foundation.id,
        schoolId: requestedSchoolId,
        fullName: parsed.data.fullName,
        roleTitle: parsed.data.roleTitle,
        division: parsed.data.division,
        bio: parsed.data.bio || null,
        sortOrder: parsed.data.sortOrder,
        isActive: true,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: created.schoolId,
      action: "CREATE_CMS_TEAM",
      entity: "cms_teams",
      entityId: created.id,
    });
    revalidateCmsPaths();
    return { ok: true, message: `Anggota struktur "${created.fullName}" ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function toggleCmsTeamAction(id: number): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/admin/cms/teams");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID struktur tidak valid." };

  try {
    const [item] = await db
      .select()
      .from(schema.cmsTeams)
      .where(eq(schema.cmsTeams.id, id))
      .limit(1);
    if (!item) return { ok: false, message: "Data tidak ditemukan." };
    const scopeErr = canManageCmsSchool(user, item.schoolId);
    if (scopeErr) return { ok: false, message: scopeErr };

    await db
      .update(schema.cmsTeams)
      .set({ isActive: !item.isActive })
      .where(eq(schema.cmsTeams.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: item.schoolId,
      action: "TOGGLE_CMS_TEAM",
      entity: "cms_teams",
      entityId: id,
    });
    revalidateCmsPaths();
    return { ok: true, message: !item.isActive ? "Ditampilkan." : "Disembunyikan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteCmsTeamAction(id: number): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/admin/cms/teams");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID struktur tidak valid." };

  try {
    const [item] = await db
      .select()
      .from(schema.cmsTeams)
      .where(eq(schema.cmsTeams.id, id))
      .limit(1);
    if (!item) return { ok: false, message: "Data tidak ditemukan." };
    const scopeErr = canManageCmsSchool(user, item.schoolId);
    if (scopeErr) return { ok: false, message: scopeErr };

    await db.delete(schema.cmsTeams).where(eq(schema.cmsTeams.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: item.schoolId,
      action: "DELETE_CMS_TEAM",
      entity: "cms_teams",
      entityId: id,
    });
    revalidateCmsPaths();
    return { ok: true, message: "Data struktur dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== MODERASI MADING SISWA ====================

const moderateSchema = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(MADING_STATUSES),
  moderatorNote: z.string().trim().max(400).optional(),
});

export async function moderateMadingAction(
  input: unknown,
): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/website/mading/moderasi");
  if (!user) return { ok: false, message: error! };

  const parsed = moderateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Keputusan moderasi tidak valid." };
  }

  try {
    const [item] = await db
      .select()
      .from(schema.madingSubmissions)
      .where(eq(schema.madingSubmissions.id, parsed.data.id))
      .limit(1);
    if (!item) return { ok: false, message: "Karya mading tidak ditemukan." };
    const scopeErr = canManageCmsSchool(user, item.schoolId);
    if (scopeErr) return { ok: false, message: scopeErr };

    await db
      .update(schema.madingSubmissions)
      .set({
        status: parsed.data.status,
        moderatorNote: parsed.data.moderatorNote || null,
        moderatedBy: user.id,
        moderatedAt: new Date(),
      })
      .where(eq(schema.madingSubmissions.id, item.id));

    await recordAudit({
      userId: user.id,
      schoolId: item.schoolId,
      action: "MODERATE_MADING",
      entity: "mading_submissions",
      entityId: item.id,
      meta: { status: parsed.data.status },
    });
    revalidateCmsPaths();
    return { ok: true, message: `Karya "${item.title}" ditandai ${parsed.data.status}.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteMadingAction(id: number): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/website/mading/moderasi");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID karya tidak valid." };

  try {
    const [item] = await db
      .select()
      .from(schema.madingSubmissions)
      .where(eq(schema.madingSubmissions.id, id))
      .limit(1);
    if (!item) return { ok: false, message: "Karya tidak ditemukan." };
    const scopeErr = canManageCmsSchool(user, item.schoolId);
    if (scopeErr) return { ok: false, message: scopeErr };

    await db
      .delete(schema.madingSubmissions)
      .where(eq(schema.madingSubmissions.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: item.schoolId,
      action: "DELETE_MADING",
      entity: "mading_submissions",
      entityId: id,
    });
    revalidateCmsPaths();
    return { ok: true, message: "Kiriman mading dihapus." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const submitMadingSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  classroomLabel: z.string().trim().max(48).optional(),
  category: z.enum(MADING_CATEGORIES).default("OPINI"),
  title: z.string().trim().min(3, "Judul karya minimal 3 karakter.").max(180),
  content: z.string().trim().min(10, "Isi tulisan minimal 10 karakter.").max(4000),
});

export async function submitMadingAction(
  input: unknown,
): Promise<CmsActionResult> {
  const user = await requireUser();
  if (
    !canAccess(user, "/area-siswa/belajar") &&
    !canAccess(user, "/pengaturan/website/mading/moderasi")
  ) {
    return { ok: false, message: "Anda tidak memiliki izin mengirim karya mading." };
  }

  const parsed = submitMadingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data karya mading tidak valid." };
  }
  const targetSchoolId = user.role === "SISWA" && user.schoolId ? user.schoolId : parsed.data.schoolId;
  if (!canWriteSchool(user, targetSchoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    const [created] = await db
      .insert(schema.madingSubmissions)
      .values({
        schoolId: targetSchoolId,
        authorUserId: user.id,
        authorName: user.name,
        classroomLabel: parsed.data.classroomLabel || null,
        category: parsed.data.category,
        title: parsed.data.title,
        content: parsed.data.content,
        status: "PENDING",
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: targetSchoolId,
      action: "SUBMIT_MADING",
      entity: "mading_submissions",
      entityId: created.id,
    });
    revalidateCmsPaths();
    return { ok: true, message: "Karya mading dikirim dan menunggu persetujuan moderator." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== IDENTITAS APLIKASI & YAYASAN ====================

const identitySchema = z.object({
  name: z.string().trim().min(3).max(160),
  shortName: z.string().trim().min(2).max(64),
  systemName: z.string().trim().min(2).max(80),
  tagline: z.string().trim().max(320).optional(),
  heroTitle: z.string().trim().min(3).max(200),
  heroSubtitle: z.string().trim().max(400).optional(),
  versionTag: z.string().trim().max(32).optional(),
  address: z.string().trim().max(240).optional(),
  phone: z.string().trim().max(32).optional(),
  email: z.string().trim().email("Format email tidak valid.").optional().or(z.literal("")),
  chairmanName: z.string().trim().max(120).optional(),
});

export async function saveAppIdentitySettingsAction(
  input: unknown,
): Promise<CmsActionResult> {
  const { user, error } = await guardCmsRoute("/pengaturan/admin/cms/settings");
  if (!user) return { ok: false, message: error! };
  const globalErr = canManageCmsSchool(user, null);
  if (globalErr) return { ok: false, message: globalErr };

  const parsed = identitySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data identitas tidak valid." };
  }

  try {
    const [foundation] = await db.select().from(schema.foundations).limit(1);
    if (!foundation) return { ok: false, message: "Profil yayasan tidak ditemukan." };

    await db
      .update(schema.foundations)
      .set({
        name: parsed.data.name,
        shortName: parsed.data.shortName,
        systemName: parsed.data.systemName,
        tagline: parsed.data.tagline || null,
        heroTitle: parsed.data.heroTitle,
        heroSubtitle: parsed.data.heroSubtitle || null,
        versionTag: parsed.data.versionTag || null,
        address: parsed.data.address || null,
        phone: parsed.data.phone || null,
        email: parsed.data.email || null,
        chairmanName: parsed.data.chairmanName || null,
      })
      .where(eq(schema.foundations.id, foundation.id));

    await recordAudit({
      userId: user.id,
      action: "SAVE_APP_IDENTITY",
      entity: "foundations",
      entityId: foundation.id,
    });
    revalidateCmsPaths();
    return { ok: true, message: "Identitas aplikasi & profil yayasan berhasil diperbarui." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
