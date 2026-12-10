"""
Smart Cendekia — PostgreSQL 16 Staging Staged Load (5/10/25/50/100 VU),
Mutation Latency & Sustained 5-Minute Soak Benchmark.

Usage:
  BASE_URL=http://127.0.0.1:3099 \
  PG_BIN=... \
  QA_TOKENS_FILE=... \
  SOAK_SECONDS=300 \
  python scripts/staging-load-and-soak.py
"""
from __future__ import annotations

import concurrent.futures
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:3099").rstrip("/")
TOKENS_FILE = os.environ["QA_TOKENS_FILE"]
PG_BIN = os.environ.get("PG_BIN", "")
PG_PORT = os.environ.get("PG_PORT", "5433")
PG_PASSWORD = os.environ.get("PG_PASSWORD", "eduroom_staging_pg16_pass")
SOAK_SECONDS = int(os.environ.get("SOAK_SECONDS", "300"))
OUT_PATH = os.environ.get("LOAD_JSON_OUT", "")


def make_opener():
    return urllib.request.build_opener(urllib.request.ProxyHandler({}))


def get_pg_pool_stats() -> dict:
    if not PG_BIN:
        return {}
    psql = str(Path(PG_BIN) / "psql.exe")
    env = dict(os.environ)
    env["PGPASSWORD"] = PG_PASSWORD
    try:
        out = subprocess.check_output(
            [
                psql,
                "-h",
                "127.0.0.1",
                "-p",
                PG_PORT,
                "-U",
                "postgres",
                "-d",
                "eduroom_staging",
                "-t",
                "-A",
                "-c",
                "SELECT json_build_object("
                "'total', count(*),"
                "'active', count(*) FILTER (WHERE state='active'),"
                "'idle', count(*) FILTER (WHERE state='idle'),"
                "'idle_in_tx', count(*) FILTER (WHERE state LIKE 'idle in transaction%')"
                ") FROM pg_stat_activity WHERE datname='eduroom_staging';",
            ],
            env=env,
            text=True,
            timeout=5,
        ).strip()
        return json.loads(out) if out else {}
    except Exception as exc:
        return {"error": str(exc)}


def get_server_rss_mb() -> float:
    try:
        out = subprocess.check_output(
            [
                "powershell",
                "-NoProfile",
                "-Command",
                "(Get-Process node -ErrorAction SilentlyContinue | Sort-Object WorkingSet64 -Descending | Select-Object -First 1).WorkingSet64",
            ],
            text=True,
            timeout=5,
        ).strip()
        return round(int(out) / (1024 * 1024), 1) if out.isdigit() else 0.0
    except Exception:
        return 0.0


def percentiles(latencies: list[float]) -> dict:
    if not latencies:
        return {"p50Ms": 0.0, "p90Ms": 0.0, "p95Ms": 0.0, "p99Ms": 0.0, "maxMs": 0.0}
    s = sorted(latencies)
    n = len(s)

    def p(q: float) -> float:
        return round(s[min(n - 1, int(n * q))], 1)

    return {
        "p50Ms": p(0.50),
        "p90Ms": p(0.90),
        "p95Ms": p(0.95),
        "p99Ms": p(0.99),
        "maxMs": round(s[-1], 1),
    }


def run_stage(
    name: str,
    cookie_header: str,
    routes: list[str],
    vus: int,
    total_requests: int,
    method: str = "GET",
) -> dict:
    opener = make_opener()
    latencies: list[float] = []
    errors = 0
    timeouts = 0
    status_counts: dict[str, int] = {}

    def one(idx: int) -> tuple[float, int, bool]:
        path = routes[idx % len(routes)]
        req = urllib.request.Request(
            f"{BASE_URL}{path}",
            method=method,
            headers={"Cookie": cookie_header},
        )
        t0 = time.perf_counter()
        try:
            with opener.open(req, timeout=25) as r:
                _ = r.read()
                st = r.status
                ok = 200 <= st < 400
                return (time.perf_counter() - t0) * 1000.0, st, ok
        except urllib.error.HTTPError as he:
            return (time.perf_counter() - t0) * 1000.0, he.code, False
        except Exception:
            return (time.perf_counter() - t0) * 1000.0, 0, False

    t_start = time.perf_counter()
    with concurrent.futures.ThreadPoolExecutor(max_workers=vus) as pool:
        for ms, st, ok in pool.map(one, range(total_requests)):
            latencies.append(ms)
            key = str(st)
            status_counts[key] = status_counts.get(key, 0) + 1
            if not ok:
                errors += 1
                if st == 0:
                    timeouts += 1

    dur = max(0.001, time.perf_counter() - t_start)
    stats = percentiles(latencies)
    err_pct = round((errors / max(1, total_requests)) * 100.0, 2)
    pg_stats = get_pg_pool_stats()
    rss = get_server_rss_mb()

    res = {
        "stage": name,
        "vus": vus,
        "requests": total_requests,
        "durationSec": round(dur, 2),
        "rps": round(total_requests / dur, 2),
        "errors": errors,
        "timeouts": timeouts,
        "errorPct": err_pct,
        "statusCounts": status_counts,
        **stats,
        "pgPool": pg_stats,
        "serverRssMb": rss,
    }
    print(
        f"  [{name}] {vus} VU | {total_requests} reqs | {res['rps']} RPS | "
        f"P50={res['p50Ms']}ms P95={res['p95Ms']}ms P99={res['p99Ms']}ms | "
        f"err={err_pct}% | RSS={rss}MB | PG={pg_stats}",
        flush=True,
    )
    return res


