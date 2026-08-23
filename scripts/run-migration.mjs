#!/usr/bin/env node
/**
 * AROGYA — Exécute une migration SQL sur le VPS PostgreSQL via le module `pg`.
 *
 * Usage: node scripts/run-migration.mjs <fichier.sql>
 *
 * Requiert : POSTGRES_PASSWORD + POSTGRES_HOST en env (chargé via --env-file).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";

const sqlFile = process.argv[2];
if (!sqlFile) {
  console.error("Usage: node scripts/run-migration.mjs <fichier.sql>");
  process.exit(2);
}

const password = process.env.POSTGRES_PASSWORD;
const host = process.env.POSTGRES_HOST ?? "72.62.191.111";
if (!password) {
  console.error("POSTGRES_PASSWORD manquante. Charge .env.local ou exporte la var.");
  process.exit(2);
}

const sqlPath = resolve(process.cwd(), sqlFile);
const sql = readFileSync(sqlPath, "utf8");

const client = new pg.Client({
  host,
  port: 5432,
  user: "postgres",
  password,
  database: "postgres",
  ssl: false,
  statement_timeout: 60000,
});

console.error(`[migration] connexion à ${host}:5432 (postgres)…`);
try {
  await client.connect();
  console.error(`[migration] OK. Exécution de ${sqlFile} (${sql.length} octets)…`);
  await client.query(sql);
  console.error(`[migration] ✅ Succès.`);
} catch (err) {
  console.error(`[migration] ❌ ${err.message}`);
  if (err.position) console.error(`  position: ${err.position}`);
  if (err.where) console.error(`  where: ${err.where}`);
  if (err.detail) console.error(`  detail: ${err.detail}`);
  process.exit(1);
} finally {
  await client.end();
}
