import assert from "node:assert/strict";
import fs from "node:fs";
import { eq } from "drizzle-orm";
import { db, schema } from "../src/db";
import { signSessionToken } from "../src/lib/auth";

/**
 * Live Security, Auth, RBAC, Header & Tenant Isolation Verification Suite.
 * Runs against an isolated QA Next.js server (BASE_URL, default http://127.0.0.1:3099).
 * When running against single-process PGlite, pass QA_TOKENS_FILE generated before starting the server.
 */
const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:3099").replace(/\/$/, "");
const TOKENS_FILE = process.env.QA_TOKENS_FILE || "";

type PrecomputedTokens = {
  admin: string;
  staleAdmin: string;
  siswa: string;
  guru: string;
  orangtua: string;
  deactivated: string;
  unlinkedParent: string;
};

async function fetchRaw(path: string, init?: RequestInit) {
  return fetch(`${BASE_URL}${path}`, {
    redirect: "manual",
    ...init,
  });
}

async function makeCookieForUsername(username: string, overrideVersion?: number) {
  const [u] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.username, username))
    .limit(1);
  assert.ok(u, `User ${username} must exist in QA DB`);
  const token = await signSessionToken({
    sub: String(u.id),
    userId: u.id,
    role: u.role,
    schoolId: u.schoolId,
    name: u.name,
    username: u.username,
    tokenVersion: overrideVersion ?? u.tokenVersion,
  });
  return { user: u, cookie: `eduroom_session=${token}` };
}

