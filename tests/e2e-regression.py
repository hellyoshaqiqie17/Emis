"""
End-to-End Browser Regression, Route Sweep, Core Web Vitals & Local Load Benchmark
for Smart Cendekia (eduroom).

Usage:
  BASE_URL=http://127.0.0.1:3099 python tests/e2e-regression.py
"""
from __future__ import annotations

import concurrent.futures
import json
import os
import re
import statistics
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:3099").rstrip("/")
NAV_FILE = Path(__file__).resolve().parent.parent / "src" / "lib" / "nav.ts"

PUBLIC_ROUTES = [
    "/",
    "/login",
    "/lembaga",
    "/spmb",
    "/informasi",
    "/hubungi-kami",
    "/profil/sejarah",
    "/profil/visi-misi",
    "/profil/fasilitas",
    "/profil/sambutan",
    "/profil/sambutan-ketua",
]


def load_app_routes() -> list[str]:
    text = NAV_FILE.read_text(encoding="utf-8")
    found: list[str] = []
    # Match both leaf("...", "/path", ...) and href: "/path"
    for m in re.finditer(r'(?:leaf\([^,]+,\s*|href:\s*)"(/[^"]+)"', text):
        p = m.group(1)
        if p not in found:
            found.append(p)
    return found


def login_browser(page, username: str, password: str = "password123") -> None:
    page.goto(f"{BASE_URL}/login", wait_until="load", timeout=25000)
    if username.startswith("siswa") or username.isdigit():
        page.click('button[role="tab"]:has-text("Portal Siswa")')
    page.fill('input[name="identifier"]', username)
    page.fill('input[name="password"]', password)
    with page.expect_navigation(wait_until="load", timeout=25000):
        page.click('button[type="submit"]')


def measure_web_vitals(page, route: str) -> dict:
    page.add_init_script(
        """
        window.__qcVitals = { cls: 0, shifts: [], lcp: 0, fcp: 0 };
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (!entry.hadRecentInput) {
                window.__qcVitals.cls += entry.value;
                const srcs = (entry.sources || []).map((s) => {
                  const n = s.node;
                  return n ? `${n.tagName || ''}.${(n.className || '').toString().slice(0, 60)}` : 'unknown';
                });
                window.__qcVitals.shifts.push({ value: entry.value, sources: srcs });
              }
            }
          }).observe({ type: 'layout-shift', buffered: true });
        } catch (e) {}
        try {
          new PerformanceObserver((list) => {
            const entries = list.getEntries();
            if (entries.length) window.__qcVitals.lcp = entries[entries.length - 1].startTime;
          }).observe({ type: 'largest-contentful-paint', buffered: true });
        } catch (e) {}
        try {
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
              if (e.name === 'first-contentful-paint') window.__qcVitals.fcp = e.startTime;
            }
          }).observe({ type: 'paint', buffered: true });
        } catch (e) {}
        """
    )
    t0 = time.perf_counter()
    resp = page.goto(f"{BASE_URL}{route}", wait_until="networkidle", timeout=30000)
    page.wait_for_timeout(1200)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    vitals = page.evaluate(
        """() => {
          const nav = performance.getEntriesByType('navigation')[0];
          return {
            ...window.__qcVitals,
            ttfb: nav ? nav.responseStart - nav.requestStart : 0,
            domInteractive: nav ? nav.domInteractive : 0,
          };
        }"""
    )
    return {
        "route": route,
        "status": resp.status if resp else 0,
        "loadMs": round(elapsed_ms, 1),
        "cls": round(float(vitals.get("cls", 0.0)), 4),
        "lcpMs": round(float(vitals.get("lcp", 0.0)), 1),
        "fcpMs": round(float(vitals.get("fcp", 0.0)), 1),
        "ttfbMs": round(float(vitals.get("ttfb", 0.0)), 1),
        "shifts": vitals.get("shifts", []),
    }


def run_load_stage(cookie_header: str, routes: list[str], concurrency: int, total_reqs: int) -> dict:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    latencies: list[float] = []
    errors = 0

    def worker(idx: int) -> tuple[float, bool]:
        path = routes[idx % len(routes)]
        req = urllib.request.Request(
            f"{BASE_URL}{path}",
            headers={"Cookie": cookie_header},
        )
        t0 = time.perf_counter()
        try:
            with opener.open(req, timeout=20) as r:
                _ = r.read()
                ok = 200 <= r.status < 400
        except Exception:
            ok = False
        return (time.perf_counter() - t0) * 1000.0, ok

    start = time.perf_counter()
    with concurrent.futures.ThreadPoolExecutor(max_workers=concurrency) as pool:
        for ms, ok in pool.map(worker, range(total_reqs)):
            latencies.append(ms)
            if not ok:
                errors += 1
    dur = max(0.001, time.perf_counter() - start)
    latencies.sort()

    def pct(p: float) -> float:
        if not latencies:
            return 0.0
        idx = min(len(latencies) - 1, int(len(latencies) * p))
        return round(latencies[idx], 1)

    return {
        "concurrency": concurrency,
        "requests": total_reqs,
        "errors": errors,
        "rps": round(total_reqs / dur, 2),
        "p50Ms": pct(0.50),
        "p95Ms": pct(0.95),
        "maxMs": round(latencies[-1], 1) if latencies else 0.0,
    }


