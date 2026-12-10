"use server";

import { and, count, eq, gte, gt, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import { todayIsoDate } from "@/lib/phase1-constants";
import {
  addDaysIso,
  ASSET_CONDITIONS,
  computeLateFine,
  EBOOK_SOURCES,
  FINE_BILLING_TYPES,
  FUNDING_SOURCES,
} from "@/lib/phase5-helpers";
import { canWriteSchool } from "@/lib/scope-guard";
import {
  generateUniqueRef,
  isSafeHttpUrl,
  positiveIntId,
  safePgError,
} from "@/lib/security";
import { requireUser } from "@/lib/session";

export type ActionResult = { ok: boolean; message: string };

class TxAbortError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TxAbortError";
  }
}

async function guardRoute(route: string) {
  const user = await requireUser();
  if (!canAccess(user, route)) {
    return { user: null, error: "Anda tidak memiliki izin mengakses fitur ini." };
  }
  return { user, error: null };
}

function revalidateLibraryPaths() {
  const paths = [
    "/perpustakaan/sirkulasi",
    "/perpustakaan/buku",
    "/perpustakaan/ebook",
    "/perpustakaan/ebook/upload",
    "/perpustakaan/kategori",
    "/perpustakaan/laporan",
    "/perpustakaan/pengaturan",
    "/keuangan/pembayaran",
    "/pesantren/tabungan",
  ];
  for (const p of paths) revalidatePath(p);
}

function revalidateAssetPaths() {
  const paths = [
    "/sarpras/inventaris",
    "/sarpras/peminjaman",
    "/sarpras/laporan",
    "/sarpras/kategori",
  ];
  for (const p of paths) revalidatePath(p);
}

async function applyLibraryFineInTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  params: {
    schoolId: number;
    borrowerUserId: number | null;
    loanCode: string;
    fineAmount: number;
    fineBillingType: string;
    reason: string;
    operatorId: number;
  },
): Promise<string> {
  if (params.fineAmount <= 0) return "";
  if (params.fineBillingType === "TUNAI" || !params.borrowerUserId) {
    return ` (Denda tunai Rp ${params.fineAmount.toLocaleString("id-ID")})`;
  }

  const [sp] = await tx
    .select()
    .from(schema.studentProfiles)
    .where(
      and(
        eq(schema.studentProfiles.userId, params.borrowerUserId),
        eq(schema.studentProfiles.schoolId, params.schoolId),
      ),
    )
    .limit(1);

  if (!sp) {
    return ` (Denda tunai Rp ${params.fineAmount.toLocaleString("id-ID")})`;
  }

  if (params.fineBillingType === "TABUNGAN") {
    const [debited] = await tx
      .update(schema.studentProfiles)
      .set({
        savingsBalance: sql`${schema.studentProfiles.savingsBalance} - ${params.fineAmount}`,
      })
      .where(
        and(
          eq(schema.studentProfiles.id, sp.id),
          gte(schema.studentProfiles.savingsBalance, params.fineAmount),
        ),
      )
      .returning({ savingsBalance: schema.studentProfiles.savingsBalance });

    if (debited) {
      await tx.insert(schema.savingsTransactions).values({
        schoolId: params.schoolId,
        studentProfileId: sp.id,
        type: "TARIK",
        amount: params.fineAmount,
        balanceAfter: debited.savingsBalance,
        notes: `${params.reason} (${params.loanCode})`,
        operatorId: params.operatorId,
      });
      return ` (Dipotong dari tabungan siswa Rp ${params.fineAmount.toLocaleString("id-ID")})`;
    }
    // Fall through to TAGIHAN_SISWA if savings balance insufficient so fine is never dropped
  }

  // Create/find Denda Perpustakaan fee category and issue student bill
  let [fineFee] = await tx
    .select()
    .from(schema.feeCategories)
    .where(
      and(
        eq(schema.feeCategories.schoolId, params.schoolId),
        eq(schema.feeCategories.name, "Denda Perpustakaan"),
      ),
    )
    .limit(1);

  if (!fineFee) {
    [fineFee] = await tx
      .insert(schema.feeCategories)
      .values({
        schoolId: params.schoolId,
        name: "Denda Perpustakaan",
        defaultAmount: params.fineAmount,
        coaCode: "4-104",
        billingType: "BEBAS",
      })
      .returning();
  }

  const today = todayIsoDate();
  await tx
    .insert(schema.studentBills)
    .values({
      schoolId: params.schoolId,
      studentProfileId: sp.id,
      feeCategoryId: fineFee.id,
      periodLabel: params.loanCode.slice(0, 32),
      title: `${params.reason} (${params.loanCode})`,
      amount: params.fineAmount,
      paidAmount: 0,
      dueDate: addDaysIso(today, 7),
      status: "BELUM_LUNAS",
    })
    .onConflictDoNothing();

  return ` (Tagihan denda siswa Rp ${params.fineAmount.toLocaleString("id-ID")} diterbitkan)`;
}

