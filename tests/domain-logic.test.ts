import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ChartOfAccount } from "../src/db/schema";
import {
  computeAccountBalances,
  computeBalanceSheet,
  filterJournalsByScopeAndDate,
  scopeAccountsForUnit,
  type JournalWithLines,
} from "../src/lib/accounting-math";
import { sanitizeCsvCell, serializeCsv } from "../src/lib/csv";
import {
  resolveGlobalLabelTranslation,
  translateDynamicPhrase,
} from "../src/lib/i18n-dictionary";
import {
  ALL_ASSIGNABLE_PATHS,
  canAccess,
  canPerform,
  decodeAllowedPathsMask,
  encodeAllowedPathsMask,
  extractAllowedBasePaths,
  homeForActor,
  navFor,
  PERMISSION_TREE,
  roleDisplayName,
  sanitizeAllowedPaths,
  summarizePermissionActions,
} from "../src/lib/nav";
import { resolveSafeRequestOrigin } from "../src/lib/request-origin";
import {
  computePpdbCompositeScore,
  haversineDistanceKm,
} from "../src/lib/phase6-helpers";
import {
  assertSafeExternalWebhookUrl,
  checkLoginRateLimit,
  isSafeHttpUrl,
  recordLoginFailure,
  resetLoginRateLimit,
  safePgError,
  sanitizeRelativeNextPath,
} from "../src/lib/security";
import {
  computeRemainingExamSeconds,
  EXAM_SAVE_GRACE_SECONDS,
  EXAM_SUBMIT_GRACE_SECONDS,
  formatJakartaStampWithSeconds,
  gradeCbtPgQuestions,
  isExamTimeExpired,
  matchesExamToken,
  matchesStudentGuardianName,
  parseJakartaStampToEpochMs,
  sanitizeStudentExamResult,
} from "../src/lib/student-portal-helpers";

function makeAccount(
  overrides: Partial<ChartOfAccount> & Pick<ChartOfAccount, "id" | "code" | "name" | "accountType">,
): ChartOfAccount {
  return {
    foundationId: 1,
    schoolId: null,
    parentCode: null,
    level: 2,
    normalBalance:
      overrides.accountType === "ASET" || overrides.accountType === "BEBAN"
        ? "DEBIT"
        : "KREDIT",
    reportGroup:
      overrides.accountType === "PENDAPATAN" || overrides.accountType === "BEBAN"
        ? "LABA_RUGI"
        : "NERACA",
    openingBalance: 0,
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    ...overrides,
  };
}

