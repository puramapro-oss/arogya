import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { ROUTES } from "../src/lib/routes";

/**
 * E2E — parrainage → commission → wallet (crédit + verrou 30j) → boutique,
 * contre le VRAI backend Supabase (schéma `arogya`) et le VRAI handler webhook
 * local (`MOCK_STRIPE_CONNECT=true` en dev, accepte un event JSON brut sans
 * signature — safe, ne touche jamais Stripe live ni la fonction edge partagée).
 *
 * ⚠️ Cet event déclenche la VRAIE logique métier (KARMA split inclus), donc
 * les VRAIES tables agrégées de prod (`karma_pools`) sont affectées. Le test
 * capture leur état avant et le restaure exactement dans `afterAll` — jamais
 * de pollution laissée derrière (cf ERRORS.md 2026-07-09, PATTERNS.md).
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

const RUN_ID = `${Date.now()}`;
const REFERRER_EMAIL = `e2e.referrer.${RUN_ID}@purama.dev`;
const REFERRED_EMAIL = `e2e.referred.${RUN_ID}@purama.dev`;
const REFERRER_PASSWORD = "TestArogyaRef1E2E";
const TEST_INVOICE_ID = `in_test_wallet_${RUN_ID}`;
const TEST_EVENT_ID = `evt_test_wallet_${RUN_ID}`;
const TEST_AMOUNT_CENTS = 999;
// Split 50/10/40 flooré + reste au dernier pool (cf lib/karma.ts).
const EXPECTED_SPLIT = { users: 499, asso: 99, sasu: 401 };
// IBAN de test à checksum mod-97 valide (calculé, jamais un vrai compte).
const TEST_IBAN = "FR7630006000011234567890189";

let referrerId: string | null = null;
let referredId: string | null = null;
let referrerReferralCode: string | null = null;
let testPaymentId: string | null = null;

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
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: "E2E Wallet" } }),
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
  return Array.isArray(rows) ? rows[0] : null;
}

async function waitForProfile(userId: string) {
  for (let i = 0; i < 10; i++) {
    const row = await fetchProfile(userId);
    if (row) return row;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Profil jamais créé pour ${userId}`);
}

async function restGet(pathAndQuery: string) {
  const res = await supabaseAdminFetch(`/rest/v1/${pathAndQuery}`, {
    headers: { "Accept-Profile": SCHEMA },
  });
  return res.json();
}

async function restDelete(pathAndQuery: string) {
  await supabaseAdminFetch(`/rest/v1/${pathAndQuery}`, {
    method: "DELETE",
    headers: { "Content-Profile": SCHEMA, Prefer: "return=minimal" },
  });
}

async function restPatch(pathAndQuery: string, body: Record<string, unknown>) {
  await supabaseAdminFetch(`/rest/v1/${pathAndQuery}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "Content-Profile": SCHEMA, Prefer: "return=minimal" },
    body: JSON.stringify(body),
  });
}

async function rpc(fn: string, args: Record<string, unknown>) {
  const res = await supabaseAdminFetch(`/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Content-Profile": SCHEMA, Accept: "application/json" },
    body: JSON.stringify(args),
  });
  return res.json();
}

let karmaBefore: Array<{ pool_type: string; balance_cents: number; total_in_cents: number; total_out_cents: number }> = [];

test.describe.serial("Wallet — parrainage → commission → boutique", () => {
  test.skip(!SUPABASE_URL || !SERVICE_ROLE_KEY, "SUPABASE_URL / SERVICE_ROLE_KEY manquants dans .env.local");

  test.beforeAll(async () => {
    karmaBefore = await restGet("karma_pools?select=pool_type,balance_cents,total_in_cents,total_out_cents");

    referrerId = await adminCreateConfirmedUser(REFERRER_EMAIL, REFERRER_PASSWORD);
    referredId = await adminCreateConfirmedUser(REFERRED_EMAIL, `${REFERRER_PASSWORD}B`);
    const referrerProfile = await waitForProfile(referrerId);
    await waitForProfile(referredId);
    referrerReferralCode = referrerProfile.referral_code as string;
  });

  test.afterAll(async () => {
    // Nettoyage financier AVANT de supprimer les users (capture les IDs liés).
    if (testPaymentId) {
      await restDelete(`pool_transactions?ref_payment_id=eq.${testPaymentId}`);
      await restDelete(`invoices?payment_id=eq.${testPaymentId}`);
      await restDelete(`payments?id=eq.${testPaymentId}`);
    }
    await restDelete(`stripe_events?event_id=eq.${TEST_EVENT_ID}`);

    // Restaure karma_pools à l'état exact d'avant test.
    for (const row of karmaBefore) {
      await restPatch(`karma_pools?pool_type=eq.${row.pool_type}`, {
        balance_cents: row.balance_cents,
        total_in_cents: row.total_in_cents,
        total_out_cents: row.total_out_cents,
      });
    }

    // Cascade profiles→subscriptions/payments/invoices/wallets/wallet_transactions/
    // referrals/commissions/withdrawals (migration 001, ON DELETE CASCADE).
    if (referrerId) await adminDeleteUser(referrerId);
    if (referredId) await adminDeleteUser(referredId);
  });

  test("invoice.payment_succeeded (mock local) → commission créée + wallet crédité (verrouillé 30j)", async ({ request }) => {
    const res = await request.post("/api/stripe/webhook", {
      data: {
        id: TEST_EVENT_ID,
        type: "invoice.payment_succeeded",
        data: {
          object: {
            id: TEST_INVOICE_ID,
            customer: "cus_test_wallet",
            amount_paid: TEST_AMOUNT_CENTS,
            currency: "eur",
            metadata: { userId: referredId, referralCode: referrerReferralCode },
          },
        },
      },
    });
    expect(res.ok()).toBeTruthy();

    const payments = await restGet(`payments?stripe_invoice_id=eq.${TEST_INVOICE_ID}&select=id,amount_cents,status`);
    expect(payments).toHaveLength(1);
    expect(payments[0].status).toBe("succeeded");
    expect(payments[0].amount_cents).toBe(TEST_AMOUNT_CENTS);
    testPaymentId = payments[0].id;

    const karmaAfter = await restGet("karma_pools?select=pool_type,balance_cents");
    for (const row of karmaAfter) {
      const before = karmaBefore.find((b) => b.pool_type === row.pool_type)?.balance_cents ?? 0;
      const expectedDelta = EXPECTED_SPLIT[row.pool_type as keyof typeof EXPECTED_SPLIT];
      expect(row.balance_cents).toBe(before + expectedDelta);
    }

    const referrals = await restGet(
      `referrals?referrer_user_id=eq.${referrerId}&referred_user_id=eq.${referredId}&select=id,status`
    );
    expect(referrals).toHaveLength(1);
    expect(referrals[0].status).toBe("converted");

    const commissions = await restGet(`commissions?referral_id=eq.${referrals[0].id}&select=amount_cents,status`);
    expect(commissions).toHaveLength(1);
    expect(commissions[0].amount_cents).toBe(500); // 50% de 999, arrondi
    expect(commissions[0].status).toBe("pending");

    const wallet = await restGet(`wallets?user_id=eq.${referrerId}&select=cash_balance_cents,total_earned_cents`);
    expect(wallet[0].cash_balance_cents).toBe(500);
    expect(wallet[0].total_earned_cents).toBe(500);

    // Bug 2026-07-10 corrigé : l'agrégat wallets DOIT refléter la commission,
    // pas seulement la ligne d'historique wallet_transactions.
    const available = await rpc("wallet_available_cash_cents", { p_user_id: referrerId });
    expect(available).toBe(0); // verrouillé 30j — rien de retirable tout de suite
  });

  // Une seule session/page pour retrait+boutique : chaque test() Playwright
  // ouvre un contexte (cookies) neuf, la session de login ne survivrait pas
  // entre deux test() séparés (cf PATTERNS.md — même piège que e2e-core.spec.ts).
  test("session connectée — retrait refusé (verrou 30j) puis boutique (+3j d'essai)", async ({ page }) => {
    await test.step("login réel", async () => {
      await page.goto(ROUTES.login);
      await page.getByTestId("login-email").fill(REFERRER_EMAIL);
      await page.getByTestId("login-password").fill(REFERRER_PASSWORD);
      await page.getByTestId("login-submit").click();
      await page.waitForURL(new RegExp(ROUTES.dashboard), { timeout: 10_000 });
    });

    await test.step("retrait refusé tant que le solde est verrouillé (30j rétractation)", async () => {
      const withdrawRes = await page.request.post("/api/wallet/withdraw", {
        data: { amountCents: 500, iban: TEST_IBAN },
      });
      expect(withdrawRes.status()).toBe(400);
      const body = await withdrawRes.json();
      expect(body.code).toBe("insufficient_available_cash");

      await page.goto("/wallet");
      await expect(page.getByTestId("wallet-withdraw-open")).toBeDisabled();
    });

    await test.step("boutique — échange points contre +3j d'essai", async () => {
      // Fixture de test : aucun mécanisme de gain de points n'existe encore
      // (P2.E gamification, pas construit) — on crédite directement pour
      // tester le chemin de dépense, qui est le scope de cette passe P3.
      await restPatch(`wallets?user_id=eq.${referrerId}`, { points_balance: 300 });

      const profileBefore = await fetchProfile(referrerId!);
      const trialBefore = new Date(profileBefore.trial_ends_at).getTime();

      await page.goto("/boutique");
      await page.getByTestId("boutique-redeem-trial_3d").click();
      await expect(page.getByTestId("boutique-redeem-success")).toBeVisible({ timeout: 10_000 });

      const wallet = await restGet(`wallets?user_id=eq.${referrerId}&select=points_balance`);
      expect(wallet[0].points_balance).toBe(0);

      const profileAfter = await fetchProfile(referrerId!);
      const trialAfter = new Date(profileAfter.trial_ends_at).getTime();
      const deltaDays = (trialAfter - trialBefore) / (1000 * 60 * 60 * 24);
      expect(deltaDays).toBeCloseTo(3, 1);
    });
  });
});
