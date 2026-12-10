import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

// DATABASE_URL=postgres://...  -> real PostgreSQL (production, docker-compose)
// unset / pglite://<dir>       -> embedded PGlite (same Postgres dialect, no server needed)
// PGlite allows one process per data dir: stop `npm run dev` before db:push / db:seed.
const url = process.env.DATABASE_URL || "pglite://./.data/pglite";

type DB = NodePgDatabase<typeof schema>;

function create(): DB {
  if (url.startsWith("postgres")) {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { Pool } = require("pg");
    const { drizzle } = require("drizzle-orm/node-postgres");
    const poolMax = Math.max(5, Number(process.env.PG_POOL_MAX ?? 30) || 30);
    const connectTimeout = Math.max(
      3000,
      Number(process.env.PG_POOL_CONNECT_TIMEOUT_MS ?? 15000) || 15000,
    );
    return drizzle(
      new Pool({
        connectionString: url,
        max: poolMax,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: connectTimeout,
      }),
      { schema },
    );
  }
  const { mkdirSync } = require("node:fs");
  const { PGlite } = require("@electric-sql/pglite");
  const { drizzle } = require("drizzle-orm/pglite");
  /* eslint-enable @typescript-eslint/no-require-imports */
  const dataDir = url.replace("pglite://", "");
  mkdirSync(dataDir, { recursive: true });
  return drizzle(new PGlite(dataDir), { schema });
}

const g = globalThis as unknown as { __db?: DB };

function getDb(): DB {
  if (!g.__db) {
    g.__db = create();
  }
  return g.__db;
}

// Lazy proxy so importing `@/db` during `next build` page collection does not open PGlite.
export const db: DB = new Proxy({} as DB, {
  get(_target, prop, receiver) {
    const target = getDb();
    const value = Reflect.get(target, prop, receiver);
    return typeof value === "function" ? value.bind(target) : value;
  },
});

export { schema };