async function run() {
  const precomputed: PrecomputedTokens | null = TOKENS_FILE
    ? (JSON.parse(fs.readFileSync(TOKENS_FILE, "utf8")) as PrecomputedTokens)
    : null;

  if (!precomputed) {
    const dbUrl = process.env.DATABASE_URL ?? "";
    if (!dbUrl || dbUrl.includes(".data/pglite")) {
      throw new Error(
        "Provide isolated QA DATABASE_URL or QA_TOKENS_FILE before running security suite.",
      );
    }
  }

  console.log(`Running Security & Tenant Verification against ${BASE_URL}...`);

  // 1. Public Landing Page PII Leak Check (DEF-001) + Security Headers (DEF-029)
  const homeRes = await fetchRaw("/");
  assert.equal(homeRes.status, 200, "Landing / must return 200");
  const homeHtml = await homeRes.text();
  const forbiddenPii = [
    "3000003001",
    "1000001001",
    "demo-sandbox-token",
    "admin@eduroomapp.com",
    "Super Administrator",
    "Hendra Wijaya",
    "08110000001",
    "08190000001",
  ];
  for (const needle of forbiddenPii) {
    assert.equal(
      homeHtml.includes(needle),
      false,
      `Landing / must NOT leak PII/operational token: ${needle}`,
    );
  }
  assert.equal(homeRes.headers.get("x-powered-by"), null, "X-Powered-By must be removed");
  assert.ok(homeRes.headers.get("content-security-policy"), "CSP header required");
  assert.equal(homeRes.headers.get("x-frame-options"), "DENY");
  assert.equal(homeRes.headers.get("x-content-type-options"), "nosniff");
  assert.equal(
    homeRes.headers.get("referrer-policy"),
    "strict-origin-when-cross-origin",
  );
  assert.ok(homeRes.headers.get("permissions-policy"), "Permissions-Policy required");
  assert.ok(
    homeRes.headers.get("strict-transport-security"),
    "HSTS header required in production build",
  );
  console.log("  [PASS] Landing / has zero PII leaks & all 6 security headers present");

  // 2. Login page has zero hardcoded demo passwords (DEF-018)
  const loginRes = await fetchRaw("/login");
  assert.equal(loginRes.status, 200);
  const loginHtml = await loginRes.text();
  assert.equal(
    loginHtml.includes("password123"),
    false,
    "/login must NOT expose hardcoded password123 in production",
  );
  console.log("  [PASS] /login does not expose demo password123");

  // 3. Health & Liveness probes (DEF-029)
  const healthRes = await fetchRaw("/api/health");
  assert.equal(healthRes.status, 200);
  const healthJson = (await healthRes.json()) as Record<string, unknown>;
  assert.equal(healthJson.ok, true);
  assert.equal("schools" in healthJson, false, "/api/health must not expose schools count");

  const liveRes = await fetchRaw("/api/health/live");
  assert.equal(liveRes.status, 200);
  const liveJson = (await liveRes.json()) as Record<string, unknown>;
  assert.equal(liveJson.ok, true);
  console.log("  [PASS] /api/health & /api/health/live pass without info leaks");

  // 4. Middleware X-Forwarded-Host injection & static bypass hardening (DEF-017)
  const fwdRes = await fetchRaw("/dashboard", {
    headers: { "X-Forwarded-Host": "evil.example.com" },
  });
  assert.ok(fwdRes.status >= 300 && fwdRes.status < 400);
  const fwdLoc = fwdRes.headers.get("location") ?? "";
  assert.equal(
    fwdLoc.includes("evil.example.com"),
    false,
    `Redirect must ignore X-Forwarded-Host, got: ${fwdLoc}`,
  );
  assert.ok(fwdLoc.includes("/login"), `Expected /login redirect, got: ${fwdLoc}`);

  const dotRes = await fetchRaw("/dashboard.png");
  assert.ok(
    dotRes.status >= 300 && dotRes.status < 400,
    "Unauthenticated /dashboard.png must NOT bypass auth middleware",
  );
  console.log("  [PASS] X-Forwarded-Host ignored & dotted route bypass blocked");

  // 5. Stale tokenVersion JWT rejected & routed to clear-session without redirect loop (DEF-015, DEF-016)
  const staleAdminCookie = precomputed
    ? `eduroom_session=${precomputed.staleAdmin}`
    : (await makeCookieForUsername("admin", 9999)).cookie;
  const staleRes = await fetchRaw("/dashboard", {
    headers: { Cookie: staleAdminCookie },
  });
  assert.ok(staleRes.status >= 300 && staleRes.status < 400);
  const staleLoc = staleRes.headers.get("location") ?? "";
  assert.ok(
    staleLoc.includes("/api/auth/clear-session"),
    `Stale JWT must clear session cleanly, got: ${staleLoc}`,
  );

  const clearRes = await fetchRaw("/api/auth/clear-session");
  assert.ok(clearRes.status >= 300 && clearRes.status < 400);
  const clearLoc = clearRes.headers.get("location") ?? "";
  assert.ok(
    clearLoc === "/login" || clearLoc.endsWith("/login"),
    `clear-session must redirect to /login, got: ${clearLoc}`,
  );
  if (!BASE_URL.includes("localhost")) {
    assert.equal(
      clearLoc.includes("localhost"),
      false,
      `clear-session redirect must not force localhost when accessed via ${BASE_URL}, got: ${clearLoc}`,
    );
  }
  const setCookieHeader = clearRes.headers.get("set-cookie") ?? "";
  assert.ok(
    setCookieHeader.includes("eduroom_session=") &&
      (setCookieHeader.includes("Max-Age=0") || setCookieHeader.includes("1970")),
    `clear-session must expire eduroom_session cookie, got: ${setCookieHeader}`,
  );
  console.log("  [PASS] Stale JWT revocation & /api/auth/clear-session loop prevention");

  // 6. Server-side Page RBAC across protected pages (DEF-016)
  const siswaCookie = precomputed
    ? `eduroom_session=${precomputed.siswa}`
    : (await makeCookieForUsername("siswa")).cookie;
  const guruCookie = precomputed
    ? `eduroom_session=${precomputed.guru}`
    : (await makeCookieForUsername("guru")).cookie;
  const parentCookie = precomputed
    ? `eduroom_session=${precomputed.orangtua}`
    : (await makeCookieForUsername("orangtua")).cookie;
  const protectedRoutes = [
    "/dashboard",
    "/master/sekolah",
    "/keuangan/pembayaran",
    "/users",
    "/wa-gateway",
    "/admin/maintenance/backup",
  ];
  for (const [label, cookie] of [
    ["SISWA", siswaCookie],
    ["GURU", guruCookie],
    ["ORANG_TUA", parentCookie],
  ] as const) {
    for (const route of protectedRoutes) {
      const res = await fetchRaw(route, { headers: { Cookie: cookie } });
      assert.ok(
        res.status >= 300 && res.status < 400,
        `Role ${label} must be redirected from ${route}, got HTTP ${res.status}`,
      );
      const loc = res.headers.get("location") ?? "";
      assert.ok(
        loc.includes("denied=1"),
        `Role ${label} on ${route} must redirect with denied=1, got ${loc}`,
      );
    }
  }
  console.log("  [PASS] Page-level RBAC enforced for SISWA, GURU & ORANG_TUA");

  // 7. Deactivated User Redirect Loop Test (DEF-015)
  if (precomputed) {
    const r1 = await fetchRaw("/area-siswa/belajar", {
      headers: { Cookie: `eduroom_session=${precomputed.deactivated}` },
    });
    assert.ok(r1.status >= 300 && r1.status < 400);
    const l1 = r1.headers.get("location") ?? "";
    assert.ok(
      l1.includes("/api/auth/clear-session"),
      `Deactivated user must route to clear-session (no loop), got ${l1}`,
    );
  } else {
    const siswaAuth = await makeCookieForUsername("siswa");
    const [tempUser] = await db
      .insert(schema.users)
      .values({
        name: "Deactivated Tester",
        username: `deact_${Date.now()}`,
        email: `deact_${Date.now()}@example.com`,
        passwordHash: siswaAuth.user.passwordHash,
        role: "SISWA",
        schoolId: siswaAuth.user.schoolId,
        isActive: false,
        tokenVersion: 1,
      })
      .returning();
    try {
      const deactCookie = `eduroom_session=${await signSessionToken({
        sub: String(tempUser.id),
        userId: tempUser.id,
        role: tempUser.role,
        schoolId: tempUser.schoolId,
        name: tempUser.name,
        username: tempUser.username,
        tokenVersion: 1,
      })}`;
      const r1 = await fetchRaw("/area-siswa/belajar", {
        headers: { Cookie: deactCookie },
      });
      assert.ok(r1.status >= 300 && r1.status < 400);
      const l1 = r1.headers.get("location") ?? "";
      assert.ok(
        l1.includes("/api/auth/clear-session"),
        `Deactivated user must route to clear-session (no loop), got ${l1}`,
      );
    } finally {
      await db.delete(schema.users).where(eq(schema.users.id, tempUser.id));
    }
  }
  console.log("  [PASS] Deactivated user session clears cleanly with zero redirect loop");

  // 8. Unlinked ORANG_TUA Isolation Check (DEF-007)
  if (precomputed) {
    const pRes = await fetchRaw("/orangtua/dashboard", {
      headers: { Cookie: `eduroom_session=${precomputed.unlinkedParent}` },
    });
    assert.equal(pRes.status, 200);
    const pHtml = await pRes.text();
    assert.equal(
      pHtml.includes("Ali Akbar"),
      false,
      "Unlinked ORANG_TUA must NOT see other students (Ali Akbar) in the same school",
    );
    assert.equal(
      pHtml.includes("Siti Rahma"),
      false,
      "Unlinked ORANG_TUA must NOT see Siti Rahma in the same school",
    );
  } else {
    const parentAuth = await makeCookieForUsername("orangtua");
    const siswaAuth = await makeCookieForUsername("siswa");
    const [unlinkedParent] = await db
      .insert(schema.users)
      .values({
        name: "Unlinked Parent Tester",
        username: `unlinked_parent_${Date.now()}`,
        email: `unlinked_parent_${Date.now()}@example.com`,
        passwordHash: parentAuth.user.passwordHash,
        role: "ORANG_TUA",
        schoolId: siswaAuth.user.schoolId,
        isActive: true,
        tokenVersion: 1,
      })
      .returning();
    try {
      const unlinkedCookie = `eduroom_session=${await signSessionToken({
        sub: String(unlinkedParent.id),
        userId: unlinkedParent.id,
        role: "ORANG_TUA",
        schoolId: unlinkedParent.schoolId,
        name: unlinkedParent.name,
        username: unlinkedParent.username,
        tokenVersion: 1,
      })}`;
      const pRes = await fetchRaw("/orangtua/dashboard", {
        headers: { Cookie: unlinkedCookie },
      });
      assert.equal(pRes.status, 200);
      const pHtml = await pRes.text();
      assert.equal(
        pHtml.includes("Ali Akbar"),
        false,
        "Unlinked ORANG_TUA must NOT see other students (Ali Akbar) in the same school",
      );
      assert.equal(
        pHtml.includes("Siti Rahma"),
        false,
        "Unlinked ORANG_TUA must NOT see Siti Rahma in the same school",
      );
    } finally {
      await db.delete(schema.users).where(eq(schema.users.id, unlinkedParent.id));
    }
  }
  console.log("  [PASS] Unlinked ORANG_TUA sees 0 students (DEF-007 verified)");

  // 9. Public CMS Parity (DEF-031) & Clean 404 Catch-All (DEF-035)
  const lembagaRes = await fetchRaw("/lembaga");
  assert.equal(lembagaRes.status, 200);
  const lembagaHtml = await lembagaRes.text();
  assert.ok(
    lembagaHtml.includes("PROGRAM UNGGULAN") && lembagaHtml.includes("STRUKTUR ORGANISASI"),
    "/lembaga must render cms_programs & cms_teams",
  );

  const infoRes = await fetchRaw("/informasi");
  assert.equal(infoRes.status, 200);
  const infoHtml = await infoRes.text();
  assert.ok(
    infoHtml.includes("MADING KARYA SISWA"),
    "/informasi must render approved mading submissions",
  );

  const adminCookie = precomputed
    ? `eduroom_session=${precomputed.admin}`
    : (await makeCookieForUsername("admin")).cookie;
  const notFoundRes = await fetchRaw("/rute-tidak-terdaftar-qc-xyz", {
    headers: { Cookie: adminCookie },
  });
  assert.equal(notFoundRes.status, 404, "Unregistered app route must return 404");
  const notFoundHtml = await notFoundRes.text();
  assert.equal(
    notFoundHtml.includes("struktur modul pada"),
    false,
    "404 page must not render legacy roadmap placeholder",
  );
  assert.equal(
    notFoundHtml.includes("Fase 0, 1"),
    false,
    "404 page must not leak stale Phase 0, 1 & 2 text",
  );
  console.log("  [PASS] Public CMS parity & clean 404 catch-all verified");

  // 10. Portal Siswa Index Redirect, Token Redaction & Unavailable Exam Guard (SP-004, SP-016)
  const ujianUnauth = await fetchRaw("/area-siswa/ujian");
  assert.ok(
    ujianUnauth.status >= 300 && ujianUnauth.status < 400,
    `Unauthenticated /area-siswa/ujian must redirect, got ${ujianUnauth.status}`,
  );
  assert.ok(
    (ujianUnauth.headers.get("location") ?? "").includes("/login"),
    `Unauthenticated /area-siswa/ujian must redirect to /login, got ${ujianUnauth.headers.get("location")}`,
  );

  const ujianIdx = await fetchRaw("/area-siswa/ujian", {
    headers: { Cookie: siswaCookie },
  });
  assert.ok(
    ujianIdx.status >= 300 && ujianIdx.status < 400,
    `Authenticated /area-siswa/ujian must redirect cleanly, got ${ujianIdx.status}`,
  );
  assert.ok(
    (ujianIdx.headers.get("location") ?? "").includes("/area-siswa/belajar"),
    `/area-siswa/ujian must redirect to /area-siswa/belajar, got ${ujianIdx.headers.get("location")}`,
  );

  const portalRes = await fetchRaw("/area-siswa/belajar", {
    headers: { Cookie: siswaCookie },
  });
  assert.equal(portalRes.status, 200);
  const portalHtml = await portalRes.text();
  assert.equal(
    portalHtml.includes('"token":"'),
    false,
    "Student portal payload must not leak raw CBT tokens",
  );

  const missingExamRes = await fetchRaw("/area-siswa/ujian/999999", {
    headers: { Cookie: siswaCookie },
  });
  assert.equal(missingExamRes.status, 200);
  const missingExamHtml = await missingExamRes.text();
  assert.ok(
    missingExamHtml.includes("Ujian Tidak Tersedia"),
    "Non-existent exam must render clean UnavailableCard without 500 error",
  );
  console.log("  [PASS] Portal Siswa routing, token redaction & exam guard verified");

  console.log("ALL SECURITY & TENANT VERIFICATION TESTS PASSED.");
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("SECURITY TEST FAILED:", err);
    process.exit(1);
  });
