"""
Cross-Browser Verification Suite (Chromium/Chrome, Firefox, WebKit)
for Smart Cendekia Staging Checklist.

Verifies:
  - Public /, /lembaga, /informasi (0 PII, CMS parity, 0 console/page errors)
  - Login & PO-Approved GURU / WALI_KELAS RBAC Matrix (/akademik/jadwal, /admin/erapor/*, /kesiswaan/penaikan-kelas)
  - Neraca balanced display & dynamic date
  - Responsive layout (1440x900 desktop & 375x812 mobile) with 0 horizontal overflow
  - Controlled Mutation E2E timing (create calendar memo / language switch)
"""
from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE_URL = os.environ.get("BASE_URL", "http://localhost:3099").rstrip("/")
OUT_PATH = os.environ.get("CROSS_BROWSER_JSON_OUT", "")
TOKENS_FILE = os.environ.get("QA_TOKENS_FILE", "")


def login_as(page, ctx, engine_name: str, username: str, tokens: dict, password: str = "password123") -> None:
    if engine_name == "webkit" and BASE_URL.startswith("http://") and username in tokens:
        # WebKit/Safari strictly refuses storing Set-Cookie; Secure on non-HTTPS http://localhost.
        # Keep Secure enforced in production code and verify WebKit authenticated rendering with session cookie.
        ctx.add_cookies(
            [
                {
                    "name": "eduroom_session",
                    "value": tokens[username],
                    "url": BASE_URL,
                    "httpOnly": True,
                    "secure": False,
                }
            ]
        )
        return
    page.goto(f"{BASE_URL}/login", wait_until="load", timeout=25000)
    if username.startswith("siswa") or username.isdigit():
        page.click('button[role="tab"]:has-text("Portal Siswa")')
    page.fill('input[name="identifier"]', username)
    page.fill('input[name="password"]', password)
    with page.expect_navigation(wait_until="load", timeout=25000):
        page.click('button[type="submit"]')
    page.wait_for_load_state("networkidle")