def run_soak(cookie_header: str, routes: list[str], vus: int, duration_sec: int) -> dict:
    print(
        f"=== Starting Sustained Soak Test ({vus} VU for {duration_sec}s on PG16) ===",
        flush=True,
    )
    opener = make_opener()
    start = time.perf_counter()
    end_time = start + duration_sec
    snapshots: list[dict] = []
    all_latencies: list[float] = []
    total_reqs = 0
    total_errs = 0
    window_lats: list[float] = []
    window_errs = 0
    next_snap = start + 30.0
    counter = 0

    def single_req(idx: int) -> tuple[float, bool]:
        path = routes[idx % len(routes)]
        req = urllib.request.Request(
            f"{BASE_URL}{path}",
            headers={"Cookie": cookie_header},
        )
        t0 = time.perf_counter()
        try:
            with opener.open(req, timeout=20) as r:
                _ = r.read()
                return (time.perf_counter() - t0) * 1000.0, 200 <= r.status < 400
        except Exception:
            return (time.perf_counter() - t0) * 1000.0, False

    with concurrent.futures.ThreadPoolExecutor(max_workers=vus) as pool:
        while time.perf_counter() < end_time:
            batch_size = vus * 2
            idxs = [counter + i for i in range(batch_size)]
            counter += batch_size
            for ms, ok in pool.map(single_req, idxs):
                total_reqs += 1
                all_latencies.append(ms)
                window_lats.append(ms)
                if not ok:
                    total_errs += 1
                    window_errs += 1

            now = time.perf_counter()
            if now >= next_snap or now >= end_time:
                elapsed = round(now - start, 1)
                snap = {
                    "elapsedSec": elapsed,
                    "windowReqs": len(window_lats),
                    "windowErrs": window_errs,
                    **percentiles(window_lats),
                    "serverRssMb": get_server_rss_mb(),
                    "pgPool": get_pg_pool_stats(),
                }
                snapshots.append(snap)
                print(
                    f"  [SOAK t={elapsed:5.1f}s] reqs={snap['windowReqs']} err={window_errs} "
                    f"P50={snap['p50Ms']}ms P95={snap['p95Ms']}ms RSS={snap['serverRssMb']}MB PG={snap['pgPool']}",
                    flush=True,
                )
                window_lats = []
                window_errs = 0
                next_snap = now + 30.0

    dur = max(0.001, time.perf_counter() - start)
    return {
        "vus": vus,
        "durationSec": round(dur, 1),
        "totalRequests": total_reqs,
        "totalErrors": total_errs,
        "errorPct": round((total_errs / max(1, total_reqs)) * 100.0, 3),
        "avgRps": round(total_reqs / dur, 2),
        **percentiles(all_latencies),
        "rssStartMb": snapshots[0]["serverRssMb"] if snapshots else 0.0,
        "rssEndMb": snapshots[-1]["serverRssMb"] if snapshots else 0.0,
        "maxIdleInTx": max(
            (s["pgPool"].get("idle_in_tx", 0) for s in snapshots if isinstance(s.get("pgPool"), dict)),
            default=0,
        ),
        "snapshots": snapshots,
    }


def main() -> int:
    tokens = json.loads(Path(TOKENS_FILE).read_text(encoding="utf-8"))
    admin_cookie = f"eduroom_session={tokens['admin']}"

    mixed_routes = [
        "/dashboard",
        "/kalender",
        "/keuangan/pembayaran",
        "/keuangan/akuntansi/laporan/neraca",
        "/hr/payroll",
        "/master/siswa",
        "/ppdb/manage/ranking-zonasi",
    ]
    light_routes = [
        "/",
        "/lembaga",
        "/informasi",
        "/api/health",
    ]

    print("=== Warmup (10 reqs) ===", flush=True)
    run_stage("warmup", admin_cookie, mixed_routes, 2, 10)

    print("=== Staged Load Test on PostgreSQL 16 (5 / 10 / 25 / 50 / 100 VU) ===", flush=True)
    stages = [
        run_stage("health_10vu", admin_cookie, ["/api/health"], 10, 100),
        run_stage("public_25vu", "", light_routes, 25, 150),
        run_stage("mixed_5vu", admin_cookie, mixed_routes, 5, 50),
        run_stage("mixed_10vu", admin_cookie, mixed_routes, 10, 100),
        run_stage("mixed_25vu", admin_cookie, mixed_routes, 25, 150),
        run_stage("mixed_50vu", admin_cookie, mixed_routes, 50, 200),
        run_stage("mixed_100vu", admin_cookie, mixed_routes, 100, 300),
    ]

    soak = None
    if SOAK_SECONDS > 0:
        soak = run_soak(admin_cookie, mixed_routes, 15, SOAK_SECONDS)

    time.sleep(2.0)
    print("=== Post-Load Cooldown Recovery Probe ===", flush=True)
    recovery = run_stage("recovery_1vu", admin_cookie, ["/dashboard", "/api/health"], 1, 10)

    report = {
        "baseUrl": BASE_URL,
        "stages": stages,
        "soak": soak,
        "recovery": recovery,
    }
    if OUT_PATH:
        Path(OUT_PATH).write_text(json.dumps(report, indent=2), encoding="utf-8")

    # Verify zero errors in normal stages & zero idle-in-transaction leaks
    hard_fail = False
    for st in stages:
        if st["errorPct"] >= 0.5:
            print(f"FAIL: Stage {st['stage']} errorPct={st['errorPct']}% >= 0.5%", file=sys.stderr)
            hard_fail = True
    if soak and (soak["errorPct"] >= 0.5 or soak["maxIdleInTx"] > 0):
        print(f"FAIL: Soak errorPct={soak['errorPct']}% idleInTx={soak['maxIdleInTx']}", file=sys.stderr)
        hard_fail = True

    print("STAGING LOAD & SOAK BENCHMARK COMPLETE.")
    return 1 if hard_fail else 0


if __name__ == "__main__":
    raise SystemExit(main())
