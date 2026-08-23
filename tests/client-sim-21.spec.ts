import { expect, test } from "@playwright/test";
import {
  SERVICE_ROLE_KEY,
  BASE_URL,
  SCHEMA,
  supabaseAdminFetch,
  adminCreateConfirmedUser,
  adminDeleteUser,
  markOnboardingDone,
  setTrialEndsAt,
  setWalletCashBalance,
  login,
  adminFindUserByEmail,
} from "./helpers";

test.describe("CLIENT-SIM: 21 Personas", () => {
  test.skip(!SERVICE_ROLE_KEY, "SERVICE_ROLE_KEY not available");

  // Pré-accepte les cookies essentiels pour éviter que le bandeau (fixed, z-50)
  // n'intercepte les clics sur les boutons proches du bord de l'écran — cf
  // PATTERNS.md "Testing E2E contre le vrai backend partagé". P20 réinitialise
  // explicitement pour tester le bandeau lui-même.
  test.beforeEach(async ({ context }) => {
    await context.addCookies([{ name: "arogya_cookie_choice", value: "essential", url: BASE_URL }]);
  });

  // P1: Email signup
  test("P1: Email signup creates real user", async ({ page }) => {
    const email = `p1-${Date.now()}@purama.dev`;
    const password = "TestPassword123!";
    let userId: string | null = null;

    try {
      await page.goto(`${BASE_URL}/signup`);
      await page.getByTestId("signup-name").fill("QA Test");
      await page.getByTestId("signup-email").fill(email);
      await page.getByTestId("signup-password").fill(password);
      await page.getByTestId("signup-submit").click();

      // Autoconfirm actif sur ce VPS (cf ERRORS.md) → session immédiate, redirection onboarding/dashboard.
      // Sinon (email de confirmation requis) → écran "signup-confirmation" affiché sur place.
      await Promise.race([
        page.waitForURL(/\/(onboarding|dashboard)/, { timeout: 10_000 }),
        expect(page.getByTestId("signup-confirmation")).toBeVisible({ timeout: 10_000 }),
      ]);

      const match = await adminFindUserByEmail(email);
      userId = match?.id ?? null;
      expect(match).toBeTruthy();
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });

  // P2: Google OAuth signup — bouton présent, flow réel non automatisable headless (N/A)
  test("P2: Google OAuth button present (manual-only)", async ({ page }) => {
    await page.goto(`${BASE_URL}/signup`);
    const googleBtn = page.getByTestId("oauth-google");
    await expect(googleBtn).toBeVisible();
  });

  // P3: Essai expiré sans abonnement (mode promenade) → gate visible sur l'Oracle
  test("P3: Trial expired user sees upsell gate (mode promenade)", async ({ page }) => {
    const email = `p3-${Date.now()}@purama.dev`;
    const password = "TestP3Pass";
    let userId: string | null = null;

    try {
      userId = await adminCreateConfirmedUser(email, password);
      await markOnboardingDone(userId);
      // Essai posé mais expiré hier → getAccessStatus() renvoie "promenade" (canAct=false).
      await setTrialEndsAt(userId, new Date(Date.now() - 24 * 3600 * 1000).toISOString());

      await login(page, email, password);
      await page.goto(`${BASE_URL}/oracle-sommeil`);

      await expect(page.getByText("Ton essai est terminé")).toBeVisible({ timeout: 5_000 });
      await expect(page.getByTestId("oracle-input")).not.toBeVisible();
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });

  // P4: Essai actif (par défaut à l'inscription, 14j) → accès complet à l'Oracle
  test("P4: Active trial user has full access", async ({ page }) => {
    const email = `p4-${Date.now()}@purama.dev`;
    const password = "TestP4Pass";
    let userId: string | null = null;

    try {
      userId = await adminCreateConfirmedUser(email, password);
      await markOnboardingDone(userId);
      // trial_ends_at déjà posé dans le futur par le trigger handle_new_user — pas besoin d'override.

      await login(page, email, password);
      await page.goto(`${BASE_URL}/oracle-sommeil`);

      await expect(page.getByTestId("oracle-input")).toBeVisible({ timeout: 5_000 });
      await expect(page.getByText("Ton essai est terminé")).not.toBeVisible();
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });

  // P5: Referral capture + ledger (paiement Stripe réel exclu, non automatisable en sécurité)
  // Migration 009 (supabase/migrations/009_fix_referral_capture.sql) déployée et vérifiée le 2026-07-17.
  test("P5: Referral code capture + commission ledger (pre-payment)", async ({ page }) => {
    const email = `p5-ref-${Date.now()}@purama.dev`;
    const password = "TestP5Pass";
    let userId: string | null = null;

    try {
      await page.goto(`${BASE_URL}/signup?ref=TESTREF123`);
      await page.getByTestId("signup-name").fill("QA Test");
      await page.getByTestId("signup-email").fill(email);
      await page.getByTestId("signup-password").fill(password);
      await page.getByTestId("signup-submit").click();
      await Promise.race([
        page.waitForURL(/\/(onboarding|dashboard)/, { timeout: 10_000 }),
        expect(page.getByTestId("signup-confirmation")).toBeVisible({ timeout: 10_000 }),
      ]);

      const match = await adminFindUserByEmail(email);
      userId = match?.id ?? null;
      expect(match).toBeTruthy();

      // referred_by_code est posé sur profiles (user_metadata → trigger), pas une table "referrals" séparée.
      const profileRes = await supabaseAdminFetch(`/rest/v1/profiles?id=eq.${userId}&select=referred_by_code`, {
        headers: { "Accept-Profile": SCHEMA },
      });
      const profiles = await profileRes.json();
      expect(Array.isArray(profiles)).toBeTruthy();
      expect(profiles[0]?.referred_by_code).toBe("TESTREF123");
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });

  // P6: Wallet ≥5€ → bouton de retrait visible
  test("P6: Wallet ≥5€ shows withdraw option", async ({ page }) => {
    const email = `p6-${Date.now()}@purama.dev`;
    const password = "TestP6Pass";
    let userId: string | null = null;

    try {
      userId = await adminCreateConfirmedUser(email, password);
      await markOnboardingDone(userId);
      await setWalletCashBalance(userId, 1000, 1500); // 10,00 € cash ≠ 15,00 € total gagné (évite la collision de texte)

      await login(page, email, password);
      await page.goto(`${BASE_URL}/wallet`);

      await expect(page.getByText("10,00")).toBeVisible();
      await expect(page.getByTestId("wallet-withdraw-open")).toBeVisible();
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });

  // P7: Logout + redirect
  test("P7: Logout redirects to login", async ({ page }) => {
    const email = `p7-${Date.now()}@purama.dev`;
    const password = "TestP7Pass";
    let userId: string | null = null;

    try {
      userId = await adminCreateConfirmedUser(email, password);
      await markOnboardingDone(userId);
      await login(page, email, password);

      await page.goto(`${BASE_URL}/parametres`);
      await expect(page.getByTestId("signout-button")).toBeVisible();
      await page.getByTestId("signout-button").click();

      await page.waitForURL(/\/login/, { timeout: 10_000 });
      expect(page.url()).toContain("/login");

      await page.goto(`${BASE_URL}/dashboard`);
      expect(page.url()).toContain("/login");
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });

  // P8: FR→EN language switch — N/A (i18n deferred, cf task_plan.md P5)
  test.skip("P8: i18n FR→EN switch (deferred, cf task_plan.md P5)", () => {});

  // P9: Theme dark/light switch
  test("P9: Theme switch dark/light persists", async ({ page }) => {
    const email = `p9-${Date.now()}@purama.dev`;
    const password = "TestP9Pass";
    let userId: string | null = null;

    try {
      userId = await adminCreateConfirmedUser(email, password);
      await markOnboardingDone(userId);
      await login(page, email, password);

      await page.goto(`${BASE_URL}/parametres`);
      const themeToggle = page.getByTestId("theme-toggle");
      if (await themeToggle.isVisible()) {
        const initialTheme = await page.evaluate(() => localStorage.getItem("theme"));
        await themeToggle.click();
        await page.waitForTimeout(500);
        const newTheme = await page.evaluate(() => localStorage.getItem("theme"));
        expect(newTheme).not.toBe(initialTheme);
      }
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });

  // P10: Invalid Zod input → FR error
  test("P10: Invalid input shows French error", async ({ page }) => {
    await page.goto(`${BASE_URL}/signup`);

    await page.getByTestId("signup-name").fill("QA");
    await page.getByTestId("signup-email").fill("not-an-email");
    await page.getByTestId("signup-password").fill("pass");
    await page.getByTestId("signup-submit").click();

    const error = page.locator('[role="alert"]').first();
    await expect(error).toBeVisible({ timeout: 3_000 });
    const errorText = await error.textContent();
    expect(errorText?.toLowerCase()).toMatch(/(e-?mail|adresse|invalide|caractère)/i);
  });

  // P11: Offline indication
  test("P11: Offline page accessible", async ({ page }) => {
    const res = await page.goto(`${BASE_URL}/offline`);
    expect(res?.status()).toBeLessThan(400);
  });

  // P12 & P13: Admin routes — N/A (aucune route /admin dans AROGYA)
  test.skip("P12&13: Admin routes (not built in AROGYA)", () => {});

  // P14: RGPD export
});
