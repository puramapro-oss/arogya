#!/usr/bin/env node
/**
 * Synchronise toutes les vars de .env.local vers Vercel (production + preview)
 * via l'API REST directement. Plus rapide que la CLI et trim les whitespace.
 *
 * Usage: node scripts/sync-vercel-env.mjs
 */
import { readFileSync } from "node:fs";

const TOKEN = process.env.VERCEL_TOKEN?.trim();
const TEAM_ID = "team_dGuJ4PqnSU1uaAHa26kkmKKk";
const PROJECT = "arogya";

if (!TOKEN) { console.error("VERCEL_TOKEN manquant"); process.exit(2); }

const SKIP_KEYS = new Set([
  "VERCEL_TOKEN", // self-reference
]);
const SKIP_PREFIX = ["EXPO_"]; // mobile only

// Override : sur Vercel, APP_ENV doit être production (pas development)
const OVERRIDES = { APP_ENV: "production" };

// 1) Parse .env.local
const env = readFileSync(".env.local", "utf8");
const desired = new Map();
for (const line of env.split("\n")) {
  if (!line || line.trim().startsWith("#")) continue;
  const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
  if (!m) continue;
  let [, key, val] = m;
  val = val.trim().replace(/^['"]|['"]$/g, ""); // trim + drop quotes
  if (!val) continue;
  if (SKIP_KEYS.has(key)) continue;
  if (SKIP_PREFIX.some((p) => key.startsWith(p))) continue;
  if (OVERRIDES[key]) val = OVERRIDES[key];
  desired.set(key, val);
}
console.error(`[sync] ${desired.size} vars à synchroniser.`);

// 2) Fetch existing
const listRes = await fetch(
  `https://api.vercel.com/v9/projects/${PROJECT}/env?teamId=${TEAM_ID}`,
  { headers: { Authorization: `Bearer ${TOKEN}` } }
);
const listJson = await listRes.json();
const existing = new Map(); // key → array of {id, target}
for (const e of listJson.envs ?? []) {
  if (!existing.has(e.key)) existing.set(e.key, []);
  existing.get(e.key).push({ id: e.id, target: e.target });
}

// 3) Delete + recreate for each desired key
let okCount = 0, failCount = 0;
for (const [key, value] of desired) {
  // Delete all existing entries for this key
  for (const ex of existing.get(key) ?? []) {
    await fetch(
      `https://api.vercel.com/v9/projects/${PROJECT}/env/${ex.id}?teamId=${TEAM_ID}`,
      { method: "DELETE", headers: { Authorization: `Bearer ${TOKEN}` } }
    );
  }
  // Create fresh
  const createRes = await fetch(
    `https://api.vercel.com/v10/projects/${PROJECT}/env?teamId=${TEAM_ID}`,
    {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        key,
        value,
        type: "encrypted",
        target: ["production", "preview"],
      }),
    }
  );
  const j = await createRes.json();
  if (j.created || j.key === key) {
    okCount++;
    console.error(`  ✓ ${key}`);
  } else {
    failCount++;
    console.error(`  ✗ ${key}: ${JSON.stringify(j).slice(0, 200)}`);
  }
}

console.error(`\nOK: ${okCount}  Fail: ${failCount}`);
process.exit(failCount > 0 ? 1 : 0);
