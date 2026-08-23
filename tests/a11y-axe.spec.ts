import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * AROGYA — audit accessibilité automatisé (axe-core) sur l'app connectée.
 *
 * Contexte (task_plan.md P6 "Accessibilité aveugles/sourds/muets") : Lighthouse
 * (`.lighthouserc.js`) ne couvre QUE 4 pages publiques (`/`, `/pricing`,
 * `/ecosystem`, `/aide`) — jamais le dashboard authentifié où se passe l'usage
 * réel (Dashboard, Cercles, Oracle du sommeil, Wallet, Paramètres). Ce fichier
 * comble ce trou avec un vrai user de test (API admin service_role, même
 * pattern que `e2e-core.spec.ts`), supprimé en fin de suite.
 *
 * Restreint au projet `desktop-chromium` : les checks axe-core exercés ici
 * (contraste couleur, ARIA, structure sémantique) ne dépendent pas du
 * viewport — tripler la création d'un user Supabase de test sur 3 projets
 * n'apporterait rien de plus, juste 3x la charge sur l'API admin.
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

const TEST_EMAIL = `a11y.arogya.${Date.now()}@purama.dev`;
const TEST_PASSWORD = "TestArogyaA11y1";

let testUserId: string | null = null;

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
      user_metadata: { full_name: "A11y Audit Test" },
    }),
  });
  if (!res.ok) throw new Error(`admin createUser failed: ${res.status} ${await res.text()}`);
  return (await res.json()).id as string;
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

/** Tags WCAG couverts — mêmes tags que le script `scripts/axe-audit.ts` de KAÏA (cohérence écosystème Purama). */
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

interface Violation {
  id: string;
  impact: "minor" | "moderate" | "serious" | "critical" | null;
  help: string;
  nodes: Array<{ target: string[] }>;
}

async function scanPage(page: Page, label: string): Promise<Violation[]> {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  const violations = results.violations as Violation[];
  const blocking = violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  // Toujours loggé (même 0) — traçabilité avant/après fix exigée par l'audit P6.

  console.error(`\n[axe] ${label} — ${violations.length} violation(s) totale(s), ${blocking.length} bloquante(s)`);
  for (const v of violations) {
    console.error(`  [${v.impact}] ${v.id} — ${v.help} (${v.nodes.length} nœud(s): ${v.nodes.map((n) => n.target.join(" ")).join(", ")})`);
  }
  return blocking;
}

test.describe.serial("Audit accessibilité (axe-core) — app connectée", () => {
  test.skip(!SUPABASE_URL || !SERVICE_ROLE_KEY, "SUPABASE_URL / SERVICE_ROLE_KEY manquants dans .env.local");

  test.beforeAll(async () => {
    testUserId = await adminCreateConfirmedUser();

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

  test("0 violation critique/sérieuse sur Dashboard, Cercles, Oracle sommeil, Wallet, Paramètres", async (
    { page },
    testInfo
  ) => {
    test.skip(testInfo.project.name !== "desktop-chromium", "Contraste/ARIA indépendants du viewport — 1 seul projet suffit.");
    test.setTimeout(60_000);

    await test.step("login réel", async () => {
      await page.goto("/login");
      await page.getByTestId("login-email").fill(TEST_EMAIL);
      await page.getByTestId("login-password").fill(TEST_PASSWORD);
      await page.getByTestId("login-submit").click();
      await page.waitForURL(/\/dashboard/, { timeout: 10_000 });
    });

    await test.step("ferme le bandeau cookies (chevauche le bas de l'écran)", async () => {
      const cookieAccept = page.getByTestId("cookie-accept");
      if (await cookieAccept.isVisible().catch(() => false)) {
        await cookieAccept.click();
      }
    });

    // Thème clair — c'est là que vivaient les bugs de contraste trouvés lors de
    // l'audit manuel (Badge.tsx + text-red-500 fixes) : le thème sombre par
    // défaut (ThemeProvider defaultTheme="dark") passait déjà très largement
    // (7-14:1 mesuré), donc un scan resté en dark ne les aurait jamais détectés.
    // Cycle du ThemeToggle : dark -> oled -> light (2 clics, même pattern que
    // e2e-core.spec.ts).
    await test.step("bascule en thème clair (ThemeToggle dark -> oled -> light)", async () => {
      const toggle = page.getByTestId("theme-toggle");
      await toggle.click();
      await toggle.click();
      await expect(toggle).toHaveAttribute("data-theme-current", "light");
    });

    const allBlocking: Array<{ label: string; violations: Violation[] }> = [];

    for (const { path: pagePath, label } of [
      { path: "/dashboard", label: "Dashboard" },
      { path: "/cercles", label: "Cercles" },
      { path: "/oracle-sommeil", label: "Oracle du sommeil" },
      { path: "/wallet", label: "Wallet" },
      { path: "/parametres", label: "Paramètres" },
    ]) {
      await test.step(`scan axe-core — ${label}`, async () => {
        await page.goto(pagePath);
        await expect(page).not.toHaveURL(/\/login/);
        const blocking = await scanPage(page, label);
        allBlocking.push({ label, violations: blocking });
      });
    }

    for (const { label, violations } of allBlocking) {
      expect(violations, `${label} : violations critique/sérieuse axe-core`).toEqual([]);
    }
  });
});
