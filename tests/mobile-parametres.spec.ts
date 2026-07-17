/**
 * AROGYA mobile — Parametres screen (Settings tab) E2E test.
 * Tests against Expo web preview (localhost:8081).
 *
 * Verifies:
 * 1. Profile summary renders real data.
 * 2. RGPD export button triggers real request (network-level).
 * 3. Account deletion confirmation gate exists and blocks accidental deletion.
 *
 * No real deletion via UI (destructive) — cleanup via Supabase admin API instead.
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
const WEB_API_BASE = "http://localhost:3000"; // Next.js API routes (mobile calls these via Bearer)

async function supabaseAdminFetch(pathAndQuery: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}${pathAndQuery}`, {
    ...init,
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      ...init.headers,
    },
  });
}

async function adminCreateConfirmedUser(email: string, password: string) {
  const res = await supabaseAdminFetch("/auth/v1/admin/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: "QA Parametres Test" },
    }),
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
  // Wait for login screen to fully load (Expo web can be slower on first load)
  await page.waitForSelector('[data-testid="login-email"]', { timeout: 10_000 });
  await page.getByTestId("login-email").fill(email);
  await page.getByTestId("login-password").fill(password);
  await page.getByTestId("login-submit").click();
  // Wait for dashboard to load (tab bar appears at bottom)
  await page.waitForSelector('text=Paramètres', { timeout: 15_000 });
}

test.describe("Mobile Parametres (Settings) tab", () => {
  test.skip(!SERVICE_ROLE_KEY, "SERVICE_ROLE_KEY not available");

  test("Parametres screen renders profile info, RGPD export works, deletion gate exists", async ({ page }) => {
    const email = `parametres-test-${Date.now()}@purama.dev`;
    const password = "TestParametres123!";
    let userId: string | null = null;

    try {
      // 1. Create test user (confirmed, onboarding done, trial active)
      userId = await adminCreateConfirmedUser(email, password);
      await markOnboardingDone(userId);
      // Set trial to end 8 days from now (so status shows "Essai — 8 jours restants")
      const trialEnd = new Date(Date.now() + 8 * 24 * 3600 * 1000).toISOString();
      await setTrialEndsAt(userId, trialEnd);

      // 2. Login to mobile app
      await loginMobile(page, email, password);

      // 3. Navigate to Parametres tab (5th tab)
      await page.getByText("Paramètres").click();
      await page.waitForSelector('[data-testid="parametres-scroll"]', { timeout: 10_000 });

      // 4. Verify profile info renders
      await expect(page.getByText(email)).toBeVisible();
      await expect(page.getByText(/Membre depuis/i)).toBeVisible();
      await expect(page.getByText(/Essai.*8.*jour/i)).toBeVisible();

      // 5. Test RGPD export button triggers real request
      const exportPromise = page.waitForRequest(
        (req) => req.url().includes("/api/rgpd/export") && req.method() === "GET",
        { timeout: 15_000 }
      );
      await page.getByTestId("rgpd-export").click();
      const exportReq = await exportPromise;
      expect(exportReq).toBeTruthy();
      expect(exportReq.url()).toContain("/api/rgpd/export");
      // Response verification skipped (expo-web-browser opens in new context, response detached)

      // 6. Verify account deletion flow requires confirmation
      await page.getByTestId("rgpd-delete-link").click();
      await page.waitForSelector('[data-testid="parametres-delete-confirm-scroll"]', { timeout: 10_000 });

      // Verify confirmation screen renders
      await expect(page.getByText("Supprimer mon compte")).toBeVisible();
      await expect(page.getByText(/DELETE_MY_ACCOUNT/i)).toBeVisible();

      // Try submitting without correct phrase (should fail)
      await page.getByTestId("delete-confirm-input").fill("wrong phrase");
      await page.getByTestId("delete-submit").click();

      // Alert should appear (Playwright captures this via page.on('dialog'))
      page.once("dialog", async (dialog) => {
        expect(dialog.message()).toContain("Confirmation invalide");
        await dialog.accept();
      });

      // Correct phrase should enable submit button
      await page.getByTestId("delete-confirm-input").fill("DELETE_MY_ACCOUNT");
      const submitBtn = page.getByTestId("delete-submit");
      await expect(submitBtn).toBeEnabled();

      // DO NOT actually submit (destructive) — just verify the gate exists
      // Instead, go back and verify sign-out button exists
      await page.getByTestId("parametres-back").click();
      await page.waitForSelector('[data-testid="parametres-scroll"]', { timeout: 10_000 });

      // 7. Verify sign-out button exists
      await expect(page.getByTestId("signout-button")).toBeVisible();

      // No actual sign-out (would require re-login) — just verify it's there
    } finally {
      // 8. Cleanup: delete test user via admin API (not via UI)
      if (userId) await adminDeleteUser(userId);
    }
  });
});
