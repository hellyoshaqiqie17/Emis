"use server";

import { and, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { recordAudit } from "@/lib/audit";
import { canAccess } from "@/lib/nav";
import { todayIsoDate } from "@/lib/phase1-constants";
import { canWriteSchool } from "@/lib/scope-guard";
import { generateUniqueRef, positiveIntId, safePgError } from "@/lib/security";
import { requireUser } from "@/lib/session";

export type CanteenResult = {
  ok: boolean;
  message: string;
  receiptNo?: string;
};

class TxAbortError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TxAbortError";
  }
}

async function guardCanteenRoute(route: string) {
  const user = await requireUser();
  if (!canAccess(user, route)) {
    return { user: null, error: "Anda tidak memiliki izin mengakses modul kantin." };
  }
  return { user, error: null };
}

function revalidateCanteenPaths() {
  revalidatePath("/keuangan/manajemen-kantin");
  revalidatePath("/kantin/masuk");
  revalidatePath("/pesantren/tabungan");
  revalidatePath("/keuangan/akuntansi/kas");
  revalidatePath("/keuangan/akuntansi/journals");
  revalidatePath("/keuangan/akuntansi/laporan/neraca");
}

// ==================== 1. STAND MITRA KANTIN ====================

const standSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2, "Nama stand minimal 2 karakter.").max(100),
  ownerName: z.string().trim().min(2, "Nama pengelola wajib diisi.").max(100),
  phone: z.string().trim().max(32).optional(),
  commissionPct: z.coerce.number().int().min(0).max(50).default(10),
});