describe("Smart Accounting Domain Math (DEF-021)", () => {
  const coaCash = makeAccount({
    id: 1,
    code: "1-101",
    name: "Kas Tunai",
    accountType: "ASET",
    openingBalance: 15_000_000,
    schoolId: null,
  });
  const coaEquity = makeAccount({
    id: 2,
    code: "3-101",
    name: "Aset Neto",
    accountType: "MODAL",
    openingBalance: 15_000_000,
    schoolId: null,
  });
  const coaSpp = makeAccount({
    id: 3,
    code: "4-101",
    name: "Pendapatan SPP",
    accountType: "PENDAPATAN",
    openingBalance: 0,
    schoolId: null,
  });
  const coaSchool2Bank = makeAccount({
    id: 4,
    code: "1-109",
    name: "Bank Unit 2",
    accountType: "ASET",
    openingBalance: 5_000_000,
    schoolId: 2,
  });
  const allAccounts = [coaCash, coaEquity, coaSpp, coaSchool2Bank];

  const journals: JournalWithLines[] = [
    {
      id: 10,
      schoolId: null,
      schoolName: "Yayasan",
      journalNo: "JRN-YAY-1",
      entryDate: "2026-01-15",
      description: "Pendapatan global yayasan",
      reference: "REF-1",
      sourceType: "MANUAL",
      totalAmount: 1_000_000,
      isReversed: false,
      reversedJournalId: null,
      createdBy: 1,
      createdAt: new Date("2026-01-15T00:00:00Z"),
      lines: [
        {
          id: 101,
          journalId: 10,
          accountId: 1,
          debit: 1_000_000,
          credit: 0,
          memo: null,
          accountCode: "1-101",
          accountName: "Kas Tunai",
          accountType: "ASET",
        },
        {
          id: 102,
          journalId: 10,
          accountId: 3,
          debit: 0,
          credit: 1_000_000,
          memo: null,
          accountCode: "4-101",
          accountName: "Pendapatan SPP",
          accountType: "PENDAPATAN",
        },
      ],
    },
    {
      id: 11,
      schoolId: 1,
      schoolName: "SD NEGERI 1",
      journalNo: "JRN-SD-1",
      entryDate: "2026-02-05",
      description: "SPP SD Februari",
      reference: "REF-2",
      sourceType: "CASH_IN",
      totalAmount: 500_000,
      isReversed: false,
      reversedJournalId: null,
      createdBy: 1,
      createdAt: new Date("2026-02-05T00:00:00Z"),
      lines: [
        {
          id: 103,
          journalId: 11,
          accountId: 1,
          debit: 500_000,
          credit: 0,
          memo: null,
          accountCode: "1-101",
          accountName: "Kas Tunai",
          accountType: "ASET",
        },
        {
          id: 104,
          journalId: 11,
          accountId: 3,
          debit: 0,
          credit: 500_000,
          memo: null,
          accountCode: "4-101",
          accountName: "Pendapatan SPP",
          accountType: "PENDAPATAN",
        },
      ],
    },
  ];

  it("excludes foundation global journals & opening balances in unit-scoped Neraca while keeping balanced", () => {
    const unitAccounts = scopeAccountsForUnit(allAccounts, "1");
    assert.equal(unitAccounts.some((a) => a.id === 4), false);
    assert.equal(unitAccounts.find((a) => a.id === 1)?.openingBalance, 0);

    const unitJournals = filterJournalsByScopeAndDate(journals, "1");
    assert.equal(unitJournals.length, 1);
    assert.equal(unitJournals[0].journalNo, "JRN-SD-1");

    const sheet = computeBalanceSheet(unitAccounts, unitJournals, "2026-12-31");
    assert.equal(sheet.totalAssets, 500_000);
    assert.equal(sheet.totalPassiva, 500_000);
    assert.equal(sheet.isBalanced, true);
  });

  it("rolls forward entries prior to fromDate into closing balance", () => {
    const balances = computeAccountBalances(
      [coaCash, coaEquity, coaSpp],
      journals,
      "2026-02-01",
      "2026-02-28",
    );
    const cashRow = balances.find((b) => b.id === 1)!;
    assert.equal(cashRow.periodDebit, 500_000);
    // 15M opening + 1M Jan prior + 500k Feb period = 16.5M
    assert.equal(cashRow.closingBalance, 16_500_000);
  });

  it("keeps Balance Sheet balanced even when an account with activity is inactive", () => {
    const inactiveCash = { ...coaCash, isActive: false };
    const sheet = computeBalanceSheet(
      [inactiveCash, coaEquity, coaSpp],
      journals,
      "2026-12-31",
    );
    assert.equal(sheet.isBalanced, true);
    assert.equal(sheet.totalAssets, 16_500_000);
    assert.equal(sheet.totalPassiva, 16_500_000);
  });
});

describe("PPDB Haversine & Composite Scoring (DEF-025)", () => {
  it("clamps antipodal Haversine points without NaN", () => {
    const d = haversineDistanceKm(0, 0, 0, 180);
    assert.equal(Number.isNaN(d), false);
    assert.ok(d > 20_000 && d < 20_050);
  });

  it("gives 0 proximity points for missing or out-of-radius distance", () => {
    const nullDist = computePpdbCompositeScore({
      track: "ZONASI",
      distanceKm: null,
      maxZoneRadiusKm: 5,
      reportScore: 80,
      cbtScore: 80,
    });
    const outRadius = computePpdbCompositeScore({
      track: "ZONASI",
      distanceKm: 7.5,
      maxZoneRadiusKm: 5,
      reportScore: 80,
      cbtScore: 80,
    });
    const inRadius = computePpdbCompositeScore({
      track: "ZONASI",
      distanceKm: 1.0,
      maxZoneRadiusKm: 5,
      reportScore: 80,
      cbtScore: 80,
    });
    assert.equal(nullDist, outRadius);
    assert.ok(inRadius > outRadius);
  });

  it("prevents skipping CBT from outranking applicants who took CBT when requireCbt=true", () => {
    const skipped = computePpdbCompositeScore({
      track: "PRESTASI",
      distanceKm: 1,
      maxZoneRadiusKm: 5,
      reportScore: 90,
      cbtScore: null,
      requireCbt: true,
    });
    const tookCbt = computePpdbCompositeScore({
      track: "PRESTASI",
      distanceKm: 1,
      maxZoneRadiusKm: 5,
      reportScore: 90,
      cbtScore: 70,
      requireCbt: true,
    });
    assert.ok(tookCbt > skipped, `Expected ${tookCbt} > ${skipped}`);
  });
});