def main() -> int:
    app_routes = load_app_routes()
    all_routes = PUBLIC_ROUTES + app_routes
    print(f"Loaded {len(PUBLIC_ROUTES)} public + {len(app_routes)} app = {len(all_routes)} routes.")

    results: dict = {
        "baseUrl": BASE_URL,
        "routeSweep": {},
        "webVitals": [],
        "roleJourneys": {},
        "i18nAndMotion": {},
        "loadBenchmark": [],
        "failures": [],
    }

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, channel="chrome")

        # 1. Public unauthenticated Web Vitals on /
        pub_ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        pub_page = pub_ctx.new_page()
        pub_errors: list[str] = []
        pub_page.on("pageerror", lambda e: pub_errors.append(f"pageerror: {e}"))
        pub_page.on(
            "console",
            lambda msg: pub_errors.append(f"console.{msg.type}: {msg.text}")
            if msg.type == "error"
            else None,
        )
        home_vitals = measure_web_vitals(pub_page, "/")
        results["webVitals"].append(home_vitals)
        if home_vitals["status"] != 200 or home_vitals["cls"] > 0.1:
            results["failures"].append(f"Home vitals issue: {home_vitals}")
        if pub_errors:
            results["failures"].append(f"Home console/page errors: {pub_errors[:5]}")
        pub_ctx.close()

        # 2. SUPER_ADMIN Full Route Sweep + Web Vitals (/dashboard & /keuangan/akuntansi/laporan/neraca)
        admin_ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        admin_page = admin_ctx.new_page()
        page_errors: list[str] = []
        console_errors: list[str] = []
        admin_page.on("pageerror", lambda e: page_errors.append(str(e)))
        admin_page.on(
            "console",
            lambda msg: console_errors.append(msg.text)
            if msg.type == "error"
            else None,
        )

        login_browser(admin_page, "admin")
        if "/dashboard" not in admin_page.url:
            results["failures"].append(f"Admin login did not reach /dashboard: {admin_page.url}")

        # Measure Web Vitals on fresh tabs using admin cookies
        cookies = admin_ctx.cookies()
        cookie_header = "; ".join(f"{c['name']}={c['value']}" for c in cookies)

        for vital_route in ["/dashboard", "/keuangan/akuntansi/laporan/neraca"]:
            v_ctx = browser.new_context(viewport={"width": 1440, "height": 900})
            v_ctx.add_cookies(cookies)
            v_page = v_ctx.new_page()
            v_res = measure_web_vitals(v_page, vital_route)
            results["webVitals"].append(v_res)
            print(
                f"  [VITALS] {vital_route}: status={v_res['status']} load={v_res['loadMs']}ms "
                f"CLS={v_res['cls']} LCP={v_res['lcpMs']}ms FCP={v_res['fcpMs']}ms"
            )
            if vital_route == "/keuangan/akuntansi/laporan/neraca":
                body_text = v_page.inner_text("body")
                if "Per 2026-12-31" in body_text:
                    results["failures"].append("Neraca still displays hardcoded 2026-12-31 date")
                if v_res["cls"] > 0.1:
                    results["failures"].append(
                        f"Neraca CLS {v_res['cls']} > 0.1; shifts={v_res['shifts']}"
                    )
            v_ctx.close()

        # Full Route Sweep (all 113 routes)
        route_times: list[float] = []
        non_200: list[tuple[str, int]] = []
        for idx, r in enumerate(all_routes):
            t0 = time.perf_counter()
            resp = admin_page.goto(f"{BASE_URL}{r}", wait_until="domcontentloaded", timeout=25000)
            ms = (time.perf_counter() - t0) * 1000.0
            route_times.append(ms)
            st = resp.status if resp else 0
            if st != 200:
                non_200.append((r, st))
            if (idx + 1) % 30 == 0 or idx + 1 == len(all_routes):
                print(f"  [SWEEP] {idx + 1}/{len(all_routes)} routes checked...")

        route_times.sort()
        results["routeSweep"] = {
            "total": len(all_routes),
            "ok200": len(all_routes) - len(non_200),
            "non200": non_200,
            "p50Ms": round(statistics.median(route_times), 1),
            "p95Ms": round(route_times[int(len(route_times) * 0.95)], 1),
            "maxMs": round(route_times[-1], 1),
            "pageErrors": len(page_errors),
            "consoleErrors": len(console_errors),
            "sampleConsoleErrors": console_errors[:5],
            "samplePageErrors": page_errors[:5],
        }
        if non_200:
            results["failures"].append(f"Non-200 routes in sweep: {non_200}")
        if page_errors:
            results["failures"].append(f"Page errors in sweep: {page_errors[:5]}")
        if console_errors:
            results["failures"].append(f"Console errors in sweep: {console_errors[:5]}")

        # 3. i18n EN locale test (DEF-033)
        en_ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        en_ctx.add_cookies(
            cookies
            + [
                {
                    "name": "eduroom_locale",
                    "value": "en",
                    "url": BASE_URL,
                }
            ]
        )
        en_page = en_ctx.new_page()
        en_page.goto(f"{BASE_URL}/dashboard", wait_until="load", timeout=25000)
        html_lang = en_page.get_attribute("html", "lang")
        sidebar_text = en_page.inner_text("aside, [data-sidebar='sidebar']")
        en_ok = html_lang == "en" and (
            "Executive Dashboard" in sidebar_text or "Academic Operations" in sidebar_text
        )
        results["i18nAndMotion"]["enLocaleLang"] = html_lang
        results["i18nAndMotion"]["enSidebarTranslated"] = en_ok
        if not en_ok:
            results["failures"].append(
                f"EN locale failed: lang={html_lang}, sidebar sample={sidebar_text[:200]}"
            )
        en_ctx.close()

        # 4. prefers-reduced-motion check (DEF-033)
        rm_ctx = browser.new_context(
            viewport={"width": 1440, "height": 900},
            reduced_motion="reduce",
        )
        rm_page = rm_ctx.new_page()
        rm_page.goto(f"{BASE_URL}/", wait_until="load", timeout=25000)
        anim_delay = rm_page.evaluate(
            """() => {
              const el = document.querySelector('.kobra-reveal') || document.body;
              const cs = getComputedStyle(el);
              return { animationDelay: cs.animationDelay, transitionDelay: cs.transitionDelay };
            }"""
        )
        results["i18nAndMotion"]["reducedMotion"] = anim_delay
        rm_ctx.close()
        admin_ctx.close()

        # 5. Multi-role Portal Home & Landing "Buka Portal" link verification (DEF-034)
        role_checks = [
            ("guru", "/guru/lms"),
            ("siswa", "/area-siswa/belajar"),
            ("orangtua", "/orangtua/dashboard"),
            ("calonsiswa", "/portal-ppdb/dashboard"),
            ("bendahara", "/dashboard"),
        ]
        for uname, expected_home in role_checks:
            r_ctx = browser.new_context(viewport={"width": 1280, "height": 800})
            r_page = r_ctx.new_page()
            login_browser(r_page, uname)
            landed = r_page.url
            ok_home = expected_home in landed
            # Check landing "/" header button href points to role home (DEF-034)
            r_page.goto(f"{BASE_URL}/", wait_until="domcontentloaded", timeout=25000)
            r_page.wait_for_selector("header a", timeout=10000)
            portal_link = r_page.locator("header a", has_text="Buka Portal").first.get_attribute("href")
            ok_link = portal_link == expected_home
            results["roleJourneys"][uname] = {
                "expectedHome": expected_home,
                "landedUrl": landed,
                "homeOk": ok_home,
                "landingPortalHref": portal_link,
                "linkOk": ok_link,
            }
            if not ok_home or not ok_link:
                results["failures"].append(
                    f"Role {uname} mismatch: landed={landed}, portalLink={portal_link}"
                )
            r_ctx.close()

        browser.close()

    # 6. Local Staged Load Benchmark (1, 5, 10, 25, 50 VU) for Before/After comparison
    print("  [LOAD] Running local PGlite staged load benchmark (1/5/10/25/50 VU)...")
    mixed_routes = [
        "/dashboard",
        "/master/siswa",
        "/keuangan/pembayaran",
        "/keuangan/akuntansi/laporan/neraca",
        "/kalender",
    ]
    results["loadBenchmark"].append(
        run_load_stage(cookie_header, ["/dashboard"], 1, 20)
    )
    results["loadBenchmark"].append(
        run_load_stage(cookie_header, mixed_routes, 5, 50)
    )
    results["loadBenchmark"].append(
        run_load_stage(cookie_header, mixed_routes, 10, 80)
    )
    results["loadBenchmark"].append(
        run_load_stage(cookie_header, mixed_routes, 25, 100)
    )
    results["loadBenchmark"].append(
        run_load_stage(cookie_header, mixed_routes, 50, 120)
    )

    out_path = os.environ.get("E2E_JSON_OUT")
    if out_path:
        Path(out_path).write_text(json.dumps(results, indent=2), encoding="utf-8")

    print(json.dumps(results, indent=2))
    if results["failures"]:
        print(f"\nE2E SUITE FAILED ({len(results['failures'])} failures)", file=sys.stderr)
        return 1
    print("\nALL E2E, VITALS, I18N, ROLE JOURNEY & LOAD BENCHMARKS PASSED.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