export async function createCanteenStandAction(
  input: unknown,
): Promise<CanteenResult> {
  const { user, error } = await guardCanteenRoute("/keuangan/manajemen-kantin");
  if (!user) return { ok: false, message: error! };

  const parsed = standSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data stand kantin tidak valid.",
    };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Sekolah di luar cakupan akses Anda." };
  }

  try {
    const [created] = await db
      .insert(schema.canteenStands)
      .values({
        schoolId: parsed.data.schoolId,
        name: parsed.data.name,
        ownerName: parsed.data.ownerName,
        phone: parsed.data.phone || null,
        commissionPct: parsed.data.commissionPct,
        balance: 0,
        isActive: true,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_CANTEEN_STAND",
      entity: "canteen_stands",
      entityId: created.id,
      meta: { name: created.name },
    });

    revalidateCanteenPaths();
    return { ok: true, message: `Stand "${created.name}" ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function toggleCanteenStandAction(id: number): Promise<CanteenResult> {
  const { user, error } = await guardCanteenRoute("/keuangan/manajemen-kantin");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID stand tidak valid." };

  try {
    const [stand] = await db
      .select()
      .from(schema.canteenStands)
      .where(eq(schema.canteenStands.id, id))
      .limit(1);
    if (!stand) return { ok: false, message: "Stand kantin tidak ditemukan." };
    if (!canWriteSchool(user, stand.schoolId)) {
      return { ok: false, message: "Sekolah di luar cakupan akses Anda." };
    }

    const nextActive = !stand.isActive;
    await db
      .update(schema.canteenStands)
      .set({ isActive: nextActive })
      .where(eq(schema.canteenStands.id, id));

    await recordAudit({
      userId: user.id,
      schoolId: stand.schoolId,
      action: "TOGGLE_CANTEEN_STAND",
      entity: "canteen_stands",
      entityId: id,
      meta: { isActive: nextActive },
    });

    revalidateCanteenPaths();
    return {
      ok: true,
      message: nextActive ? "Stand diaktifkan." : "Stand dinonaktifkan.",
    };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 2. PRODUK & STOK KANTIN ====================

const productSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  standId: z.coerce.number().int().positive(),
  sku: z.string().trim().min(2).max(32),
  name: z.string().trim().min(2, "Nama menu minimal 2 karakter.").max(100),
  category: z.enum(["MAKANAN", "MINUMAN", "SNACK", "ATK"]).default("MAKANAN"),
  price: z.coerce.number().int().positive("Harga harus lebih dari Rp 0.").max(100_000_000),
  stock: z.coerce.number().int().min(0).max(100_000).default(20),
});

export async function createCanteenProductAction(
  input: unknown,
): Promise<CanteenResult> {
  const { user, error } = await guardCanteenRoute("/keuangan/manajemen-kantin");
  if (!user) return { ok: false, message: error! };

  const parsed = productSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data produk kantin tidak valid.",
    };
  }
  if (!canWriteSchool(user, parsed.data.schoolId)) {
    return { ok: false, message: "Sekolah di luar cakupan akses Anda." };
  }

  try {
    const [stand] = await db
      .select()
      .from(schema.canteenStands)
      .where(
        and(
          eq(schema.canteenStands.id, parsed.data.standId),
          eq(schema.canteenStands.schoolId, parsed.data.schoolId),
        ),
      )
      .limit(1);
    if (!stand) return { ok: false, message: "Stand tidak sesuai dengan unit sekolah." };

    const [created] = await db
      .insert(schema.canteenProducts)
      .values({
        schoolId: parsed.data.schoolId,
        standId: parsed.data.standId,
        sku: parsed.data.sku.toUpperCase(),
        name: parsed.data.name,
        category: parsed.data.category,
        price: parsed.data.price,
        stock: parsed.data.stock,
        isActive: true,
      })
      .returning();

    await recordAudit({
      userId: user.id,
      schoolId: parsed.data.schoolId,
      action: "CREATE_CANTEEN_PRODUCT",
      entity: "canteen_products",
      entityId: created.id,
      meta: { name: created.name, price: created.price },
    });

    revalidateCanteenPaths();
    return { ok: true, message: `Menu "${created.name}" ditambahkan.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function updateCanteenProductStockAction(
  id: number,
  stock: number,
): Promise<CanteenResult> {
  const { user, error } = await guardCanteenRoute("/keuangan/manajemen-kantin");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID menu tidak valid." };
  if (!Number.isInteger(stock) || stock < 0 || stock > 100_000) {
    return { ok: false, message: "Stok harus bilangan bulat antara 0 dan 100.000." };
  }

  try {
    const [prod] = await db
      .select()
      .from(schema.canteenProducts)
      .where(eq(schema.canteenProducts.id, id))
      .limit(1);
    if (!prod) return { ok: false, message: "Menu tidak ditemukan." };
    if (!canWriteSchool(user, prod.schoolId)) {
      return { ok: false, message: "Sekolah di luar cakupan akses Anda." };
    }

    await db
      .update(schema.canteenProducts)
      .set({ stock })
      .where(eq(schema.canteenProducts.id, id));

    await recordAudit({
      userId: user.id,
      schoolId: prod.schoolId,
      action: "UPDATE_CANTEEN_STOCK",
      entity: "canteen_products",
      entityId: id,
      meta: { previousStock: prod.stock, nextStock: stock },
    });

    revalidateCanteenPaths();
    return { ok: true, message: `Stok ${prod.name} diperbarui menjadi ${stock}.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

export async function deleteCanteenProductAction(
  id: number,
): Promise<CanteenResult> {
  const { user, error } = await guardCanteenRoute("/keuangan/manajemen-kantin");
  if (!user) return { ok: false, message: error! };
  if (!positiveIntId.safeParse(id).success) return { ok: false, message: "ID menu tidak valid." };

  try {
    const [prod] = await db
      .select()
      .from(schema.canteenProducts)
      .where(eq(schema.canteenProducts.id, id))
      .limit(1);
    if (!prod) return { ok: false, message: "Menu tidak ditemukan." };
    if (!canWriteSchool(user, prod.schoolId)) {
      return { ok: false, message: "Sekolah di luar cakupan akses Anda." };
    }

    await db.delete(schema.canteenProducts).where(eq(schema.canteenProducts.id, id));
    await recordAudit({
      userId: user.id,
      schoolId: prod.schoolId,
      action: "DELETE_CANTEEN_PRODUCT",
      entity: "canteen_products",
      entityId: id,
    });
    revalidateCanteenPaths();
    return { ok: true, message: `Menu "${prod.name}" dihapus.` };
  } catch (err) {
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 3. PENCAIRAN DANA STAND (ATOMIC SETTLEMENT) ====================

const settlementSchema = z.object({
  standId: z.coerce.number().int().positive(),
  amount: z.coerce.number().int().positive("Nominal pencairan harus > Rp 0.").max(10_000_000_000),
  notes: z.string().trim().max(200).optional(),
  idempotencyKey: z.string().trim().min(4).max(64).optional(),
});

export async function settleCanteenStandAction(
  input: unknown,
): Promise<CanteenResult> {
  const { user, error } = await guardCanteenRoute("/keuangan/manajemen-kantin");
  if (!user) return { ok: false, message: error! };

  const parsed = settlementSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data pencairan tidak valid.",
    };
  }
  const d = parsed.data;

  try {
    const res = await db.transaction(async (tx) => {
      if (d.idempotencyKey) {
        const [dup] = await tx
          .select({ id: schema.canteenSettlements.id })
          .from(schema.canteenSettlements)
          .where(eq(schema.canteenSettlements.idempotencyKey, d.idempotencyKey))
          .limit(1);
        if (dup) throw new TxAbortError("Permintaan pencairan duplikat sudah diproses.");
      }

      const [stand] = await tx
        .select()
        .from(schema.canteenStands)
        .where(eq(schema.canteenStands.id, d.standId))
        .limit(1);
      if (!stand) throw new TxAbortError("Stand tidak ditemukan.");
      if (!canWriteSchool(user, stand.schoolId)) {
        throw new TxAbortError("Sekolah di luar cakupan akses Anda.");
      }

      // Atomic conditional balance debit prevents concurrent double-settlement (DEF-009)
      const [debited] = await tx
        .update(schema.canteenStands)
        .set({ balance: sql`${schema.canteenStands.balance} - ${d.amount}` })
        .where(
          and(
            eq(schema.canteenStands.id, stand.id),
            gte(schema.canteenStands.balance, d.amount),
          ),
        )
        .returning();

      if (!debited) {
        throw new TxAbortError("Nominal pencairan melebihi saldo hak stand saat ini.");
      }

      const settledDate = todayIsoDate();
      await tx.insert(schema.canteenSettlements).values({
        schoolId: stand.schoolId,
        standId: stand.id,
        idempotencyKey: d.idempotencyKey ?? null,
        amount: d.amount,
        settledDate,
        notes: d.notes || `Pencairan hasil penjualan ${stand.name}`,
        createdBy: user.id,
      });

      // Strictly scope active CoA to school or global foundation (DEF-009)
      const coas = await tx
        .select()
        .from(schema.chartOfAccounts)
        .where(
          and(
            eq(schema.chartOfAccounts.isActive, true),
            or(
              eq(schema.chartOfAccounts.schoolId, stand.schoolId),
              isNull(schema.chartOfAccounts.schoolId),
            ),
          ),
        );
      const pick = (code: string) =>
        coas.find((c) => c.schoolId === stand.schoolId && c.code === code) ??
        coas.find((c) => c.schoolId === null && c.code === code);

      const kasAcc = pick("1-101") ?? coas.find((c) => c.accountType === "ASET");
      const liabilityAcc = pick("2-101") ?? coas.find((c) => c.accountType === "BEBAN");
      if (kasAcc && liabilityAcc && kasAcc.id !== liabilityAcc.id) {
        const jNo = generateUniqueRef("KSTL");
        const desc = `Pencairan dana kantin ${stand.name}`;
        const [j] = await tx
          .insert(schema.accountingJournals)
          .values({
            schoolId: stand.schoolId,
            journalNo: jNo,
            entryDate: settledDate,
            description: desc,
            reference: `STAND-${stand.id}`,
            sourceType: "CANTEEN",
            totalAmount: d.amount,
            createdBy: user.id,
          })
          .returning();
        await tx.insert(schema.accountingJournalLines).values([
          { journalId: j.id, accountId: liabilityAcc.id, debit: d.amount, credit: 0, memo: desc },
          { journalId: j.id, accountId: kasAcc.id, debit: 0, credit: d.amount, memo: desc },
        ]);
      }

      return { schoolId: stand.schoolId, standId: stand.id, standName: stand.name };
    });

    await recordAudit({
      userId: user.id,
      schoolId: res.schoolId,
      action: "SETTLE_CANTEEN_STAND",
      entity: "canteen_settlements",
      entityId: res.standId,
      meta: { amount: d.amount },
    });

    revalidateCanteenPaths();
    return {
      ok: true,
      message: `Pencairan dana untuk ${res.standName} berhasil dicatat.`,
    };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}

// ==================== 4. POS KASIR KANTIN (ATOMIC TRANSACTIONAL) ====================

const checkoutSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  paymentMethod: z.enum(["TUNAI", "QRIS", "TABUNGAN"]),
  studentProfileId: z.coerce.number().int().positive().nullable().optional(),
  buyerName: z.string().trim().max(120).optional(),
  idempotencyKey: z.string().trim().min(4).max(64).optional(),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        qty: z.coerce.number().int().min(1).max(100),
      }),
    )
    .min(1, "Keranjang masih kosong.")
    .max(50, "Maksimal 50 item per transaksi."),
});

export async function checkoutCanteenSaleAction(
  input: unknown,
): Promise<CanteenResult> {
  const { user, error } = await guardCanteenRoute("/kantin/masuk");
  if (!user) return { ok: false, message: error! };

  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Data transaksi POS tidak valid.",
    };
  }
  const d = parsed.data;
  if (!canWriteSchool(user, d.schoolId)) {
    return { ok: false, message: "Sekolah di luar cakupan akses Anda." };
  }

  // Merge duplicate productId entries BEFORE stock validation (DEF-009)
  const mergedQty = new Map<number, number>();
  for (const item of d.items) {
    mergedQty.set(item.productId, (mergedQty.get(item.productId) ?? 0) + item.qty);
  }
  const sortedProductIds = [...mergedQty.keys()].sort((a, b) => a - b);

  try {
    const res = await db.transaction(async (tx) => {
      if (d.idempotencyKey) {
        const [dup] = await tx
          .select({ receiptNo: schema.canteenSales.receiptNo })
          .from(schema.canteenSales)
          .where(eq(schema.canteenSales.idempotencyKey, d.idempotencyKey))
          .limit(1);
        if (dup) throw new TxAbortError(`Transaksi duplikat terdeteksi (${dup.receiptNo}).`);
      }

      const products = await tx
        .select()
        .from(schema.canteenProducts)
        .where(
          and(
            eq(schema.canteenProducts.schoolId, d.schoolId),
            inArray(schema.canteenProducts.id, sortedProductIds),
          ),
        );
      const prodMap = new Map(products.map((p) => [p.id, p]));

      const standIds = [...new Set(products.map((p) => p.standId))].sort((a, b) => a - b);
      const stands =
        standIds.length > 0
          ? await tx
              .select()
              .from(schema.canteenStands)
              .where(
                and(
                  eq(schema.canteenStands.schoolId, d.schoolId),
                  inArray(schema.canteenStands.id, standIds),
                ),
              )
          : [];
      const standMap = new Map(stands.map((s) => [s.id, s]));

      let totalAmount = 0;
      const lineItems: schema.CanteenSaleItem[] = [];
      const grossByStand = new Map<number, number>();

      // Validate products & stands + execute atomic conditional stock decrements in sorted ID order
      for (const productId of sortedProductIds) {
        const qty = mergedQty.get(productId)!;
        const prod = prodMap.get(productId);
        if (!prod || !prod.isActive) {
          throw new TxAbortError("Salah satu produk tidak ditemukan atau nonaktif.");
        }
        const stand = standMap.get(prod.standId);
        if (!stand || !stand.isActive) {
          throw new TxAbortError(`Stand untuk produk "${prod.name}" sedang nonaktif.`);
        }

        const [decremented] = await tx
          .update(schema.canteenProducts)
          .set({ stock: sql`${schema.canteenProducts.stock} - ${qty}` })
          .where(
            and(
              eq(schema.canteenProducts.id, prod.id),
              eq(schema.canteenProducts.schoolId, d.schoolId),
              eq(schema.canteenProducts.isActive, true),
              gte(schema.canteenProducts.stock, qty),
            ),
          )
          .returning({ stock: schema.canteenProducts.stock });

        if (!decremented) {
          throw new TxAbortError(`Stok "${prod.name}" tidak mencukupi (tersedia ${prod.stock}).`);
        }

        const subtotal = prod.price * qty;
        totalAmount += subtotal;
        lineItems.push({
          productId: prod.id,
          name: prod.name,
          qty,
          price: prod.price,
        });
        grossByStand.set(prod.standId, (grossByStand.get(prod.standId) ?? 0) + subtotal);
      }

      // Validate studentProfileId belongs to target school for ALL payment methods (DEF-009)
      let resolvedBuyerName = d.buyerName?.trim() || "Pembeli Umum";
      let verifiedStudentId: number | null = null;
      if (d.studentProfileId) {
        const [sp] = await tx
          .select({
            profileId: schema.studentProfiles.id,
            schoolId: schema.studentProfiles.schoolId,
            savingsBalance: schema.studentProfiles.savingsBalance,
            name: schema.users.name,
          })
          .from(schema.studentProfiles)
          .innerJoin(schema.users, eq(schema.studentProfiles.userId, schema.users.id))
          .where(
            and(
              eq(schema.studentProfiles.id, d.studentProfileId),
              eq(schema.studentProfiles.schoolId, d.schoolId),
            ),
          )
          .limit(1);
        if (!sp) {
          throw new TxAbortError("Profil siswa tidak ditemukan pada unit sekolah ini.");
        }
        verifiedStudentId = sp.profileId;
        resolvedBuyerName = sp.name;

        if (d.paymentMethod === "TABUNGAN") {
          const [debitedSp] = await tx
            .update(schema.studentProfiles)
            .set({
              savingsBalance: sql`${schema.studentProfiles.savingsBalance} - ${totalAmount}`,
            })
            .where(
              and(
                eq(schema.studentProfiles.id, sp.profileId),
                eq(schema.studentProfiles.schoolId, d.schoolId),
                gte(schema.studentProfiles.savingsBalance, totalAmount),
              ),
            )
            .returning({ savingsBalance: schema.studentProfiles.savingsBalance });

          if (!debitedSp) {
            throw new TxAbortError(
              `Saldo tabungan ${sp.name} tidak mencukupi (tersedia Rp ${sp.savingsBalance.toLocaleString("id-ID")}).`,
            );
          }

          await tx.insert(schema.savingsTransactions).values({
            schoolId: sp.schoolId,
            studentProfileId: sp.profileId,
            type: "TARIK",
            amount: totalAmount,
            balanceAfter: debitedSp.savingsBalance,
            notes: "Belanja POS Kantin Sekolah",
            operatorId: user.id,
          });
        }
      } else if (d.paymentMethod === "TABUNGAN") {
        throw new TxAbortError("Pilih siswa / pindai RFID untuk pembayaran saldo Tabungan.");
      }

      // Atomic stand balance credits in sorted standId order
      let totalCommission = 0;
      let totalNetStand = 0;
      const orderedStandIds = [...grossByStand.keys()].sort((a, b) => a - b);
      for (const standId of orderedStandIds) {
        const standGross = grossByStand.get(standId)!;
        const st = standMap.get(standId)!;
        const comm = Math.round((standGross * st.commissionPct) / 100);
        const net = standGross - comm;
        totalCommission += comm;
        totalNetStand += net;

        await tx
          .update(schema.canteenStands)
          .set({ balance: sql`${schema.canteenStands.balance} + ${net}` })
          .where(
            and(
              eq(schema.canteenStands.id, st.id),
              eq(schema.canteenStands.schoolId, d.schoolId),
            ),
          );
      }

      const primaryStandId = orderedStandIds[0];
      const receiptNo = generateUniqueRef("POS");
      await tx.insert(schema.canteenSales).values({
        schoolId: d.schoolId,
        standId: primaryStandId,
        receiptNo,
        idempotencyKey: d.idempotencyKey ?? null,
        studentProfileId: verifiedStudentId,
        buyerName: resolvedBuyerName,
        paymentMethod: d.paymentMethod,
        totalAmount,
        commissionAmount: totalCommission,
        netStandAmount: totalNetStand,
        itemsJson: lineItems,
        cashierId: user.id,
      });

      return { receiptNo, totalAmount };
    });

    await recordAudit({
      userId: user.id,
      schoolId: d.schoolId,
      action: "CHECKOUT_CANTEEN_POS",
      entity: "canteen_sales",
      meta: { receiptNo: res.receiptNo, paymentMethod: d.paymentMethod, totalAmount: res.totalAmount },
    });

    revalidateCanteenPaths();
    return {
      ok: true,
      receiptNo: res.receiptNo,
      message: `Transaksi ${res.receiptNo} berhasil (${d.paymentMethod}).`,
    };
  } catch (err) {
    if (err instanceof TxAbortError) return { ok: false, message: err.message };
    return { ok: false, message: safePgError(err) };
  }
}