describe("Security Guards: Redirect, URL, SSRF, Rate Limit & CSV (DEF-013, DEF-017, DEF-024)", () => {
  it("sanitizes relative next paths against open redirect vectors", () => {
    assert.equal(sanitizeRelativeNextPath("/dashboard"), "/dashboard");
    assert.equal(
      sanitizeRelativeNextPath("/keuangan/pembayaran?tab=1"),
      "/keuangan/pembayaran?tab=1",
    );
    assert.equal(sanitizeRelativeNextPath("//evil.com"), null);
    assert.equal(sanitizeRelativeNextPath("/\\evil.com"), null);
    assert.equal(sanitizeRelativeNextPath("/%5cevil.com"), null);
    assert.equal(sanitizeRelativeNextPath("https://evil.com/phish"), null);
    assert.equal(sanitizeRelativeNextPath("/login@evil.com"), null);
  });

  it("validates safe HTTP(S) URLs and rejects javascript:/data:/file:", () => {
    assert.equal(isSafeHttpUrl("https://buku.kemdikbud.go.id/katalog"), true);
    assert.equal(isSafeHttpUrl("http://insecure.example.com"), false);
    assert.equal(isSafeHttpUrl("javascript:alert(1)"), false);
    assert.equal(isSafeHttpUrl("data:text/html,<script>alert(1)</script>"), false);
    assert.equal(isSafeHttpUrl("file:///etc/passwd"), false);
    assert.equal(isSafeHttpUrl("https://user:pass@example.com"), false);
    assert.equal(isSafeHttpUrl("/spmb", { allowRelative: true }), true);
    assert.equal(isSafeHttpUrl("//evil.com", { allowRelative: true }), false);
  });

  it("blocks SSRF targets (loopback, RFC1918, metadata, non-HTTPS, credentials)", async () => {
    const blockedUrls = [
      "http://127.0.0.1:8080/send",
      "https://127.0.0.1/send",
      "https://localhost:3000/api/health",
      "https://169.254.169.254/latest/meta-data/",
      "https://10.0.0.1/internal",
      "https://192.168.1.10/send",
      "https://metadata.google.internal/computeMetadata/v1/",
      "https://user:secret@api.fonnte.com/send",
    ];
    for (const u of blockedUrls) {
      const res = await assertSafeExternalWebhookUrl(u);
      assert.equal(res.ok, false, `Expected SSRF URL to be blocked: ${u}`);
    }
  });

  it("enforces sliding-window login rate limiting", () => {
    const key = `unit-test-${Date.now()}`;
    resetLoginRateLimit(key);
    for (let i = 0; i < 10; i++) {
      assert.equal(checkLoginRateLimit(key).allowed, true);
      recordLoginFailure(key);
    }
    const blocked = checkLoginRateLimit(key);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec >= 1);
    resetLoginRateLimit(key);
    assert.equal(checkLoginRateLimit(key).allowed, true);
  });

  it("neutralizes CSV formula injection payloads while keeping numeric values intact", () => {
    assert.equal(sanitizeCsvCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
    assert.equal(sanitizeCsvCell("+1+1"), "'+1+1");
    assert.equal(sanitizeCsvCell("-2+3"), "'-2+3");
    assert.equal(sanitizeCsvCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
    assert.equal(sanitizeCsvCell(" =HYPERLINK(\"x\")"), "\"' =HYPERLINK(\"\"x\"\")\"");
    assert.equal(sanitizeCsvCell(450000), "450000");
    assert.equal(sanitizeCsvCell(-1500), "-1500");

    const csv = serializeCsv(["Nama", "Nominal"], [["=1+1", 50000]]);
    assert.equal(csv, "Nama,Nominal\r\n'=1+1,50000");
  });
});

describe("Auth JWT Secret & Signing Guard (DEF-010)", () => {
  it("rejects missing or short AUTH_SECRET and signs/verifies valid HS256 sessions", async () => {
    const prevSecret = process.env.AUTH_SECRET;
    try {
      process.env.AUTH_SECRET = "short";
      const { signSessionToken, verifySessionToken } = await import("../src/lib/auth");
      await assert.rejects(() =>
        signSessionToken({
          sub: "1",
          userId: 1,
          role: "SUPER_ADMIN",
          schoolId: null,
          name: "Test",
          username: "admin",
          tokenVersion: 1,
        }),
      );

      process.env.AUTH_SECRET =
        "test-only-cryptographically-strong-secret-min-32-chars-abcdef123456";
      const token = await signSessionToken({
        sub: "1",
        userId: 1,
        role: "SUPER_ADMIN",
        schoolId: null,
        name: "Test",
        username: "admin",
        tokenVersion: 3,
      });
      const verified = await verifySessionToken(token);
      assert.ok(verified);
      assert.equal(verified.sub, "1");
      assert.equal(verified.userId, 1);
      assert.equal(verified.tokenVersion, 3);

      // Tampered payload rejected
      const tampered = token.slice(0, -4) + "AAAA";
      assert.equal(await verifySessionToken(tampered), null);
    } finally {
      if (prevSecret === undefined) delete process.env.AUTH_SECRET;
      else process.env.AUTH_SECRET = prevSecret;
    }
  });
});

describe("PO-Approved GURU / WALI_KELAS RBAC Matrix (DEF-034)", () => {
  it("grants GURU & WALI_KELAS schedule viewing and WALI_KELAS E-Rapor/promotion while keeping mutations & finance restricted", () => {
    assert.equal(canAccess("GURU", "/akademik/jadwal"), true);
    assert.equal(canAccess("USTADZ", "/akademik/jadwal"), true);
    assert.equal(canAccess("WALI_KELAS", "/akademik/jadwal"), true);
    assert.equal(canAccess("GURU", "/akademik/generate-jadwal-otomatis"), false);
    assert.equal(canAccess("WALI_KELAS", "/akademik/generate-jadwal-otomatis"), false);

    assert.equal(canAccess("WALI_KELAS", "/admin/erapor/kkm"), true);
    assert.equal(canAccess("WALI_KELAS", "/admin/erapor/setting"), true);
    assert.equal(canAccess("WALI_KELAS", "/admin/erapor/wali-murid"), true);
    assert.equal(canAccess("WALI_KELAS", "/kesiswaan/penaikan-kelas"), true);

    assert.equal(canAccess("GURU", "/admin/erapor/kkm"), false);
    assert.equal(canAccess("GURU", "/kesiswaan/penaikan-kelas"), false);
    assert.equal(canAccess("SISWA", "/akademik/jadwal"), false);
    assert.equal(canAccess("WALI_KELAS", "/keuangan/pembayaran"), false);
  });
});

describe("Student Portal NIS+Wali Auth, CBT Grading & Score Visibility", () => {
  it("matches guardian/father/mother names case-insensitively with normalized whitespace", () => {
    const profile = {
      guardianName: "H. Ahmad  Subandi",
      fatherName: "Budi Santoso",
      motherName: "Siti Aminah",
    };
    assert.equal(matchesStudentGuardianName("h. ahmad subandi", profile), true);
    assert.equal(matchesStudentGuardianName("  H. AHMAD   SUBANDI ", profile), true);
    assert.equal(matchesStudentGuardianName("budi santoso", profile), true);
    assert.equal(matchesStudentGuardianName("Siti Aminah", profile), true);
    assert.equal(matchesStudentGuardianName("Ahmad", profile), false);
    assert.equal(matchesStudentGuardianName(" ", profile), false);
    assert.equal(matchesStudentGuardianName("a", profile), false);
  });

  it("verifies exam tokens case-insensitively and rejects invalid tokens", () => {
    assert.equal(matchesExamToken("abc123", "ABC123"), true);
    assert.equal(matchesExamToken("  AbC123  ", "ABC123"), true);
    assert.equal(matchesExamToken("ABC124", "ABC123"), false);
    assert.equal(matchesExamToken("", "ABC123"), false);
  });

  it("auto-grades PG questions by weight while excluding ESSAY from PG denominator", () => {
    const questions = [
      { id: 101, questionType: "PG", correctAnswer: "A", weight: 20, sortOrder: 1 },
      { id: 102, questionType: "PG", correctAnswer: "C", weight: 30, sortOrder: 2 },
      { id: 103, questionType: "ESSAY", correctAnswer: "ESSAY", weight: 50, sortOrder: 3 },
    ];
    const res = gradeCbtPgQuestions(questions, {
      "101": "a",
      "102": "B",
      "103": "Jawaban uraian siswa",
    });
    assert.equal(res.pgCount, 2);
    assert.equal(res.essayCount, 1);
    assert.equal(res.totalWeight, 50);
    assert.equal(res.earnedWeight, 20);
    assert.equal(res.score, 40);
  });

  it("strictly redacts student CBT score when showResultsToStudents is false", () => {
    const completed = { id: 9, status: "SELESAI", score: 92 };
    const hidden = sanitizeStudentExamResult(completed, false, false);
    assert.equal(hidden?.score, null);
    assert.equal(hidden?.resultVisible, false);

    const visible = sanitizeStudentExamResult(completed, true, false);
    assert.equal(visible?.score, 92);
    assert.equal(visible?.resultVisible, true);

    const inProgress = sanitizeStudentExamResult(
      { id: 10, status: "MENGERJAKAN", score: 50 },
      true,
      false,
    );
    assert.equal(inProgress?.score, null);
    assert.equal(inProgress?.resultVisible, false);
  });

  it("parses WIB timestamps accurately and computes remaining exam countdown", () => {
    const startMs = parseJakartaStampToEpochMs("2026-12-03 08:00");
    assert.ok(startMs !== null);
    const nowMs = Date.parse("2026-12-03T08:15:00+07:00");
    assert.equal(computeRemainingExamSeconds("2026-12-03 08:00", 60, nowMs), 45 * 60);
    const expiredMs = Date.parse("2026-12-03T10:00:00+07:00");
    assert.equal(computeRemainingExamSeconds("2026-12-03 08:00", 60, expiredMs), 0);
  });

  it("grants SISWA access to /area-siswa/belajar, /area-siswa/ujian & /area-siswa/ujian/* while blocking admin CBT", () => {
    assert.equal(canAccess("SISWA", "/area-siswa/belajar"), true);
    assert.equal(canAccess("SISWA", "/area-siswa/ujian"), true);
    assert.equal(canAccess("SISWA", "/area-siswa/ujian/42"), true);
    assert.equal(canAccess("SISWA", "/admin/cbt/hasil"), false);
    assert.equal(canAccess("SISWA", "/admin/cbt/jadwal"), false);
  });

  it("formats second-precision WIB stamps and enforces server CBT deadlines with grace windows", () => {
    const fixed = new Date("2026-12-03T01:05:09.000Z"); // 08:05:09 WIB
    const stamp = formatJakartaStampWithSeconds(fixed);
    assert.equal(stamp, "2026-12-03 08:05:09");
    assert.equal(parseJakartaStampToEpochMs(stamp), fixed.getTime());

    const start = "2026-12-03 08:00:00";
    const startMs = parseJakartaStampToEpochMs(start)!;
    assert.equal(
      isExamTimeExpired(start, 60, startMs + (3600 + EXAM_SAVE_GRACE_SECONDS) * 1000, EXAM_SAVE_GRACE_SECONDS),
      false,
    );
    assert.equal(
      isExamTimeExpired(start, 60, startMs + (3600 + EXAM_SAVE_GRACE_SECONDS + 1) * 1000, EXAM_SAVE_GRACE_SECONDS),
      true,
    );
    assert.equal(
      isExamTimeExpired(start, 60, startMs + (3600 + EXAM_SUBMIT_GRACE_SECONDS + 1) * 1000, EXAM_SUBMIT_GRACE_SECONDS),
      true,
    );
  });

  it("maps student_profiles_school_nis_uniq 23505 violations to a clear Indonesian error", () => {
    const msg = safePgError({
      code: "23505",
      constraint: "student_profiles_school_nis_uniq",
    });
    assert.equal(msg, "NIS sudah terdaftar pada unit sekolah ini.");
  });

  it("preserves caller loopback/LAN Host origin without bouncing to localhost unless APP_URL overrides", () => {
    assert.equal(
      resolveSafeRequestOrigin("192.168.1.53:3000", "http:", "http://localhost:3000", ""),
      "http://192.168.1.53:3000",
    );
    assert.equal(
      resolveSafeRequestOrigin("127.0.0.1:3099", "http:", "http://localhost:3099", undefined),
      "http://127.0.0.1:3099",
    );
    assert.equal(
      resolveSafeRequestOrigin("[::1]:3000", "http:", "http://localhost:3000", undefined),
      "http://[::1]:3000",
    );
    assert.equal(
      resolveSafeRequestOrigin(
        "192.168.1.53:3000",
        "http:",
        "http://localhost:3000",
        "https://smartcendekia.sch.id/app",
      ),
      "https://smartcendekia.sch.id",
    );
    assert.equal(
      resolveSafeRequestOrigin("evil.com/path", "http:", "http://localhost:3000", undefined),
      "http://localhost:3000",
    );
    assert.equal(
      resolveSafeRequestOrigin("evil.com@good.com", "http:", "http://localhost:3000", undefined),
      "http://localhost:3000",
    );
  });

  it("exposes Jadwal & Presensi subtree accurately and excludes system/hidden routes", () => {
    const allGroups = PERMISSION_TREE.flatMap((s) => s.groups);
    const jadwalGroup = allGroups.find((g) => g.label === "Jadwal & Presensi");
    assert.ok(jadwalGroup, "Jadwal & Presensi group must exist in PERMISSION_TREE");
    const jadwalPaths = jadwalGroup.children.map((c) => c.href);
    assert.deepEqual(jadwalPaths, [
      "/akademik/jadwal",
      "/akademik/generate-jadwal-otomatis",
      "/pengaturan/jam-operasional",
      "/akademik/absensi/qr",
      "/akademik/absensi/input",
      "/akademik/monitoring",
      "/harilibur",
      "/akademik/absensi/monitoring-izin",
    ]);

    assert.equal(ALL_ASSIGNABLE_PATHS.includes("/profile"), false);
    assert.equal(ALL_ASSIGNABLE_PATHS.includes("/users"), false);
    assert.equal(ALL_ASSIGNABLE_PATHS.includes("/roles"), false);
    assert.equal(ALL_ASSIGNABLE_PATHS.includes("/area-siswa/ujian"), false);
  });

  it("round-trips permission bitmasks cleanly for edge middleware JWTs", () => {
    const jadwalPaths = [
      "/akademik/jadwal",
      "/akademik/generate-jadwal-otomatis",
      "/pengaturan/jam-operasional",
      "/akademik/absensi/input",
      "/akademik/monitoring",
      "/harilibur",
      "/akademik/absensi/monitoring-izin",
    ];
    const mask = encodeAllowedPathsMask(jadwalPaths);
    assert.ok(mask.length > 0 && /^[0-9a-f]+$/.test(mask));
    assert.deepEqual(decodeAllowedPathsMask(mask), jadwalPaths);

    const allMask = encodeAllowedPathsMask(ALL_ASSIGNABLE_PATHS);
    assert.deepEqual(decodeAllowedPathsMask(allMask), ALL_ASSIGNABLE_PATHS);

    const emptyMask = encodeAllowedPathsMask([]);
    assert.deepEqual(decodeAllowedPathsMask(emptyMask), []);
    assert.deepEqual(decodeAllowedPathsMask("not-hex"), []);
    assert.deepEqual(decodeAllowedPathsMask("abc"), []);
  });

  it("evaluates custom role access strictly without leaking fallback built-in permissions", () => {
    const jadwalPaths = [
      "/akademik/jadwal",
      "/akademik/generate-jadwal-otomatis",
      "/pengaturan/jam-operasional",
      "/akademik/absensi/input",
      "/akademik/monitoring",
      "/harilibur",
      "/akademik/absensi/monitoring-izin",
    ];
    const customActor = {
      role: "TATA_USAHA" as const,
      customRoleId: 99,
      customRoleName: "Koordinator Jadwal & Presensi",
      customAllowedPaths: jadwalPaths,
    };

    for (const p of jadwalPaths) {
      assert.equal(canAccess(customActor, p), true, `Must allow ${p}`);
    }
    assert.equal(canAccess(customActor, "/profile"), true);
    assert.equal(canAccess(customActor, "/keuangan/dashboard"), false);
    assert.equal(canAccess(customActor, "/master/siswa"), false);
    assert.equal(canAccess(customActor, "/e-office/surat-masuk"), false);
    assert.equal(canAccess(customActor, "/users"), false);
    assert.equal(canAccess(customActor, "/roles"), false);
    assert.equal(homeForActor(customActor), "/akademik/jadwal");
    assert.equal(roleDisplayName(customActor), "Koordinator Jadwal & Presensi");

    const sections = navFor(customActor);
    const sidebarHrefs = sections.flatMap((s) =>
      s.items.flatMap((g) => (g.href ? [g.href] : (g.children ?? []).map((c) => c.href))),
    );
    assert.deepEqual(sidebarHrefs, [...jadwalPaths, "/profile"]);

    // SUPER_ADMIN remains unrestricted even if custom fields are malformed
    assert.equal(
      canAccess(
        { role: "SUPER_ADMIN", customRoleId: 1, customAllowedPaths: [] },
        "/roles",
      ),
      true,
    );
  });

  it("evaluates direct per-user checklist permissions (customRoleId: null) for Jadwal & Presensi", () => {
    const jadwalPaths = [
      "/akademik/jadwal",
      "/akademik/generate-jadwal-otomatis",
      "/pengaturan/jam-operasional",
      "/akademik/absensi/input",
      "/akademik/monitoring",
      "/harilibur",
      "/akademik/absensi/monitoring-izin",
    ];
    const directChecklistUser = {
      role: "TATA_USAHA" as const,
      customRoleId: null,
      customRoleName: null,
      customAllowedPaths: jadwalPaths,
    };

    const mask = encodeAllowedPathsMask(jadwalPaths);
    assert.deepEqual(decodeAllowedPathsMask(mask), jadwalPaths);

    for (const p of jadwalPaths) {
      assert.equal(canAccess(directChecklistUser, p), true, `Direct checklist must allow ${p}`);
    }
    assert.equal(canAccess(directChecklistUser, "/profile"), true);
    assert.equal(canAccess(directChecklistUser, "/keuangan/dashboard"), false);
    assert.equal(canAccess(directChecklistUser, "/master/siswa"), false);
    assert.equal(canAccess(directChecklistUser, "/users"), false);
    assert.equal(canAccess(directChecklistUser, "/roles"), false);
    assert.equal(homeForActor(directChecklistUser), "/akademik/jadwal");
    assert.equal(roleDisplayName(directChecklistUser), "Akses Khusus");

    const sections = navFor(directChecklistUser);
    const sidebarHrefs = sections.flatMap((s) =>
      s.items.flatMap((g) => (g.href ? [g.href] : (g.children ?? []).map((c) => c.href))),
    );
    assert.deepEqual(sidebarHrefs, [...jadwalPaths, "/profile"]);
  });

  it("enforces granular VIEW, UPDATE, DELETE permissions while keeping legacy bare paths backward-compatible", () => {
    const sanitized = sanitizeAllowedPaths([
      "/master/tahun-ajaran:VIEW",
      "/master/siswa:UPDATE", // implies VIEW
      "/master/kelas", // legacy full shorthand -> VIEW + UPDATE + DELETE
      "/master/ruangan:VIEW",
      "/master/ruangan:UPDATE",
      "/master/ruangan:DELETE", // normalizes cleanly to bare /master/ruangan
      "/invalid/route:DELETE", // stripped
    ]);

    assert.equal(sanitized.includes("/master/tahun-ajaran:VIEW"), true);
    assert.equal(sanitized.includes("/master/siswa:VIEW"), true);
    assert.equal(sanitized.includes("/master/siswa:UPDATE"), true);
    assert.equal(sanitized.includes("/master/siswa:DELETE"), false);
    assert.equal(sanitized.includes("/master/kelas"), true);
    assert.equal(sanitized.includes("/master/ruangan"), true);
    assert.equal(sanitized.some((x) => x.startsWith("/invalid")), false);

    const summary = summarizePermissionActions(sanitized);
    assert.deepEqual(summary, { modules: 4, view: 4, update: 3, del: 2 });

    const basePaths = extractAllowedBasePaths(sanitized);
    assert.equal(basePaths.length, 4);

    // Mask round-trips base route access cleanly for Edge Middleware
    const mask = encodeAllowedPathsMask(sanitized);
    assert.deepEqual(decodeAllowedPathsMask(mask), basePaths);

    const granularActor = {
      role: "TATA_USAHA" as const,
      customRoleId: 55,
      customRoleName: "Staf Akademik Terbatas",
      customAllowedPaths: sanitized,
    };

    // VIEW-only on /master/tahun-ajaran
    assert.equal(canAccess(granularActor, "/master/tahun-ajaran"), true);
    assert.equal(canPerform(granularActor, "/master/tahun-ajaran", "VIEW"), true);
    assert.equal(canPerform(granularActor, "/master/tahun-ajaran", "UPDATE"), false);
    assert.equal(canPerform(granularActor, "/master/tahun-ajaran", "DELETE"), false);

    // VIEW + UPDATE (no DELETE) on /master/siswa
    assert.equal(canPerform(granularActor, "/master/siswa", "VIEW"), true);
    assert.equal(canPerform(granularActor, "/master/siswa", "UPDATE"), true);
    assert.equal(canPerform(granularActor, "/master/siswa", "DELETE"), false);

    // Full V+U+D on /master/kelas
    assert.equal(canPerform(granularActor, "/master/kelas", "VIEW"), true);
    assert.equal(canPerform(granularActor, "/master/kelas", "UPDATE"), true);
    assert.equal(canPerform(granularActor, "/master/kelas", "DELETE"), true);

    // Denied on unassigned module
    assert.equal(canPerform(granularActor, "/keuangan/dashboard", "VIEW"), false);
  });

  it("translates built-in UI labels, dynamic phrases, and respects DB custom overrides across EN/PT/TET", () => {
    const emptyDb = new Map<string, string>();

    // Built-in labels
    assert.equal(resolveGlobalLabelTranslation("Kehadiran per Rombel", "pt", emptyDb), "Presença por Turma");
    assert.equal(resolveGlobalLabelTranslation("Guru & PTK Aktif", "en", emptyDb), "Active Teachers & Staff");
    assert.equal(resolveGlobalLabelTranslation("Semua Lembaga", "tet", emptyDb), "Unidade Hotu");
    assert.equal(resolveGlobalLabelTranslation("Kehadiran per Rombel", "id", emptyDb), null);

    // Dynamic phrases (greetings, dates, counters)
    assert.equal(
      translateDynamicPhrase("Selamat malam, Super Administrator", "pt"),
      "Boa noite, Super Administrator",
    );
    assert.equal(
      translateDynamicPhrase("Jumat, 11 Desember 2026", "pt"),
      "Sexta-feira, 11 de Dezembro de 2026",
    );
    assert.equal(
      translateDynamicPhrase("Jumat, 11 Desember 2026", "en"),
      "Friday, 11 December 2026",
    );
    assert.equal(translateDynamicPhrase("Di 5 unit aktif", "pt"), "Em 5 unidades ativas");
    assert.equal(translateDynamicPhrase("2 siswa belum lunas", "pt"), "2 alunos em aberto");
    assert.equal(
      translateDynamicPhrase("Koleksi SPP: Desember 2026", "en"),
      "Tuition Collection: December 2026",
    );

    // Custom DB entry overrides built-in default
    const customDb = new Map<string, string>([["rombel / kelas", "Clase Khusus"]]);
    assert.equal(resolveGlobalLabelTranslation("Rombel / Kelas", "pt", customDb), "Clase Khusus");

    // Public Beranda, header/footer & login translations
    assert.equal(resolveGlobalLabelTranslation("Hubungi Kami", "pt", emptyDb), "Fale Conosco");
    assert.equal(resolveGlobalLabelTranslation("Program Keunggulan", "en", emptyDb), "Featured Programs");
    assert.equal(resolveGlobalLabelTranslation("Masuk Portal Sekolah", "tet", emptyDb), "Tama Portál Eskola");
    assert.equal(resolveGlobalLabelTranslation("Kembali ke Beranda", "pt", emptyDb), "Voltar ao Início");
    assert.equal(
      resolveGlobalLabelTranslation("Lembaga Naungan Kami (5 Unit)", "pt", emptyDb),
      "Nossas Unidades Escolares (5 Unidades)",
    );
    assert.equal(
      resolveGlobalLabelTranslation("Mari Bergabung Bersama SMART EMIS", "en", emptyDb),
      "Join SMART EMIS",
    );
    assert.equal(
      resolveGlobalLabelTranslation("18 November 2026", "pt", emptyDb),
      "18 de Novembro de 2026",
    );
  });
});
