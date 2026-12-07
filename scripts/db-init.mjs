import { readFile } from "node:fs/promises";
import path from "node:path";
import nextEnv from "@next/env";
import { passkey } from "@better-auth/passkey";
import { getMigrations } from "better-auth/db/migration";
import { Pool } from "pg";
import postgres from "postgres";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to run db:init.");
}

const schemaPath = path.join(process.cwd(), "db", "schema.sql");
const sql = postgres(databaseUrl, { prepare: false });

const pool = new Pool({ connectionString: databaseUrl, max: 1 });
try {
  const migration = await getMigrations({ database: pool, plugins: [passkey()] });
  await migration.runMigrations();
  const schemaSql = await readFile(schemaPath, "utf8");
  await sql.unsafe(schemaSql);
  console.log("Database schema applied.");
} finally {
  await Promise.all([sql.end(), pool.end()]);
}
