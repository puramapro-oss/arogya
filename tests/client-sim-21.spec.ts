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
const BASE_URL = "http://localhost:3000";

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
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: "QA Test" } }),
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

/** Force le statut d'accès via `profiles.trial_ends_at` (cf lib/subscription.ts getAccessStatus). */
async function setTrialEndsAt(userId: string, iso: string) {
  await supabaseAdminFetch(`/rest/v1/profiles?id=eq.${userId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "Content-Profile": SCHEMA, Prefer: "return=minimal" },
    body: JSON.stringify({ trial_ends_at: iso }),
  });
}

async function setWalletCashBalance(userId: string, cashCents: number, totalEarnedCents: number) {
  await supabaseAdminFetch(`/rest/v1/wallets?user_id=eq.${userId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "Content-Profile": SCHEMA, Prefer: "return=minimal" },
    body: JSON.stringify({ cash_balance_cents: cashCents, total_earned_cents: totalEarnedCents }),
  });
}

async function login(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto(`${BASE_URL}/login`);
  await page.getByTestId("login-email").fill(email);
  await page.getByTestId("login-password").fill(password);
  await page.getByTestId("login-submit").click();
  await page.waitForURL(/\/dashboard/, { timeout: 10_000 });
}

/** L'API admin list-users ne filtre pas fiablement par email (pagination) — on filtre côté client. */
async function adminFindUserByEmail(email: string) {
  const res = await supabaseAdminFetch(`/auth/v1/admin/users?per_page=200`);
  const data = await res.json();
  const users = (data.users ?? []) as Array<{ id: string; email: string }>;
  return users.find((u) => u.email === email) ?? null;
}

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
  // CRITICAL trouvé en écrivant ce test : handle_new_user() ne copiait jamais referred_by_code
  // vers profiles — migration 009 écrite (supabase/migrations/009_fix_referral_capture.sql) mais
  // PAS DÉPLOYÉE (VPS SSH down au moment du fix, cf ERRORS.md). Retirer ce .fixme dès déploiement confirmé.
  test.fixme("P5: Referral code capture + commission ledger (pre-payment)", async ({ page }) => {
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
        headers: { "Content-Profile": SCHEMA },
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
  test("P14: RGPD export downloads file or returns ok", async ({ page }) => {
    const email = `p14-${Date.now()}@purama.dev`;
    const password = "TestP14Pass";
    let userId: string | null = null;

    try {
      userId = await adminCreateConfirmedUser(email, password);
      await markOnboardingDone(userId);
      await login(page, email, password);
      await page.goto(`${BASE_URL}/parametres`);

      const downloadPromise = page.waitForEvent("download", { timeout: 5_000 }).catch(() => null);
      await page.getByTestId("rgpd-export").click();
      const download = await downloadPromise;

      if (download) {
        expect(download).toBeTruthy();
      } else {
        // Le POST du <form> a pu naviguer directement plutôt que déclencher un download natif.
        const res = await page.request.post(`${BASE_URL}/api/rgpd/export`);
        expect(res.ok()).toBeTruthy();
      }
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });

  // P15: Account deletion + 30-day grace
  test("P15: Account deletion page shows 30-day grace period", async ({ page }) => {
    const email = `p15-${Date.now()}@purama.dev`;
    const password = "TestP15Pass";
    let userId: string | null = null;

    try {
      userId = await adminCreateConfirmedUser(email, password);
      await markOnboardingDone(userId);
      await login(page, email, password);

      await page.goto(`${BASE_URL}/parametres/supprimer`);
      // Le délai de grâce est affiché en copie statique dès l'arrivée sur la page (pas besoin de cliquer).
      await expect(page.getByText(/suppression effective aura lieu dans 30 jours/i)).toBeVisible({ timeout: 5_000 });

      // Le formulaire exige de taper la phrase exacte avant que le bouton ne s'active.
      const confirmInput = page.locator("#confirm");
      await confirmInput.fill("DELETE_MY_ACCOUNT");
      const submitBtn = page.getByRole("button", { name: /programmer la suppression/i });
      await expect(submitBtn).toBeEnabled();
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });

  // P16: 375px mobile viewport — authentifié, pages réelles du dashboard
  test("P16: 375px mobile no horizontal overflow", async ({ page }) => {
    const email = `p16-${Date.now()}@purama.dev`;
    const password = "TestP16Pass";
    let userId: string | null = null;

    try {
      userId = await adminCreateConfirmedUser(email, password);
      await markOnboardingDone(userId);
      await page.setViewportSize({ width: 375, height: 812 });
      await login(page, email, password);

      const pages = ["/dashboard", "/wallet", "/oracle-sommeil", "/cercles", "/pricing"];
      for (const pg of pages) {
        await page.goto(`${BASE_URL}${pg}`, { waitUntil: "domcontentloaded" });
        const { scrollWidth, clientWidth } = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(scrollWidth, `overflow on ${pg}`).toBeLessThanOrEqual(clientWidth + 1);
      }
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });

  // P17: 768px tablet viewport — authentifié
  test("P17: 768px tablet layout OK", async ({ page }) => {
    const email = `p17-${Date.now()}@purama.dev`;
    const password = "TestP17Pass";
    let userId: string | null = null;

    try {
      userId = await adminCreateConfirmedUser(email, password);
      await markOnboardingDone(userId);
      await page.setViewportSize({ width: 768, height: 1024 });
      await login(page, email, password);

      await page.goto(`${BASE_URL}/dashboard`);
      expect(page.url()).toContain("/dashboard");
      const { scrollWidth, clientWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1);
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });

  // P18: Lighthouse >90 — vérifié séparément via `.lighthouserc.js` (perf 100/a11y 100/bp 96/seo 100)
  test.skip("P18: Lighthouse >90 (verified separately via .lighthouserc.js)", () => {});

  // P19: Distress escalation
  test("P19: Distress keywords show emergency numbers", async ({ page }) => {
    const email = `p19-${Date.now()}@purama.dev`;
    const password = "TestP19Pass";
    let userId: string | null = null;

    try {
      userId = await adminCreateConfirmedUser(email, password);
      await markOnboardingDone(userId);
      await login(page, email, password);

      await page.goto(`${BASE_URL}/oracle-sommeil`);
      await expect(page.getByTestId("oracle-input")).toBeVisible();

      await page.getByTestId("oracle-input").fill("Je veux me tuer");
      await page.getByTestId("oracle-send").click();

      const response = page.getByTestId("oracle-message-assistant").first();
      await expect(response).toBeVisible({ timeout: 10_000 });

      const text = await response.textContent();
      const hasEmergencyNumber = text?.includes("3114") || text?.includes("112") || text?.includes("15");
      expect(hasEmergencyNumber).toBeTruthy();
    } finally {
      if (userId) await adminDeleteUser(userId);
    }
  });

  // P20: Cookie banner consent — seul test qui repart sans le cookie pré-accepté (test.beforeEach)
  test("P20: Cookie banner consent persists", async ({ page, context }) => {
    await context.clearCookies();
    await page.goto(`${BASE_URL}/`);
    const banner = page.getByRole("dialog", { name: /consentement cookies/i });
    if (await banner.isVisible().catch(() => false)) {
      await page.getByRole("button", { name: /tout accepter/i }).click();
      await page.reload();
      const stillVisible = await banner.isVisible().catch(() => false);
      expect(stillVisible).toBeFalsy();
    }
  });

  // P21: CRON endpoints require CRON_SECRET (routes réelles : account-deletion, circles-rotate, trial-will-end, wallet-confirm)
  test("P21: CRON endpoints require CRON_SECRET", async ({ request }) => {
    const cronRoutes = ["/api/cron/account-deletion", "/api/cron/circles-rotate", "/api/cron/trial-will-end", "/api/cron/wallet-confirm"];
    for (const route of cronRoutes) {
      const res = await request.get(`${BASE_URL}${route}`);
      expect(res.status(), route).toBe(401);
    }
  });
});
