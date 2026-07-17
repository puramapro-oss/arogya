/**
 * AROGYA mobile — Subscribe flow iOS 3.1.1 compliance E2E test.
 * Tests against Expo web preview (localhost:8081) + real Next.js API (localhost:3000).
 *
 * Verifies (against ACTUAL rendered UI, not conditional/skippable assertions):
 * 1. Trial-ending-soon banner (dashboard) shows neutral CTA wording, no price/currency.
 * 2. Trial-expired ("promenade") state on circle creation shows neutral CTA.
 * 3. Trial-expired ("promenade") state on Oracle chat send shows neutral CTA.
 * None of these assertions are gated behind `if (isVisible())` — the test forces
 * the exact DB state needed (trial_ends_at) so each state is guaranteed to render.
 */
import { expect, test } from "@playwright/test";
import path from "path";
import { readFileSync } from "fs";

function loadEnv(file: string): Record<string, string> {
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
const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL ?? "https://auth.purama.dev";
const SERVICE_ROLE_KEY = env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const SCHEMA = env.NEXT_PUBLIC_SUPABASE_DB_SCHEMA ?? "arogya";
const MOBILE_BASE_URL = "http://localhost:8081"; // Expo web preview

// Purchase-CTA / pricing wording banned from native UI per Apple 3.1.1 (external payment).
const BANNED_WORDING = /s'abonner|abonne\b|upgrade|premium|€|\$|prix|payer|acheter/i;
const NEUTRAL_WORDING = /continuer|débloquer|activer/i;
const PRICE_PATTERN = /[0-9]+[.,][0-9]{2}/;

async function supabaseAdminFetch(pathAndQuery: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}${pathAndQuery}`, {
    ...init,
    headers: { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}`, ...init.headers },
  });
}

async function adminCreateConfirmedUser(email: string, password: string) {
  const res = await supabaseAdminFetch("/auth/v1/admin/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: "QA Subscribe Test" } }),
  });
  if (!res.ok) throw new Error(`admin createUser failed: ${res.status} ${await res.text()}`);
  return (await res.json()).id as string;
}

async function adminDeleteUser(userId: string) {
  await supabaseAdminFetch(`/auth/v1/admin/users/${userId}`, { method: "DELETE" });
}

async function markOnboardingDone(userId: string) {
  await supabaseAdminFetch(`/rest/v1/profiles?id=eq.${userId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "Content-Profile": SCHEMA, Prefer: "return=minimal" },
    body: JSON.stringify({ tutorial_completed: true }),
  });
}

async function setTrialEndsAt(userId: string, iso: string) {
  await supabaseAdminFetch(`/rest/v1/profiles?id=eq.${userId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "Content-Profile": SCHEMA, Prefer: "return=minimal" },
    body: JSON.stringify({ trial_ends_at: iso }),
  });
}

async function loginMobile(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto(`${MOBILE_BASE_URL}/(auth)/login`);
  await page.waitForSelector('[data-testid="login-email"]', { timeout: 10_000 });
  await page.getByTestId("login-email").fill(email);
  await page.getByTestId("login-password").fill(password);
  await page.getByTestId("login-submit").click();
  await page.waitForSelector("text=Paramètres", { timeout: 15_000 });
}

test.describe("Mobile subscribe flow — iOS 3.1.1 compliance", () => {
  test.skip(!SERVICE_ROLE_KEY, "SERVICE_ROLE_KEY not available");

  test("trial ending soon: dashboard banner uses neutral wording, no price", async ({ page }) => {
    const email = `subscribe-trial-${Date.now()}@purama.dev`;
    const password = "TestSubscribe123!";
    let userId: string | null = null;

    try {
      userId = await adminCreateConfirmedUser(email, password);
      await markOnboardingDone(userId);
      // 2 days left → showWarning = daysLeft <= 3.
      await setTrialEndsAt(userId, new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString());

      await loginMobile(page, email, password);
      await page.waitForSelector('[data-testid="dashboard-scroll"]', { timeout: 10_000 });

      const banner = page.getByTestId("trial-warning");
      await expect(banner).toBeVisible({ timeout: 10_000 });

      const bannerText = await banner.textContent();
      expect(bannerText).not.toMatch(BANNED_WORDING);
      expect(bannerText).not.toMatch(PRICE_PATTERN);

      const ctaText = await page.getByTestId("trial-warning-cta").textContent();
      expect(ctaText).not.toMatch(BANNED_WORDING);
      expect(ctaText).toMatch(NEUTRAL_WORDING);
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });

  test("trial expired: circle creation promenade state uses neutral wording, no price", async ({ page }) => {
    const email = `subscribe-promenade-circle-${Date.now()}@purama.dev`;
    const password = "TestSubscribe123!";
    let userId: string | null = null;

    try {
      userId = await adminCreateConfirmedUser(email, password);
      await markOnboardingDone(userId);
      await setTrialEndsAt(userId, new Date(Date.now() - 24 * 3600 * 1000).toISOString());

      await loginMobile(page, email, password);
      await page.getByRole("tab", { name: "Cercles" }).click();
      await page.waitForSelector('[data-testid="create-circle-open"]', { timeout: 10_000 });
      await page.getByTestId("create-circle-open").click();
      await page.waitForSelector('[data-testid="create-circle-submit"]', { timeout: 10_000 });
      await page.getByTestId("create-circle-submit").click();

      const promenade = page.getByTestId("create-circle-promenade");
      await expect(promenade).toBeVisible({ timeout: 10_000 });

      const promenadeText = await promenade.textContent();
      expect(promenadeText).not.toMatch(BANNED_WORDING);
      expect(promenadeText).not.toMatch(PRICE_PATTERN);

      const ctaText = await page.getByTestId("create-circle-promenade-cta").textContent();
      expect(ctaText).not.toMatch(BANNED_WORDING);
      expect(ctaText).toMatch(NEUTRAL_WORDING);
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });

  test("trial expired: Oracle chat promenade state uses neutral wording, no price", async ({ page }) => {
    const email = `subscribe-promenade-oracle-${Date.now()}@purama.dev`;
    const password = "TestSubscribe123!";
    let userId: string | null = null;

    try {
      userId = await adminCreateConfirmedUser(email, password);
      await markOnboardingDone(userId);
      await setTrialEndsAt(userId, new Date(Date.now() - 24 * 3600 * 1000).toISOString());

      await loginMobile(page, email, password);
      await page.getByRole("tab", { name: "Oracle" }).click();
      await page.waitForSelector('[data-testid="oracle-input"]', { timeout: 10_000 });
      await page.getByTestId("oracle-input").fill("Un conseil pour bien dormir ?");
      await page.getByTestId("oracle-send").click();

      const promenade = page.getByTestId("oracle-promenade");
      await expect(promenade).toBeVisible({ timeout: 10_000 });

      const promenadeText = await promenade.textContent();
      expect(promenadeText).not.toMatch(BANNED_WORDING);
      expect(promenadeText).not.toMatch(PRICE_PATTERN);

      const ctaText = await page.getByTestId("oracle-promenade-cta").textContent();
      expect(ctaText).not.toMatch(BANNED_WORDING);
      expect(ctaText).toMatch(NEUTRAL_WORDING);
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });
});
