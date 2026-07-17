/**
 * AROGYA mobile — Boutique + Aide screens E2E test.
 * Tests against Expo web preview (localhost:8081) + real Next.js API (localhost:3000).
 *
 * Verifies:
 * 1. Wallet → Boutique link (previously dead) navigates and redeem actually works
 *    (real points debit visible after redeem, button correctly disables when unaffordable).
 * 2. Paramètres → Aide FAQ is reachable and renders real content.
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
const MOBILE_BASE_URL = "http://localhost:8081";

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
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: "QA Boutique Aide" } }),
  });
  if (!res.ok) throw new Error(`admin createUser failed: ${res.status} ${await res.text()}`);
  return (await res.json()).id as string;
}

async function adminDeleteUser(userId: string) {
  await supabaseAdminFetch(`/auth/v1/admin/users/${userId}`, { method: "DELETE" });
}

async function setTrialEndsAt(userId: string, iso: string) {
  await supabaseAdminFetch(`/rest/v1/profiles?id=eq.${userId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "Content-Profile": SCHEMA, Prefer: "return=minimal" },
    body: JSON.stringify({ trial_ends_at: iso }),
  });
}

async function setPointsBalance(userId: string, points: number) {
  await supabaseAdminFetch("/rest/v1/wallets", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Content-Profile": SCHEMA,
      Prefer: "return=minimal,resolution=merge-duplicates",
    },
    body: JSON.stringify({ user_id: userId, points_balance: points, cash_balance_cents: 0, total_earned_cents: 0 }),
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

test.describe("Mobile Boutique + Aide", () => {
  test.skip(!SERVICE_ROLE_KEY, "SERVICE_ROLE_KEY not available");

  test("Boutique: wallet link navigates, redeem debits points and disables when unaffordable", async ({ page }) => {
    const email = `boutique-test-${Date.now()}@purama.dev`;
    const password = "TestBoutique123!";
    let userId: string | null = null;

    try {
      userId = await adminCreateConfirmedUser(email, password);
      await setTrialEndsAt(userId, new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString());
      await setPointsBalance(userId, 400);

      await loginMobile(page, email, password);
      await page.getByRole("tab", { name: "Wallet" }).click();
      await page.waitForSelector('[data-testid="wallet-scroll"]', { timeout: 10_000 });

      await page.getByTestId("wallet-boutique-link").click();
      await expect(page.getByTestId("boutique-scroll")).toBeVisible({ timeout: 10_000 });
      await expect(page.getByText(/Solde actuel/)).toContainText("400");

      const rewardCard = page.getByTestId("boutique-reward-trial_3d");
      await expect(rewardCard).toBeVisible();
      await expect(rewardCard).toContainText("300");

      const redeemBtn = page.getByTestId("boutique-redeem-trial_3d");
      await expect(redeemBtn).toBeEnabled();

      page.once("dialog", (dialog) => dialog.accept());
      await redeemBtn.click();

      await expect(page.getByText(/Solde actuel/)).toContainText("100 pts", { timeout: 5_000 });
      await expect(redeemBtn).toContainText(/insuffisant/i);
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });

  test("Aide: reachable from Paramètres, FAQ content renders", async ({ page }) => {
    const email = `aide-test-${Date.now()}@purama.dev`;
    const password = "TestAide123!";
    let userId: string | null = null;

    try {
      userId = await adminCreateConfirmedUser(email, password);
      await setTrialEndsAt(userId, new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString());

      await loginMobile(page, email, password);
      await page.getByRole("tab", { name: "Paramètres" }).click();
      await page.waitForSelector('[data-testid="parametres-scroll"]', { timeout: 10_000 });
      await page.getByTestId("parametres-aide-link").click();
      await expect(page.getByTestId("aide-scroll")).toBeVisible({ timeout: 10_000 });

      await expect(page.getByTestId("aide-category-compte")).toBeVisible();
      await expect(page.getByTestId("aide-category-abonnement")).toBeVisible();
      await expect(page.getByTestId("aide-category-wallet")).toBeVisible();

      const toggle = page.getByTestId("aide-toggle-essai-duree");
      await expect(toggle).toBeVisible();
      await toggle.click();

      const answer = page.getByTestId("aide-answer-essai-duree");
      await expect(answer).toBeVisible({ timeout: 3_000 });
      await expect(answer).toContainText("14 jours");

      await expect(page.getByTestId("aide-disclaimer")).toContainText("dispositif médical");
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });
});
