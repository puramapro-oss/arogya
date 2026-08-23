import path from "path";
import { readFileSync } from "fs";
import type { Page } from "@playwright/test";

export function loadEnv(file: string): Record<string, string> {
  const content = readFileSync(file, "utf-8");
  const env: Record<string, string> = {};
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    env[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
  }
  return env;
}

const env = loadEnv(path.join(process.cwd(), ".env.local"));
export const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL ?? "https://auth.purama.dev";
export const SERVICE_ROLE_KEY = env.SUPABASE_SERVICE_ROLE_KEY ?? "";
export const SCHEMA = env.NEXT_PUBLIC_SUPABASE_DB_SCHEMA ?? "arogya";
export const BASE_URL = "http://localhost:3000";

export async function supabaseAdminFetch(pathAndQuery: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}${pathAndQuery}`, {
    ...init,
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      ...init.headers,
    },
  });
}

export async function adminCreateConfirmedUser(email: string, password: string) {
  const res = await supabaseAdminFetch("/auth/v1/admin/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: "QA Test" } }),
  });
  if (!res.ok) throw new Error(`admin createUser failed: ${res.status} ${await res.text()}`);
  return (await res.json()).id as string;
}

export async function adminDeleteUser(userId: string) {
  await supabaseAdminFetch(`/auth/v1/admin/users/${userId}`, { method: "DELETE" });
}

export async function markOnboardingDone(userId: string) {
  await supabaseAdminFetch(`/rest/v1/profiles?id=eq.${userId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "Content-Profile": SCHEMA, Prefer: "return=minimal" },
    body: JSON.stringify({ tutorial_completed: true }),
  });
}

export async function setTrialEndsAt(userId: string, iso: string) {
  await supabaseAdminFetch(`/rest/v1/profiles?id=eq.${userId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "Content-Profile": SCHEMA, Prefer: "return=minimal" },
    body: JSON.stringify({ trial_ends_at: iso }),
  });
}

export async function setWalletCashBalance(userId: string, cashCents: number, totalEarnedCents: number) {
  await supabaseAdminFetch(`/rest/v1/wallets?user_id=eq.${userId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "Content-Profile": SCHEMA, Prefer: "return=minimal" },
    body: JSON.stringify({ cash_balance_cents: cashCents, total_earned_cents: totalEarnedCents }),
  });
}

export async function login(page: Page, email: string, password: string) {
  await page.goto(`${BASE_URL}/login`);
  await page.getByTestId("login-email").fill(email);
  await page.getByTestId("login-password").fill(password);
  await page.getByTestId("login-submit").click();
  await page.waitForURL(/\/dashboard/, { timeout: 10_000 });
}

export async function adminFindUserByEmail(email: string) {
  const res = await supabaseAdminFetch(`/auth/v1/admin/users?per_page=200`);
  const data = await res.json();
  const users = (data.users ?? []) as Array<{ id: string; email: string }>;
  return users.find((u) => u.email === email) ?? null;
}
