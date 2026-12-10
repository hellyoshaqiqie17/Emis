import assert from "node:assert/strict";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { db, schema } from "../src/db";

/**
 * Concurrency & DB Integrity Verification Suite (DEF-008, DEF-009, DEF-020, DEF-022).
 * MUST be run ONLY against an isolated QA database via DATABASE_URL!
 */
async function run() {
  const dbUrl = process.env.DATABASE_URL ?? "";
  if (!dbUrl || dbUrl.includes(".data/pglite")) {
    throw new Error(
      "Refusing to run concurrency tests against default .data/pglite. Provide an isolated QA DATABASE_URL.",
    );
  }

  console.log("Running DB transaction, concurrency & constraint verification...");

  const [school] = await db.select().from(schema.schools).limit(1);
  assert.ok(school, "Seeded school required");
  const [student] = await db
    .select()
    .from(schema.studentProfiles)
    .where(eq(schema.studentProfiles.schoolId, school.id))
    .limit(1);
  const [anyStudent] = student
    ? [student]
    : await db.select().from(schema.studentProfiles).limit(1);
  assert.ok(anyStudent, "Seeded student required");
  const targetSchoolId = anyStudent.schoolId;

  const [feeCat] = await db
    .select()
    .from(schema.feeCategories)
    .where(eq(schema.feeCategories.schoolId, targetSchoolId))
    .limit(1);
  assert.ok(feeCat, "Seeded fee category required");

  // 1. Atomic SPP Bill Payment + Savings Race (2 concurrent 100k payments on 100k bill)
  const [raceBill] = await db
    .insert(schema.studentBills)
    .values({
      schoolId: targetSchoolId,
      studentProfileId: anyStudent.id,
      feeCategoryId: feeCat.id,
      periodLabel: `RACE-${Date.now()}`,
      title: "Race Test Bill",
      amount: 100_000,
      paidAmount: 0,
      dueDate: "2026-12-31",
      status: "BELUM_LUNAS",
    })
    .returning();

  const origBalance = anyStudent.savingsBalance;
  await db
    .update(schema.studentProfiles)
    .set({ savingsBalance: 120_000 })
    .where(eq(schema.studentProfiles.id, anyStudent.id));

  const attemptBillPay = async () =>
    db.transaction(async (tx) => {
      const updatedBills = await tx
        .update(schema.studentBills)
        .set({
          paidAmount: sql`${schema.studentBills.paidAmount} + 100000`,
          status: "LUNAS",
        })
        .where(
          and(
            eq(schema.studentBills.id, raceBill.id),
            lte(sql`${schema.studentBills.paidAmount} + 100000`, schema.studentBills.amount),
          ),
        )
        .returning();
      if (updatedBills.length === 0) return false;

      const updatedStudent = await tx
        .update(schema.studentProfiles)
        .set({
          savingsBalance: sql`${schema.studentProfiles.savingsBalance} - 100000`,
        })
        .where(
          and(
            eq(schema.studentProfiles.id, anyStudent.id),
            gte(schema.studentProfiles.savingsBalance, 100_000),
          ),
        )
        .returning();
      if (updatedStudent.length === 0) {
        throw new Error("Insufficient balance");
      }
      return true;
    });

  const billResults = await Promise.all([attemptBillPay(), attemptBillPay()]);
  assert.equal(billResults.filter(Boolean).length, 1, "Exactly 1 concurrent bill payment may succeed");

  const [afterBill] = await db
    .select()
    .from(schema.studentBills)
    .where(eq(schema.studentBills.id, raceBill.id));
  const [afterStudent] = await db
    .select()
    .from(schema.studentProfiles)
    .where(eq(schema.studentProfiles.id, anyStudent.id));
  assert.equal(afterBill.paidAmount, 100_000);
  assert.equal(afterStudent.savingsBalance, 20_000);
  console.log("  [PASS] Concurrent SPP bill payment + savings deduction atomic race");

  // 2. Atomic Savings Withdrawal Race (2 concurrent 15k withdrawals on 20k balance)
  const attemptWithdraw = async () =>
    db.transaction(async (tx) => {
      const rows = await tx
        .update(schema.studentProfiles)
        .set({
          savingsBalance: sql`${schema.studentProfiles.savingsBalance} - 15000`,
        })
        .where(
          and(
            eq(schema.studentProfiles.id, anyStudent.id),
            gte(schema.studentProfiles.savingsBalance, 15_000),
          ),
        )
        .returning();
      return rows.length === 1;
    });

  const withdrawResults = await Promise.all([attemptWithdraw(), attemptWithdraw()]);
  assert.equal(withdrawResults.filter(Boolean).length, 1, "Exactly 1 concurrent withdrawal may succeed");
  const [afterWithdraw] = await db
    .select()
    .from(schema.studentProfiles)
    .where(eq(schema.studentProfiles.id, anyStudent.id));
  assert.equal(afterWithdraw.savingsBalance, 5_000);
  console.log("  [PASS] Concurrent savings withdrawal atomic race");

  // 3. Atomic Online Verification Approve Race
  const [raceVerif] = await db
    .insert(schema.onlinePaymentVerifications)
    .values({
      schoolId: targetSchoolId,
      billId: raceBill.id,
      studentProfileId: anyStudent.id,
      transferAmount: 50_000,
      bankName: "BSI",
      senderName: "Tester",
      proofRef: `RACE-${Date.now()}`,
      status: "PENDING",
    })
    .returning();

  const attemptApprove = async () =>
    db.transaction(async (tx) => {
      const claimed = await tx
        .update(schema.onlinePaymentVerifications)
        .set({ status: "APPROVED" })
        .where(
          and(
            eq(schema.onlinePaymentVerifications.id, raceVerif.id),
            eq(schema.onlinePaymentVerifications.status, "PENDING"),
          ),
        )
        .returning();
      return claimed.length === 1;
    });

  const verifResults = await Promise.all([attemptApprove(), attemptApprove()]);
  assert.equal(verifResults.filter(Boolean).length, 1, "Exactly 1 approval claim may win");
  console.log("  [PASS] Concurrent online payment verification claim race");

  // 4. Atomic Canteen POS Stock Race (2 concurrent buys of last 1 item)
  const [stand] = await db.select().from(schema.canteenStands).limit(1);
  assert.ok(stand, "Seeded canteen stand required");
  const [raceProd] = await db
    .insert(schema.canteenProducts)
    .values({
      schoolId: stand.schoolId,
      standId: stand.id,
      sku: `RACE-${Date.now()}`,
      name: "Race Snack",
      category: "SNACK",
      price: 5_000,
      stock: 1,
      isActive: true,
    })
    .returning();

  const attemptPosBuy = async () =>
    db.transaction(async (tx) => {
      const rows = await tx
        .update(schema.canteenProducts)
        .set({ stock: sql`${schema.canteenProducts.stock} - 1` })
        .where(
          and(
            eq(schema.canteenProducts.id, raceProd.id),
            gte(schema.canteenProducts.stock, 1),
          ),
        )
        .returning();
      return rows.length === 1;
    });

  const posResults = await Promise.all([attemptPosBuy(), attemptPosBuy()]);
  assert.equal(posResults.filter(Boolean).length, 1, "Exactly 1 POS buy of last item may succeed");
  const [afterProd] = await db
    .select()
    .from(schema.canteenProducts)
    .where(eq(schema.canteenProducts.id, raceProd.id));
  assert.equal(afterProd.stock, 0);
  console.log("  [PASS] Concurrent canteen POS stock deduction race");

  // 5. Atomic Library Last-Copy Borrow Race
  const [book] = await db.select().from(schema.libraryBooks).limit(1);
  assert.ok(book, "Seeded library book required");
  const origAvail = book.availableCopies;
  await db
    .update(schema.libraryBooks)
    .set({ availableCopies: 1 })
    .where(eq(schema.libraryBooks.id, book.id));

  const attemptBorrow = async () =>
    db.transaction(async (tx) => {
      const rows = await tx
        .update(schema.libraryBooks)
        .set({ availableCopies: sql`${schema.libraryBooks.availableCopies} - 1` })
        .where(
          and(
            eq(schema.libraryBooks.id, book.id),
            gte(schema.libraryBooks.availableCopies, 1),
          ),
        )
        .returning();
      return rows.length === 1;
    });

  const libResults = await Promise.all([attemptBorrow(), attemptBorrow()]);
  assert.equal(libResults.filter(Boolean).length, 1, "Exactly 1 last-copy borrow may succeed");
  await db
    .update(schema.libraryBooks)
    .set({ availableCopies: origAvail })
    .where(eq(schema.libraryBooks.id, book.id));
  console.log("  [PASS] Concurrent library last-copy borrow race");

  // 6. Monotonic E-Office Letter Sequence Race
  const [fmtSetting] = await db
    .select()
    .from(schema.letterFormatSettings)
    .where(eq(schema.letterFormatSettings.schoolId, targetSchoolId))
    .limit(1);
  assert.ok(fmtSetting, "Seeded letterFormatSettings required");
  const nextSeq = async () =>
    db.transaction(async (tx) => {
      const [row] = await tx
        .update(schema.letterFormatSettings)
        .set({ lastLetterSeq: sql`${schema.letterFormatSettings.lastLetterSeq} + 1` })
        .where(eq(schema.letterFormatSettings.id, fmtSetting.id))
        .returning({ seq: schema.letterFormatSettings.lastLetterSeq });
      return row.seq;
    });
  const [seqA, seqB] = await Promise.all([nextSeq(), nextSeq()]);
  assert.notEqual(seqA, seqB, "Monotonic sequence must never issue duplicate numbers");
  console.log(`  [PASS] Concurrent E-Office monotonic sequence (${seqA}, ${seqB})`);

  // 7. DB CHECK & FK RESTRICT & UNIQUE Enforcement (DEF-022)
  await assert.rejects(
    () =>
      db
        .update(schema.studentProfiles)
        .set({ savingsBalance: -1 })
        .where(eq(schema.studentProfiles.id, anyStudent.id)),
    "Negative savings_balance must be rejected by CHECK constraint",
  );
  await assert.rejects(
    () =>
      db
        .update(schema.canteenProducts)
        .set({ stock: -1 })
        .where(eq(schema.canteenProducts.id, raceProd.id)),
    "Negative canteen stock must be rejected by CHECK constraint",
  );
  await assert.rejects(
    () =>
      db.insert(schema.studentBills).values({
        schoolId: raceBill.schoolId,
        studentProfileId: raceBill.studentProfileId,
        feeCategoryId: raceBill.feeCategoryId,
        periodLabel: raceBill.periodLabel,
        title: "Duplicate Bill",
        amount: 100_000,
        paidAmount: 0,
        dueDate: "2026-12-31",
        status: "BELUM_LUNAS",
      }),
    "Duplicate student bill period must be rejected by UNIQUE constraint",
  );

  // FK RESTRICT on chart_of_accounts referenced by accounting_journal_lines
  const [usedLine] = await db
    .select({ accountId: schema.accountingJournalLines.accountId })
    .from(schema.accountingJournalLines)
    .limit(1);
  assert.ok(usedLine, "Seeded accounting journal line required");
  await assert.rejects(
    () =>
      db
        .delete(schema.chartOfAccounts)
        .where(eq(schema.chartOfAccounts.id, usedLine.accountId)),
    "Deleting CoA referenced by journal lines must be rejected by FK RESTRICT",
  );
  console.log("  [PASS] DB CHECK, UNIQUE & FK RESTRICT constraints enforced");

  // 8. Student NIS Case/Whitespace Uniqueness & CBT Attempt Concurrency (SP-005, SP-016)
  const [sampleUser] = await db
    .select({ passwordHash: schema.users.passwordHash })
    .from(schema.users)
    .limit(1);
  assert.ok(sampleUser, "Seeded user required");
  const stampTag = Date.now();
  const [nisTempUser] = await db
    .insert(schema.users)
    .values({
      name: "Temp NIS Collision Student",
      username: `nis_dup_test_${stampTag}`,
      passwordHash: sampleUser.passwordHash,
      role: "SISWA",
      schoolId: targetSchoolId,
      isActive: true,
      hasCustomPassword: false,
      tokenVersion: 1,
    })
    .returning();
  try {
    await assert.rejects(
      () =>
        db.insert(schema.studentProfiles).values({
          userId: nisTempUser.id,
          schoolId: targetSchoolId,
          classroomId: anyStudent.classroomId,
          nis: `  ${anyStudent.nis.toUpperCase()}  `,
          gender: "L",
          guardianName: "Wali Test",
          guardianWhatsapp: "081200000001",
          status: "AKTIF",
        }),
      "Case/whitespace-equivalent NIS in same school must be rejected by student_profiles_school_nis_uniq",
    );

    const [anyExam] = await db.select().from(schema.cbtExams).limit(1);
    if (anyExam) {
      const tryStart = async () => {
        const rows = await db
          .insert(schema.cbtAttempts)
          .values({
            examId: anyExam.id,
            studentUserId: nisTempUser.id,
            participantType: "SISWA",
            startedAt: "2026-12-03 08:00:00",
            status: "MENGERJAKAN",
            cheatCount: 0,
            answersJson: {},
            score: 0,
          })
          .onConflictDoNothing({
            target: [schema.cbtAttempts.examId, schema.cbtAttempts.studentUserId],
          })
          .returning();
        return rows.length === 1;
      };
      const startRes = await Promise.all([tryStart(), tryStart()]);
      assert.equal(startRes.filter(Boolean).length, 1, "Only 1 CBT attempt may start per (examId, studentUserId)");

      const tryFinish = async () =>
        db.transaction(async (tx) => {
          const rows = await tx
            .update(schema.cbtAttempts)
            .set({ status: "SELESAI", finishedAt: "2026-12-03 08:05:00", score: 80 })
            .where(
              and(
                eq(schema.cbtAttempts.examId, anyExam.id),
                eq(schema.cbtAttempts.studentUserId, nisTempUser.id),
                eq(schema.cbtAttempts.status, "MENGERJAKAN"),
              ),
            )
            .returning();
          return rows.length === 1;
        });
      const finRes = await Promise.all([tryFinish(), tryFinish()]);
      assert.equal(finRes.filter(Boolean).length, 1, "Only 1 concurrent CBT finish may win");
    }
  } finally {
    await db.delete(schema.cbtAttempts).where(eq(schema.cbtAttempts.studentUserId, nisTempUser.id));
    await db.delete(schema.users).where(eq(schema.users.id, nisTempUser.id));
  }
  console.log("  [PASS] Student NIS unique index & CBT attempt concurrency verified");

  // Cleanup test fixtures so QA DB remains pristine
  await db.delete(schema.onlinePaymentVerifications).where(eq(schema.onlinePaymentVerifications.id, raceVerif.id));
  await db.delete(schema.studentBills).where(eq(schema.studentBills.id, raceBill.id));
  await db.delete(schema.canteenProducts).where(eq(schema.canteenProducts.id, raceProd.id));
  await db
    .update(schema.studentProfiles)
    .set({ savingsBalance: origBalance })
    .where(eq(schema.studentProfiles.id, anyStudent.id));

  console.log("ALL CONCURRENCY & INTEGRITY TESTS PASSED.");
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("CONCURRENCY TEST FAILED:", err);
    process.exit(1);
  });
