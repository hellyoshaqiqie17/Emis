import "dotenv/config";
import { mkdirSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

const url = process.env.DATABASE_URL || "pglite://./.data/pglite";
if (!url.startsWith("postgres")) {
  mkdirSync(url.replace("pglite://", ""), { recursive: true });
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  ...(url.startsWith("postgres")
    ? { dbCredentials: { url } }
    : { driver: "pglite" as const, dbCredentials: { url: url.replace("pglite://", "") } }),
});