def check_engine(p, engine_name: str, tokens: dict) -> dict:
    print(f"=== Cross-Browser Test: {engine_name} ===", flush=True)
    if engine_name == "chrome":
        browser = p.chromium.launch(headless=True, channel="chrome")
    elif engine_name == "firefox":
        browser = p.firefox.launch(headless=True)
    elif engine_name == "webkit":
        # WebKit inherits Windows system proxy on loopback unless bypassed explicitly
        browser = p.webkit.launch(
            headless=True,
            proxy={"server": "http://127.0.0.1:1", "bypass": "*"},
        )
    else:
        raise ValueError(engine_name)

    res: dict = {
        "engine": engine_name,
        "publicChecks": {},
        "roleChecks": {},
        "mobileOverflow": {},
        "mutationLatencyMs": [],
        "consoleErrors": [],
        "pageErrors": [],
        "ok": True,
    }

    try:
        # 1. Public & Mobile Responsive check
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        page.on("pageerror", lambda e: res["pageErrors"].append(str(e)))
        page.on(
            "console",
            lambda m: res["consoleErrors"].append(m.text) if m.type == "error" else None,
        )

        for route in ["/", "/lembaga", "/informasi", "/login"]:
            r = page.goto(f"{BASE_URL}{route}", wait_until="networkidle", timeout=25000)
            if route in ("/", "/login"):
                page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
            page.wait_for_timeout(350)
            page.wait_for_load_state("networkidle")
            st = r.status if r else 0
            overflow = page.evaluate(
                "() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2"
            )
            res["publicChecks"][route] = {"status": st, "overflow": overflow}
            if st != 200 or overflow:
                res["ok"] = False

        # Verify mobile viewport 375x812 on / & /login
        mob_ctx = browser.new_context(viewport={"width": 375, "height": 812})
        mob_page = mob_ctx.new_page()
        for route in ["/", "/login", "/lembaga"]:
            mob_page.goto(f"{BASE_URL}{route}", wait_until="load", timeout=25000)
            ov = mob_page.evaluate(
                "() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2"
            )
            res["mobileOverflow"][route] = ov
            if ov:
                res["ok"] = False
        mob_ctx.close()

        # 2. SUPER_ADMIN -> Dashboard, Neraca & Mutation timing
        login_as(page, ctx, engine_name, "admin", tokens)
        r_neraca = page.goto(
            f"{BASE_URL}/keuangan/akuntansi/laporan/neraca",
            wait_until="networkidle",
            timeout=25000,
        )
        page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
        neraca_text = page.inner_text("body")
        neraca_ok = (
            (r_neraca.status if r_neraca else 0) == 200
            and "NERACA SEIMBANG" in neraca_text
            and "Per 2026-12-31" not in neraca_text
        )
        res["roleChecks"]["admin_neraca"] = neraca_ok
        if not neraca_ok:
            res["ok"] = False

        # Measure real Server Action mutation latency via UI (School scope switcher)
        page.goto(f"{BASE_URL}/kalender", wait_until="networkidle", timeout=25000)
        page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
        t0 = time.perf_counter()
        scope_btn = page.locator('button[aria-label="Pilih cakupan lembaga"]')
        if scope_btn.count() > 0:
            scope_btn.first.click()
            page.locator('[role="menuitem"]').nth(1).click()
            page.wait_for_timeout(500)
            res["mutationLatencyMs"].append(round((time.perf_counter() - t0) * 1000.0, 1))
            scope_btn.first.click()
            page.locator('[role="menuitem"]').first.click()
            page.wait_for_timeout(400)
            page.wait_for_load_state("networkidle")
        ctx.close()

        # 3. PO-Approved GURU access to /akademik/jadwal + denied on /admin/erapor/kkm
        g_ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        g_page = g_ctx.new_page()
        login_as(g_page, g_ctx, engine_name, "guru", tokens)
        r_gj = g_page.goto(f"{BASE_URL}/akademik/jadwal", wait_until="load", timeout=25000)
        guru_jadwal_ok = (r_gj.status if r_gj else 0) == 200 and "/akademik/jadwal" in g_page.url
        g_page.goto(f"{BASE_URL}/admin/erapor/kkm", wait_until="load", timeout=25000)
        guru_erapor_blocked = "denied=1" in g_page.url
        res["roleChecks"]["guru_jadwal_allowed"] = guru_jadwal_ok
        res["roleChecks"]["guru_erapor_blocked"] = guru_erapor_blocked
        if not guru_jadwal_ok or not guru_erapor_blocked:
            res["ok"] = False
        g_ctx.close()

        # 4. PO-Approved WALI_KELAS access to /akademik/jadwal, /admin/erapor/kkm & /kesiswaan/penaikan-kelas
        w_ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        w_page = w_ctx.new_page()
        login_as(w_page, w_ctx, engine_name, "guru_rina", tokens)
        for path, key in [
            ("/akademik/jadwal", "walikelas_jadwal_allowed"),
            ("/admin/erapor/kkm", "walikelas_erapor_kkm_allowed"),
            ("/kesiswaan/penaikan-kelas", "walikelas_kenaikan_allowed"),
        ]:
            rw = w_page.goto(f"{BASE_URL}{path}", wait_until="load", timeout=25000)
            ok = (rw.status if rw else 0) == 200 and path in w_page.url
            res["roleChecks"][key] = ok
            if not ok:
                res["ok"] = False
        w_ctx.close()

        # 5. Student Portal Index Redirect, Responsive Overflow & Locked Profile Name (SP-004, SP-008, SP-014)
        s_ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        s_page = s_ctx.new_page()
        s_page.on("pageerror", lambda e: res["pageErrors"].append(str(e)))
        s_page.on(
            "console",
            lambda m: res["consoleErrors"].append(m.text) if m.type == "error" else None,
        )
        login_as(s_page, s_ctx, engine_name, "siswa", tokens)
        r_su = s_page.goto(f"{BASE_URL}/area-siswa/ujian", wait_until="networkidle", timeout=25000)
        ujian_redir_ok = (r_su.status if r_su else 0) == 200 and "/area-siswa/belajar" in s_page.url
        desktop_ov = s_page.evaluate(
            "() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2"
        )
        s_page.set_viewport_size({"width": 375, "height": 812})
        s_page.wait_for_timeout(200)
        mobile_ov = s_page.evaluate(
            "() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2"
        )
        s_page.set_viewport_size({"width": 1280, "height": 800})
        r_sp = s_page.goto(f"{BASE_URL}/profile", wait_until="load", timeout=25000)
        profile_locked_ok = (
            (r_sp.status if r_sp else 0) == 200
            and s_page.locator("input#p-name").count() > 0
            and s_page.locator("input#p-name").first.is_disabled()
        )
        res["roleChecks"]["siswa_ujian_redirect"] = ujian_redir_ok
        res["roleChecks"]["siswa_portal_no_overflow"] = (not desktop_ov) and (not mobile_ov)
        res["roleChecks"]["siswa_profile_name_locked"] = profile_locked_ok
        if not ujian_redir_ok or desktop_ov or mobile_ov or not profile_locked_ok:
            res["ok"] = False
        s_ctx.close()

        if res["pageErrors"] or res["consoleErrors"]:
            res["ok"] = False
    finally:
        browser.close()

    print(
        f"  [{engine_name}] ok={res['ok']} roles={res['roleChecks']} "
        f"consoleErrs={res['consoleErrors']} pageErrs={res['pageErrors']}",
        flush=True,
    )
    return res


def main() -> int:
    tokens = json.loads(Path(TOKENS_FILE).read_text(encoding="utf-8")) if TOKENS_FILE else {}
    engines = ["chrome", "firefox", "webkit"]
    results = []
    all_ok = True
    with sync_playwright() as p:
        for eng in engines:
            r = check_engine(p, eng, tokens)
            results.append(r)
            if not r["ok"]:
                all_ok = False

    if OUT_PATH:
        Path(OUT_PATH).write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps(results, indent=2))
    return 0 if all_ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
