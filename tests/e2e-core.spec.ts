import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { ROUTES } from "../src/lib/routes";

/**
 * E2E core — signup réel (admin API, bypass email pour vitesse) → login →
 * dashboard → création cercle → Oracle sommeil, contre le VRAI backend
 * Supabase (schéma `arogya`, désormais exposé — cf B1 résolu 2026-07-03).
 *
 * Utilisateur de test créé + confirmé via l'API admin service_role, onboarding
 * fast-forwardé (tutorial_completed=true posé directement en DB — l'UI
 * d'onboarding elle-même n'est pas dans le scope de cette suite), puis
 * supprimé en fin de suite (`afterAll`) pour ne pas polluer `arogya.profiles`.
 */

function loadEnvLocal(): Record<string, string> {
  const envPath = path.join(process.cwd(), ".env.local");
  const out: Record<string, string> = {};
  if (!existsSync(envPath)) return out;
  for (const line of readFileSync(envPath, "utf-8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    out[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
  }
  return out;
}

const env = loadEnvLocal();
const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SERVICE_ROLE_KEY = env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const SCHEMA = env.NEXT_PUBLIC_SUPABASE_DB_SCHEMA ?? "arogya";

const TEST_EMAIL = `e2e.arogya.${Date.now()}@purama.dev`;
const TEST_PASSWORD = "TestArogya1E2E";

let testUserId: string | null = null;

/** Tout appel service_role (auth admin ou REST) partage les mêmes 2 headers d'auth. */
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

async function adminCreateConfirmedUser() {
  const res = await supabaseAdminFetch("/auth/v1/admin/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: "E2E Test" },
    }),
  });
  if (!res.ok) {
    throw new Error(`admin createUser failed: ${res.status} ${await res.text()}`);
  }
  const json = await res.json();
  return json.id as string;
}

async function adminDeleteUser(userId: string) {
  await supabaseAdminFetch(`/auth/v1/admin/users/${userId}`, { method: "DELETE" });
}

async function fetchProfile(userId: string) {
  const res = await supabaseAdminFetch(`/rest/v1/profiles?id=eq.${userId}&select=*`, {
    headers: { "Accept-Profile": SCHEMA },
  });
  const rows = await res.json();
  return { status: res.status, row: Array.isArray(rows) ? rows[0] : null };
}

async function markOnboardingDone(userId: string) {
  await supabaseAdminFetch(`/rest/v1/profiles?id=eq.${userId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "Content-Profile": SCHEMA, Prefer: "return=minimal" },
    body: JSON.stringify({ tutorial_completed: true }),
  });
}

test.describe.serial("E2E core — backend réel arogya", () => {
  test.skip(!SUPABASE_URL || !SERVICE_ROLE_KEY, "SUPABASE_URL / SERVICE_ROLE_KEY manquants dans .env.local");

  test.beforeAll(async () => {
    testUserId = await adminCreateConfirmedUser();

    // Laisse le trigger handle_new_user() créer le profil avant de le patcher.
    let profile = await fetchProfile(testUserId);
    for (let i = 0; i < 10 && !profile.row; i++) {
      await new Promise((r) => setTimeout(r, 500));
      profile = await fetchProfile(testUserId);
    }
    if (!profile.row) throw new Error("Profil jamais créé par le trigger handle_new_user()");

    await markOnboardingDone(testUserId);
  });

  test.afterAll(async () => {
    if (testUserId) await adminDeleteUser(testUserId);
  });

  test("trigger handle_new_user crée un profil avec trial_ends_at ~14j", async () => {
    const { status, row } = await fetchProfile(testUserId!);
    expect(status).toBe(200);
    expect(row).toBeTruthy();
    expect(row.trial_ends_at).toBeTruthy();

    const trialEnds = new Date(row.trial_ends_at).getTime();
    const now = Date.now();
    const days = (trialEnds - now) / (1000 * 60 * 60 * 24);
    expect(days).toBeGreaterThan(13);
    expect(days).toBeLessThan(15);
  });

  // Une seule session/page pour tout le parcours : Playwright ouvre un contexte
  // (donc des cookies) neuf par `test()`, la session de login ne survivrait pas
  // entre plusieurs tests séparés.
  test("login → dashboard → création de cercle → Oracle sommeil (parcours complet)", async ({ page }) => {
    test.setTimeout(90_000); // appel réel à Claude en fin de parcours, plus long que le défaut 30s
    await test.step("login réel → session posée → /dashboard", async () => {
      await page.goto(ROUTES.login);
      await page.getByTestId("login-email").fill(TEST_EMAIL);
      await page.getByTestId("login-password").fill(TEST_PASSWORD);
      await page.getByTestId("login-submit").click();
      await page.waitForURL(new RegExp(ROUTES.dashboard), { timeout: 10_000 });
      expect(page.url()).not.toContain(ROUTES.login);
    });

    await test.step("dashboard affiche les liens Cercles + Oracle sommeil", async () => {
      await expect(page.getByRole("link", { name: /cercle/i }).first()).toBeVisible();
      await expect(page.getByRole("link", { name: /oracle/i }).first()).toBeVisible();
    });

    await test.step("ThemeToggle cycle dark → oled → light → dark, classe <html> à jour", async () => {
      const toggle = page.getByTestId("theme-toggle");
      await expect(toggle).toHaveAttribute("data-theme-current", "dark");
      await expect(page.locator("html")).toHaveClass(/dark/);

      await toggle.click();
      await expect(toggle).toHaveAttribute("data-theme-current", "oled");
      await expect(page.locator("html")).toHaveClass(/oled/);

      await toggle.click();
      await expect(toggle).toHaveAttribute("data-theme-current", "light");
      await expect(page.locator("html")).toHaveClass(/light/);

      await toggle.click();
      await expect(toggle).toHaveAttribute("data-theme-current", "dark");
      await expect(page.locator("html")).toHaveClass(/dark/);
    });

    await test.step("ferme le bandeau cookies (chevauche le bas de l'écran)", async () => {
      const cookieAccept = page.getByTestId("cookie-accept");
      if (await cookieAccept.isVisible().catch(() => false)) {
        await cookieAccept.click();
      }
    });

    await test.step("création de cercle réelle → room live accessible", async () => {
      await page.goto("/cercles");
      await expect(page).not.toHaveURL(/\/login/);
      await page.getByTestId("create-circle-open").click();
      await expect(page.getByTestId("create-circle-form")).toBeVisible();
      // Valeurs par défaut du formulaire (apaisement/10/5min) suffisent au test.
      await page.getByTestId("create-circle-submit").click();
      await page.waitForURL(/\/cercles\/[a-f0-9-]+/, { timeout: 10_000 });
      await expect(page.getByTestId("circle-room")).toBeVisible();
    });

    await test.step("Oracle du sommeil répond réellement (Claude)", async () => {
      await page.goto("/oracle-sommeil");
      await expect(page).not.toHaveURL(/\/login/);
      await page.getByTestId("oracle-input").fill("J'ai du mal à m'endormir ce soir, un conseil simple ?");
      await page.getByTestId("oracle-send").click();
      await expect(page.getByTestId("oracle-message-assistant").first()).toBeVisible({ timeout: 30_000 });
    });
  });
});