// ==================== PERPUSTAKAAN: KATEGORI & RAK ====================

const taxSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  code: z.string().trim().min(1, "Kode wajib diisi.").max(24),
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(120),
  extra: z.string().trim().max(240).optional(),
});

export async function createLibraryCategoryAction(
  input: unknown,
): Promise<ActionResult> {
  const { user, error } = await guardRoute("/perpustakaan/kategori");
  if (!user) return { ok: false, message: error! };
  const parsed = taxSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data kategori tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    const [created] = await db
      .insert(schema.libraryCategories)
      .values({
        schoolId: parsed.data.schoolId,
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        description: parsed.data.extra || null,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_LIBRARY_CATEGORY",
      entity: "library_categories",
      entityId: created.id,
      meta: { code: created.code, name: created.name },
    });
    revalidateLibraryPaths();
    return { ok: true, message: `Kategori "${created.name}" ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteLibraryCategoryAction(id: number): Promise<ActionResult> {
  const { user, error } = await guardRoute("/perpustakaan/kategori");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID kategori tidak valid." };

  try {
    const [row] = await db
      .select()
      .from(schema.libraryCategories)
      .where(eq(schema.libraryCategories.id, id))
      .limit(1);
    if (!row) return { ok: false, message: "Kategori tidak ditemukan." };
    if (!canWriteSchool(user, row.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db.delete(schema.libraryCategories).where(eq(schema.libraryCategories.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: row.schoolId,
      action: "DELETE_LIBRARY_CATEGORY",
      entity: "library_categories",
      entityId: id,
    });
    revalidateLibraryPaths();
    return { ok: true, message: `Kategori "${row.name}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function createLibraryRackAction(input: unknown): Promise<ActionResult> {
  const { user, error } = await guardRoute("/perpustakaan/kategori");
  if (!user) return { ok: false, message: error! };
  const parsed = taxSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data rak tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    const [created] = await db
      .insert(schema.libraryRacks)
      .values({
        schoolId: parsed.data.schoolId,
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        location: parsed.data.extra || null,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_LIBRARY_RACK",
      entity: "library_racks",
      entityId: created.id,
      meta: { code: created.code },
    });
    revalidateLibraryPaths();
    return { ok: true, message: `Rak "${created.name}" ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteLibraryRackAction(id: number): Promise<ActionResult> {
  const { user, error } = await guardRoute("/perpustakaan/kategori");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID rak tidak valid." };

  try {
    const [row] = await db
      .select()
      .from(schema.libraryRacks)
      .where(eq(schema.libraryRacks.id, id))
      .limit(1);
    if (!row) return { ok: false, message: "Rak tidak ditemukan." };
    if (!canWriteSchool(user, row.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db.delete(schema.libraryRacks).where(eq(schema.libraryRacks.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: row.schoolId,
      action: "DELETE_LIBRARY_RACK",
      entity: "library_racks",
      entityId: id,
    });
    revalidateLibraryPaths();
    return { ok: true, message: `Rak "${row.name}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== PERPUSTAKAAN: BUKU CETAK ====================

const bookSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  schoolId: z.coerce.number().int().positive(),
  categoryId: z.coerce.number().int().positive().optional().nullable(),
  rackId: z.coerce.number().int().positive().optional().nullable(),
  code: z.string().trim().min(2, "Kode buku wajib diisi.").max(32),
  isbn: z.string().trim().max(32).optional(),
  title: z.string().trim().min(2, "Judul buku minimal 2 karakter.").max(180),
  author: z.string().trim().min(2, "Nama penulis wajib diisi.").max(120),
  publisher: z.string().trim().max(120).optional(),
  publishYear: z.coerce.number().int().min(1900).max(2100).optional().nullable(),
  totalCopies: z.coerce.number().int().min(1).max(1000).default(1),
});

async function assertLibraryRefs(
  schoolId: number,
  categoryId: number | null | undefined,
  rackId: number | null | undefined,
): Promise<string | null> {
  if (categoryId) {
    const [cat] = await db
      .select({ id: schema.libraryCategories.id })
      .from(schema.libraryCategories)
      .where(and(eq(schema.libraryCategories.id, categoryId), eq(schema.libraryCategories.schoolId, schoolId)))
      .limit(1);
    if (!cat) return "Kategori buku bukan milik unit sekolah ini.";
  }
  if (rackId) {
    const [rack] = await db
      .select({ id: schema.libraryRacks.id })
      .from(schema.libraryRacks)
      .where(and(eq(schema.libraryRacks.id, rackId), eq(schema.libraryRacks.schoolId, schoolId)))
      .limit(1);
    if (!rack) return "Rak buku bukan milik unit sekolah ini.";
  }
  return null;
}

export async function upsertLibraryBookAction(input: unknown): Promise<ActionResult> {
  const { user, error } = await guardRoute("/perpustakaan/buku");
  if (!user) return { ok: false, message: error! };
  const parsed = bookSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data buku tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    if (parsed.data.id) {
      const [existing] = await db
        .select()
        .from(schema.libraryBooks)
        .where(eq(schema.libraryBooks.id, parsed.data.id))
        .limit(1);
      if (!existing) return { ok: false, message: "Buku tidak ditemukan." };
      if (!canWriteSchool(user, existing.schoolId)) {
        return { ok: false, message: "Buku berada di luar unit Anda." };
      }

      const refErr = await assertLibraryRefs(existing.schoolId, parsed.data.categoryId, parsed.data.rackId);
      if (refErr) return { ok: false, message: refErr };

      const [{ activeLoans }] = await db
        .select({ activeLoans: count() })
        .from(schema.libraryLoans)
        .where(
          and(
            eq(schema.libraryLoans.bookId, existing.id),
            eq(schema.libraryLoans.status, "DIPINJAM"),
          ),
        );

      if (parsed.data.totalCopies < activeLoans) {
        return {
          ok: false,
          message: `Total eksemplar tidak boleh kurang dari jumlah buku yang sedang dipinjam (${activeLoans}).`,
        };
      }

      const nextAvailable = Math.max(0, parsed.data.totalCopies - activeLoans);
      await db
        .update(schema.libraryBooks)
        .set({
          categoryId: parsed.data.categoryId ?? null,
          rackId: parsed.data.rackId ?? null,
          code: parsed.data.code.toUpperCase(),
          isbn: parsed.data.isbn || null,
          title: parsed.data.title,
          author: parsed.data.author,
          publisher: parsed.data.publisher || null,
          publishYear: parsed.data.publishYear ?? null,
          totalCopies: parsed.data.totalCopies,
          availableCopies: nextAvailable,
        })
        .where(eq(schema.libraryBooks.id, existing.id));

      await recordAudit({
        userId: user.id,
        schoolId: existing.schoolId,
        action: "UPDATE_LIBRARY_BOOK",
        entity: "library_books",
        entityId: existing.id,
        meta: { title: parsed.data.title },
      });
      revalidateLibraryPaths();
      return { ok: true, message: `Data buku "${parsed.data.title}" diperbarui.` };
    }

    const refErr = await assertLibraryRefs(parsed.data.schoolId, parsed.data.categoryId, parsed.data.rackId);
    if (refErr) return { ok: false, message: refErr };

    const [created] = await db
      .insert(schema.libraryBooks)
      .values({
        schoolId: parsed.data.schoolId,
        categoryId: parsed.data.categoryId ?? null,
        rackId: parsed.data.rackId ?? null,
        code: parsed.data.code.toUpperCase(),
        isbn: parsed.data.isbn || null,
        title: parsed.data.title,
        author: parsed.data.author,
        publisher: parsed.data.publisher || null,
        publishYear: parsed.data.publishYear ?? null,
        totalCopies: parsed.data.totalCopies,
        availableCopies: parsed.data.totalCopies,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_LIBRARY_BOOK",
      entity: "library_books",
      entityId: created.id,
      meta: { title: created.title },
    });
    revalidateLibraryPaths();
    return { ok: true, message: `Buku "${created.title}" ditambahkan ke katalog.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteLibraryBookAction(id: number): Promise<ActionResult> {
  const { user, error } = await guardRoute("/perpustakaan/buku");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID buku tidak valid." };

  try {
    const [book] = await db
      .select()
      .from(schema.libraryBooks)
      .where(eq(schema.libraryBooks.id, id))
      .limit(1);
    if (!book) return { ok: false, message: "Buku tidak ditemukan." };
    if (!canWriteSchool(user, book.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    const [{ activeLoans }] = await db
      .select({ activeLoans: count() })
      .from(schema.libraryLoans)
      .where(
        and(
          eq(schema.libraryLoans.bookId, id),
          eq(schema.libraryLoans.status, "DIPINJAM"),
        ),
      );
    if (activeLoans > 0) {
      return {
        ok: false,
        message: "Tidak dapat menghapus buku yang masih memiliki peminjaman aktif.",
      };
    }

    await db.delete(schema.libraryBooks).where(eq(schema.libraryBooks.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: book.schoolId,
      action: "DELETE_LIBRARY_BOOK",
      entity: "library_books",
      entityId: id,
    });
    revalidateLibraryPaths();
    return { ok: true, message: `Buku "${book.title}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== PERPUSTAKAAN: E-BOOK ====================

const ebookSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  categoryId: z.coerce.number().int().positive().optional().nullable(),
  sourceType: z.enum(EBOOK_SOURCES).default("SEKOLAH"),
  title: z.string().trim().min(2, "Judul e-book minimal 2 karakter.").max(180),
  author: z.string().trim().min(2, "Penulis wajib diisi.").max(120),
  description: z.string().trim().max(500).optional(),
  fileUrl: z.string().trim().max(500),
  coverUrl: z.string().trim().max(500).optional(),
});

export async function createLibraryEbookAction(input: unknown): Promise<ActionResult> {
  const { user, error } = await guardRoute("/perpustakaan/ebook");
  if (!user) return { ok: false, message: error! };
  const parsed = ebookSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data e-book tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }
  // Reject javascript:, data:, file: URLs (DEF-024)
  if (!isSafeHttpUrl(parsed.data.fileUrl)) {
    return { ok: false, message: "URL file e-book wajib menggunakan protokol http:// atau https://." };
  }
  if (parsed.data.coverUrl && !isSafeHttpUrl(parsed.data.coverUrl)) {
    return { ok: false, message: "URL sampul e-book wajib menggunakan protokol http:// atau https://." };
  }

  try {
    const refErr = await assertLibraryRefs(parsed.data.schoolId, parsed.data.categoryId, null);
    if (refErr) return { ok: false, message: refErr };

    const [created] = await db
      .insert(schema.libraryEbooks)
      .values({
        schoolId: parsed.data.schoolId,
        categoryId: parsed.data.categoryId ?? null,
        sourceType: parsed.data.sourceType,
        title: parsed.data.title,
        author: parsed.data.author,
        description: parsed.data.description || null,
        fileUrl: parsed.data.fileUrl,
        coverUrl: parsed.data.coverUrl || null,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_LIBRARY_EBOOK",
      entity: "library_ebooks",
      entityId: created.id,
      meta: { title: created.title, sourceType: created.sourceType },
    });
    revalidateLibraryPaths();
    return { ok: true, message: `E-Book "${created.title}" berhasil dipublikasikan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteLibraryEbookAction(id: number): Promise<ActionResult> {
  const { user, error } = await guardRoute("/perpustakaan/ebook");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID e-book tidak valid." };

  try {
    const [ebook] = await db
      .select()
      .from(schema.libraryEbooks)
      .where(eq(schema.libraryEbooks.id, id))
      .limit(1);
    if (!ebook) return { ok: false, message: "E-Book tidak ditemukan." };
    if (!canWriteSchool(user, ebook.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db.delete(schema.libraryEbooks).where(eq(schema.libraryEbooks.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: ebook.schoolId,
      action: "DELETE_LIBRARY_EBOOK",
      entity: "library_ebooks",
      entityId: id,
    });
    revalidateLibraryPaths();
    return { ok: true, message: `E-Book "${ebook.title}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== PERPUSTAKAAN: SIRKULASI & PENGATURAN (ATOMIC) ====================

const checkoutLoanSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  bookId: z.coerce.number().int().positive(),
  borrowerUserId: z.coerce.number().int().positive().optional().nullable(),
  borrowerName: z.string().trim().min(2, "Nama peminjam wajib diisi.").max(120),
  loanDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid."),
  dueDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function checkoutLibraryLoanAction(
  input: unknown,
): Promise<ActionResult> {
  const { user, error } = await guardRoute("/perpustakaan/sirkulasi");
  if (!user) return { ok: false, message: error! };
  const parsed = checkoutLoanSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data peminjaman tidak valid." };
  }
  const d = parsed.data;
  if (!canWriteSchool(user, d.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    const res = await db.transaction(async (tx) => {
      // Verify borrower belongs to schoolId when linked (DEF-014)
      if (d.borrowerUserId) {
        const [borrower] = await tx
          .select({ id: schema.users.id })
          .from(schema.users)
          .where(and(eq(schema.users.id, d.borrowerUserId), eq(schema.users.schoolId, d.schoolId)))
          .limit(1);
        if (!borrower) {
          throw new TxAbortError("Akun peminjam bukan milik unit sekolah ini.");
        }
      }

      const [setting] = await tx
        .select()
        .from(schema.librarySettings)
        .where(eq(schema.librarySettings.schoolId, d.schoolId))
        .limit(1);
      const maxBooks = setting?.maxBooks ?? 3;
      const maxDays = setting?.maxDays ?? 7;

      // Atomic conditional stock decrement prevents last-copy race condition (DEF-020)
      const [book] = await tx
        .update(schema.libraryBooks)
        .set({ availableCopies: sql`${schema.libraryBooks.availableCopies} - 1` })
        .where(
          and(
            eq(schema.libraryBooks.id, d.bookId),
            eq(schema.libraryBooks.schoolId, d.schoolId),
            gt(schema.libraryBooks.availableCopies, 0),
          ),
        )
        .returning();

      if (!book) {
        throw new TxAbortError("Buku tidak ditemukan atau stok tersedia sedang habis dipinjam.");
      }

      if (d.borrowerUserId) {
        const [{ activeByUser }] = await tx
          .select({ activeByUser: count() })
          .from(schema.libraryLoans)
          .where(
            and(
              eq(schema.libraryLoans.schoolId, d.schoolId),
              eq(schema.libraryLoans.borrowerUserId, d.borrowerUserId),
              eq(schema.libraryLoans.status, "DIPINJAM"),
            ),
          );
        if (activeByUser >= maxBooks) {
          throw new TxAbortError(`Peminjam telah mencapai batas maksimal (${maxBooks} buku aktif).`);
        }
      }

      const dueDate = d.dueDate && d.dueDate >= d.loanDate ? d.dueDate : addDaysIso(d.loanDate, maxDays);
      const loanCode = generateUniqueRef("PJM");

      const [created] = await tx
        .insert(schema.libraryLoans)
        .values({
          schoolId: d.schoolId,
          loanCode,
          bookId: book.id,
          borrowerUserId: d.borrowerUserId ?? null,
          borrowerName: d.borrowerName,
          loanDate: d.loanDate,
          dueDate,
          returnDate: null,
          fineAmount: 0,
          status: "DIPINJAM",
        })
        .returning();

      return { id: created.id, loanCode, dueDate, bookId: book.id };
    });

    await recordAudit({
      userId: user.id,
      schoolId: d.schoolId,
      action: "CHECKOUT_LIBRARY_LOAN",
      entity: "library_loans",
      entityId: res.id,
      meta: { loanCode: res.loanCode, bookId: res.bookId },
    });
    revalidateLibraryPaths();
    return {
      ok: true,
      message: `Peminjaman ${res.loanCode} berhasil dicatat (Jatuh tempo ${res.dueDate}).`,
    };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

export async function returnLibraryLoanAction(
  id: number,
  _ignoredClientReturnDate?: string,
): Promise<ActionResult> {
  const { user, error } = await guardRoute("/perpustakaan/sirkulasi");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID peminjaman tidak valid." };
  void _ignoredClientReturnDate;

  try {
    const res = await db.transaction(async (tx) => {
      const [loan] = await tx
        .select()
        .from(schema.libraryLoans)
        .where(eq(schema.libraryLoans.id, id))
        .limit(1);
      if (!loan) throw new TxAbortError("Transaksi peminjaman tidak ditemukan.");
      if (!canWriteSchool(user, loan.schoolId)) {
        throw new TxAbortError("Unit sekolah di luar cakupan akses Anda.");
      }

      // Server-authoritative Jakarta date prevents backdating return to evade fines (DEF-025)
      const actualReturn = todayIsoDate();
      const [setting] = await tx
        .select()
        .from(schema.librarySettings)
        .where(eq(schema.librarySettings.schoolId, loan.schoolId))
        .limit(1);
      const finePerDay = setting?.finePerDay ?? 1000;
      const fineBillingType = setting?.fineBillingType ?? "TUNAI";
      const { lateDays, fineAmount } = computeLateFine(loan.dueDate, actualReturn, finePerDay);

      // Atomic transition DIPINJAM -> KEMBALI prevents double-return stock inflation
      const [claimed] = await tx
        .update(schema.libraryLoans)
        .set({
          returnDate: actualReturn,
          fineAmount,
          status: "KEMBALI",
        })
        .where(and(eq(schema.libraryLoans.id, id), eq(schema.libraryLoans.status, "DIPINJAM")))
        .returning();
      if (!claimed) throw new TxAbortError("Peminjaman ini sudah selesai diproses.");

      await tx
        .update(schema.libraryBooks)
        .set({
          availableCopies: sql`LEAST(${schema.libraryBooks.totalCopies}, ${schema.libraryBooks.availableCopies} + 1)`,
        })
        .where(eq(schema.libraryBooks.id, claimed.bookId));

      const fineNote = await applyLibraryFineInTx(tx, {
        schoolId: claimed.schoolId,
        borrowerUserId: claimed.borrowerUserId,
        loanCode: claimed.loanCode,
        fineAmount,
        fineBillingType,
        reason: "Denda keterlambatan buku",
        operatorId: user.id,
      });

      return { schoolId: claimed.schoolId, lateDays, fineAmount, fineNote };
    });

    await recordAudit({
      userId: user.id,
      schoolId: res.schoolId,
      action: "RETURN_LIBRARY_LOAN",
      entity: "library_loans",
      entityId: id,
      meta: { lateDays: res.lateDays, fineAmount: res.fineAmount },
    });
    revalidateLibraryPaths();
    return {
      ok: true,
      message:
        res.lateDays > 0
          ? `Buku dikembalikan (Terlambat ${res.lateDays} hari, denda Rp ${res.fineAmount.toLocaleString("id-ID")})${res.fineNote}.`
          : "Buku dikembalikan tepat waktu tanpa denda.",
    };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

export async function markLibraryLoanLostAction(id: number): Promise<ActionResult> {
  const { user, error } = await guardRoute("/perpustakaan/sirkulasi");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID peminjaman tidak valid." };

  try {
    const res = await db.transaction(async (tx) => {
      const [loan] = await tx
        .select()
        .from(schema.libraryLoans)
        .where(eq(schema.libraryLoans.id, id))
        .limit(1);
      if (!loan) throw new TxAbortError("Transaksi peminjaman tidak ditemukan.");
      if (!canWriteSchool(user, loan.schoolId)) {
        throw new TxAbortError("Unit sekolah di luar cakupan akses Anda.");
      }

      const [setting] = await tx
        .select()
        .from(schema.librarySettings)
        .where(eq(schema.librarySettings.schoolId, loan.schoolId))
        .limit(1);
      const lostBookFine = setting?.lostBookFine ?? 50000;
      const fineBillingType = setting?.fineBillingType ?? "TUNAI";

      const [claimed] = await tx
        .update(schema.libraryLoans)
        .set({
          returnDate: todayIsoDate(),
          fineAmount: lostBookFine,
          status: "HILANG",
        })
        .where(and(eq(schema.libraryLoans.id, id), eq(schema.libraryLoans.status, "DIPINJAM")))
        .returning();
      if (!claimed) throw new TxAbortError("Hanya peminjaman aktif yang dapat ditandai hilang.");

      // Permanently decrement total_copies when a copy is lost (DEF-025)
      await tx
        .update(schema.libraryBooks)
        .set({
          totalCopies: sql`GREATEST(${schema.libraryBooks.availableCopies}, ${schema.libraryBooks.totalCopies} - 1)`,
        })
        .where(eq(schema.libraryBooks.id, claimed.bookId));

      const fineNote = await applyLibraryFineInTx(tx, {
        schoolId: claimed.schoolId,
        borrowerUserId: claimed.borrowerUserId,
        loanCode: claimed.loanCode,
        fineAmount: lostBookFine,
        fineBillingType,
        reason: "Ganti rugi buku hilang",
        operatorId: user.id,
      });

      return { schoolId: claimed.schoolId, lostBookFine, fineNote };
    });

    await recordAudit({
      userId: user.id,
      schoolId: res.schoolId,
      action: "MARK_LIBRARY_LOAN_LOST",
      entity: "library_loans",
      entityId: id,
      meta: { lostBookFine: res.lostBookFine },
    });
    revalidateLibraryPaths();
    return {
      ok: true,
      message: `Status peminjaman ditandai HILANG dengan ganti rugi Rp ${res.lostBookFine.toLocaleString("id-ID")}${res.fineNote}.`,
    };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

const librarySettingsSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  finePerDay: z.coerce.number().int().min(0).max(500_000),
  maxBooks: z.coerce.number().int().min(1).max(30),
  maxDays: z.coerce.number().int().min(1).max(90),
  lostBookFine: z.coerce.number().int().min(0).max(5_000_000),
  fineBillingType: z.enum(FINE_BILLING_TYPES),
});

export async function saveLibrarySettingsAction(
  input: unknown,
): Promise<ActionResult> {
  const { user, error } = await guardRoute("/perpustakaan/pengaturan");
  if (!user) return { ok: false, message: error! };
  const parsed = librarySettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Pengaturan tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    await db
      .insert(schema.librarySettings)
      .values({
        schoolId: parsed.data.schoolId,
        finePerDay: parsed.data.finePerDay,
        maxBooks: parsed.data.maxBooks,
        maxDays: parsed.data.maxDays,
        lostBookFine: parsed.data.lostBookFine,
        fineBillingType: parsed.data.fineBillingType,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.librarySettings.schoolId,
        set: {
          finePerDay: parsed.data.finePerDay,
          maxBooks: parsed.data.maxBooks,
          maxDays: parsed.data.maxDays,
          lostBookFine: parsed.data.lostBookFine,
          fineBillingType: parsed.data.fineBillingType,
          updatedAt: new Date(),
        },
      });

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "SAVE_LIBRARY_SETTINGS",
      entity: "library_settings",
      entityId: parsed.data.schoolId,
      meta: parsed.data,
    });
    revalidateLibraryPaths();
    return { ok: true, message: "Aturan perpustakaan unit berhasil disimpan." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== SARPRAS: KATEGORI, INVENTARIS & PEMINJAMAN ====================

const assetCatSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  code: z.string().trim().min(1, "Kode kategori wajib diisi.").max(24),
  name: z.string().trim().min(2, "Nama kategori minimal 2 karakter.").max(120),
});

export async function createAssetCategoryAction(input: unknown): Promise<ActionResult> {
  const { user, error } = await guardRoute("/sarpras/kategori");
  if (!user) return { ok: false, message: error! };
  const parsed = assetCatSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data kategori aset tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    const [created] = await db
      .insert(schema.assetCategories)
      .values({
        schoolId: parsed.data.schoolId,
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_ASSET_CATEGORY",
      entity: "asset_categories",
      entityId: created.id,
    });
    revalidateAssetPaths();
    return { ok: true, message: `Kategori aset "${created.name}" ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteAssetCategoryAction(id: number): Promise<ActionResult> {
  const { user, error } = await guardRoute("/sarpras/kategori");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID kategori aset tidak valid." };

  try {
    const [cat] = await db
      .select()
      .from(schema.assetCategories)
      .where(eq(schema.assetCategories.id, id))
      .limit(1);
    if (!cat) return { ok: false, message: "Kategori aset tidak ditemukan." };
    if (!canWriteSchool(user, cat.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db.delete(schema.assetCategories).where(eq(schema.assetCategories.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: cat.schoolId,
      action: "DELETE_ASSET_CATEGORY",
      entity: "asset_categories",
      entityId: id,
    });
    revalidateAssetPaths();
    return { ok: true, message: `Kategori aset "${cat.name}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const createAssetSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  categoryId: z.coerce.number().int().positive().optional().nullable(),
  inventoryNo: z.string().trim().max(40).optional(),
  name: z.string().trim().min(2, "Nama barang minimal 2 karakter.").max(160),
  fundingSource: z.enum(FUNDING_SOURCES).default("YAYASAN"),
  location: z.string().trim().min(2, "Lokasi penempatan wajib diisi.").max(140),
  condition: z.enum(ASSET_CONDITIONS).default("BAIK"),
  quantity: z.coerce.number().int().min(1).max(10_000).default(1),
  unitPrice: z.coerce.number().int().min(0).max(10_000_000_000).default(0),
  acquiredDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function createAssetAction(input: unknown): Promise<ActionResult> {
  const { user, error } = await guardRoute("/sarpras/inventaris");
  if (!user) return { ok: false, message: error! };
  const parsed = createAssetSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data inventaris aset tidak valid." };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }

  try {
    if (parsed.data.categoryId) {
      const [cat] = await db
        .select({ id: schema.assetCategories.id })
        .from(schema.assetCategories)
        .where(
          and(
            eq(schema.assetCategories.id, parsed.data.categoryId),
            eq(schema.assetCategories.schoolId, parsed.data.schoolId),
          ),
        )
        .limit(1);
      if (!cat) return { ok: false, message: "Kategori aset bukan milik unit sekolah ini." };
    }

    const invNo =
      parsed.data.inventoryNo && parsed.data.inventoryNo.length >= 3
        ? parsed.data.inventoryNo.toUpperCase()
        : generateUniqueRef("INV");

    const [dup] = await db
      .select({ id: schema.assets.id })
      .from(schema.assets)
      .where(eq(schema.assets.inventoryNo, invNo))
      .limit(1);
    if (dup) {
      return { ok: false, message: `Nomor inventaris ${invNo} sudah digunakan.` };
    }

    const [created] = await db
      .insert(schema.assets)
      .values({
        schoolId: parsed.data.schoolId,
        categoryId: parsed.data.categoryId ?? null,
        inventoryNo: invNo,
        name: parsed.data.name,
        fundingSource: parsed.data.fundingSource,
        location: parsed.data.location,
        condition: parsed.data.condition,
        quantity: parsed.data.quantity,
        unitPrice: parsed.data.unitPrice,
        acquiredDate: parsed.data.acquiredDate,
        isDeleted: false,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_ASSET",
      entity: "assets",
      entityId: created.id,
      meta: { inventoryNo: invNo, name: created.name },
    });
    revalidateAssetPaths();
    return { ok: true, message: `Aset "${created.name}" (${invNo}) berhasil dicatat.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function updateAssetConditionAction(
  id: number,
  condition: (typeof ASSET_CONDITIONS)[number],
): Promise<ActionResult> {
  const { user, error } = await guardRoute("/sarpras/inventaris");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID aset tidak valid." };
  if (!ASSET_CONDITIONS.includes(condition)) {
    return { ok: false, message: "Kondisi aset tidak valid." };
  }

  try {
    const [asset] = await db
      .select()
      .from(schema.assets)
      .where(eq(schema.assets.id, id))
      .limit(1);
    if (!asset) return { ok: false, message: "Aset tidak ditemukan." };
    if (!canWriteSchool(user, asset.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    await db.update(schema.assets).set({ condition }).where(eq(schema.assets.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: asset.schoolId,
      action: "UPDATE_ASSET_CONDITION",
      entity: "assets",
      entityId: id,
      meta: { condition },
    });
    revalidateAssetPaths();
    return { ok: true, message: `Kondisi "${asset.name}" diubah menjadi ${condition}.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function toggleAssetDeleteAction(id: number): Promise<ActionResult> {
  const { user, error } = await guardRoute("/sarpras/inventaris");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID aset tidak valid." };

  try {
    const [asset] = await db
      .select()
      .from(schema.assets)
      .where(eq(schema.assets.id, id))
      .limit(1);
    if (!asset) return { ok: false, message: "Aset tidak ditemukan." };
    if (!canWriteSchool(user, asset.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    const nextDeleted = !asset.isDeleted;
    if (nextDeleted) {
      const [{ activeLoanCount }] = await db
        .select({ activeLoanCount: count() })
        .from(schema.assetLoans)
        .where(
          and(
            eq(schema.assetLoans.assetId, id),
            eq(schema.assetLoans.status, "DIPINJAM"),
          ),
        );
      if (activeLoanCount > 0) {
        return {
          ok: false,
          message: "Tidak dapat mengarsipkan aset yang sedang dipinjam aktif.",
        };
      }
    }

    await db
      .update(schema.assets)
      .set({ isDeleted: nextDeleted })
      .where(eq(schema.assets.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: asset.schoolId,
      action: nextDeleted ? "ARCHIVE_ASSET" : "RESTORE_ASSET",
      entity: "assets",
      entityId: id,
    });
    revalidateAssetPaths();
    return {
      ok: true,
      message: nextDeleted
        ? `Aset "${asset.name}" diarsipkan (soft delete).`
        : `Aset "${asset.name}" dipulihkan ke daftar aktif.`,
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

const checkoutAssetLoanSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  assetId: z.coerce.number().int().positive(),
  borrowerName: z.string().trim().min(2, "Nama peminjam wajib diisi.").max(120),
  quantity: z.coerce.number().int().min(1).max(1000).default(1),
  loanDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  expectedReturnDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  purpose: z.string().trim().max(240).optional(),
});

export async function checkoutAssetLoanAction(
  input: unknown,
): Promise<ActionResult> {
  const { user, error } = await guardRoute("/sarpras/peminjaman");
  if (!user) return { ok: false, message: error! };
  const parsed = checkoutAssetLoanSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Data peminjaman barang tidak valid." };
  }
  const d = parsed.data;
  if (!canWriteSchool(user, d.schoolId)) {
    return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
  }
  if (d.expectedReturnDate < d.loanDate) {
    return { ok: false, message: "Tanggal perkiraan kembali tidak boleh sebelum tanggal pinjam." };
  }

  try {
    const res = await db.transaction(async (tx) => {
      // Acquire exclusive row lock on the parent asset so concurrent checkouts serialize cleanly (DEF-020)
      const [asset] = await tx
        .update(schema.assets)
        .set({ isDeleted: false })
        .where(
          and(
            eq(schema.assets.id, d.assetId),
            eq(schema.assets.schoolId, d.schoolId),
            eq(schema.assets.isDeleted, false),
          ),
        )
        .returning();

      if (!asset) {
        throw new TxAbortError("Aset tidak tersedia pada unit sekolah ini.");
      }
      if (asset.condition === "RUSAK_BERAT" || asset.condition === "SERVIS") {
        throw new TxAbortError(
          `Aset "${asset.name}" berstatus ${asset.condition} dan tidak dapat dipinjamkan.`,
        );
      }

      const activeLoans = await tx
        .select({ quantity: schema.assetLoans.quantity })
        .from(schema.assetLoans)
        .where(
          and(
            eq(schema.assetLoans.assetId, asset.id),
            eq(schema.assetLoans.status, "DIPINJAM"),
          ),
        );
      const loanedQty = activeLoans.reduce((s, r) => s + r.quantity, 0);
      const remaining = Math.max(0, asset.quantity - loanedQty);
      if (d.quantity > remaining) {
        throw new TxAbortError(
          `Jumlah tersedia hanya ${remaining} unit dari total ${asset.quantity} unit.`,
        );
      }

      const [created] = await tx
        .insert(schema.assetLoans)
        .values({
          schoolId: d.schoolId,
          assetId: asset.id,
          borrowerName: d.borrowerName,
          quantity: d.quantity,
          loanDate: d.loanDate,
          expectedReturnDate: d.expectedReturnDate,
          returnedDate: null,
          purpose: d.purpose || null,
          status: "DIPINJAM",
        })
        .returning();

      return { id: created.id, assetId: asset.id, assetName: asset.name };
    });

    await recordAudit({
      userId: user.id,
      schoolId: d.schoolId,
      action: "CHECKOUT_ASSET_LOAN",
      entity: "asset_loans",
      entityId: res.id,
      meta: { assetId: res.assetId, qty: d.quantity },
    });
    revalidateAssetPaths();
    return { ok: true, message: `Peminjaman "${res.assetName}" (${d.quantity} unit) dicatat.` };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

export async function returnAssetLoanAction(id: number): Promise<ActionResult> {
  const { user, error } = await guardRoute("/sarpras/peminjaman");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID peminjaman tidak valid." };

  try {
    const [loan] = await db
      .select()
      .from(schema.assetLoans)
      .where(eq(schema.assetLoans.id, id))
      .limit(1);
    if (!loan) return { ok: false, message: "Catatan peminjaman tidak ditemukan." };
    if (!canWriteSchool(user, loan.schoolId)) {
      return { ok: false, message: "Unit sekolah di luar cakupan akses Anda." };
    }

    const [updated] = await db
      .update(schema.assetLoans)
      .set({
        status: "KEMBALI",
        returnedDate: todayIsoDate(),
      })
      .where(and(eq(schema.assetLoans.id, id), eq(schema.assetLoans.status, "DIPINJAM")))
      .returning({ id: schema.assetLoans.id });

    if (!updated) {
      return { ok: false, message: "Barang ini sudah tercatat dikembalikan." };
    }

    await recordAudit({
      userId: user.id,
      schoolId: loan.schoolId,
      action: "RETURN_ASSET_LOAN",
      entity: "asset_loans",
      entityId: id,
    });
    revalidateAssetPaths();
    return { ok: true, message: "Pengembalian barang sarpras berhasil dicatat." };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}
