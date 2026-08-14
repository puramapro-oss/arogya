/**
 * AROGYA — Stripe gateway (mock-aware)
 * ============================================================================
 * UN SEUL plan AROGYA, deux périodes de facturation (BRIEF.md module 13) :
 *   - Mensuel : 9.99€/mois, -10% le premier mois (coupon `arogya_promo_month1`)
 *   - Annuel  : 79.99€/an  (-33% déjà intégré au prix Stripe, pas de coupon)
 *
 * Essai gratuit 14 jours. Rétractation art. L221-28 3° (waiver implicite par
 * clic, ZÉRO checkbox). Annulation via flow in-app avec offre de rétention
 * (-50% à vie) avant redirection Stripe Portal — cf cancelSubscription().
 *
 * Mode mock :
 *   - MOCK_STRIPE_CONNECT=true OU pas de STRIPE_SECRET_KEY → checkout renvoie
 *     une URL fake `?mock_session=...`, webhook accepte JSON brut sans signature.
 *   - sinon → vraie API Stripe live.
 */
import Stripe from "stripe";

export type BillingPeriod = "monthly" | "annual";

export interface PlanDef {
  period: BillingPeriod;
  label: string;
  priceCents: number;
  promoFirstCents?: number;
  currency: "eur";
  trialDays: number;
  interval: "month" | "year";
  /** stripe Price ID en prod, null en mock. */
  stripePriceId: string | null;
}

export const PLANS: Record<BillingPeriod, PlanDef> = {
  monthly: {
    period: "monthly",
    label: "Mensuel",
    priceCents: 999,
    promoFirstCents: 899, // -10% premier mois (BRIEF §13.3)
    currency: "eur",
    trialDays: 14,
    interval: "month",
    stripePriceId: process.env.STRIPE_PRICE_MONTHLY ?? process.env.STRIPE_PRICE_STANDARD ?? null,
  },
  annual: {
    period: "annual",
    label: "Annuel",
    priceCents: 7999, // -33% vs 9.99×12=119.88€, déjà le prix Stripe live
    currency: "eur",
    trialDays: 14,
    interval: "year",
    stripePriceId: process.env.STRIPE_PRICE_ANNUAL ?? process.env.STRIPE_PRICE_PREMIUM ?? null,
  },
};

const PROMO_COUPON_ID = "arogya_promo_month1";
const RETENTION_COUPON_ID = "arogya_retention_half";

export function isStripeMocked(): boolean {
  if (process.env.MOCK_STRIPE_CONNECT === "true") return true;
  if (!process.env.STRIPE_SECRET_KEY) return true;
  return false;
}

let stripeClient: Stripe | null = null;

export function getStripe(): Stripe {
  if (stripeClient) return stripeClient;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error(
      "[stripe] STRIPE_SECRET_KEY manquante — switch en MOCK_STRIPE_CONNECT=true ou renseigne la clé."
    );
  }
  stripeClient = new Stripe(key, { typescript: true });
  return stripeClient;
}

/**
 * Garantit l'existence du coupon promo -10% premier mois. Idempotent (id fixe,
 * Stripe renvoie l'objet existant si déjà créé — 1 seul appel réseau si déjà là).
 */
async function ensurePromoCoupon(stripe: Stripe): Promise<string> {
  try {
    await stripe.coupons.retrieve(PROMO_COUPON_ID);
  } catch {
    await stripe.coupons.create({
      id: PROMO_COUPON_ID,
      percent_off: 10,
      duration: "once",
      name: "AROGYA -10% premier mois",
    });
  }
  return PROMO_COUPON_ID;
}

/** Coupon de rétention -50% à vie, appliqué uniquement via cancelSubscription() ci-dessous. */
async function ensureRetentionCoupon(stripe: Stripe): Promise<string> {
  try {
    await stripe.coupons.retrieve(RETENTION_COUPON_ID);
  } catch {
    await stripe.coupons.create({
      id: RETENTION_COUPON_ID,
      percent_off: 50,
      duration: "forever",
      name: "AROGYA -50% à vie (fidélité)",
    });
  }
  return RETENTION_COUPON_ID;
}

/**
 * Crée une checkout session Stripe (mode subscription) ou un mock session.
 * Renvoie l'URL où rediriger le client.
 */
export async function createCheckoutSession(opts: {
  userId: string;
  email: string;
  period: BillingPeriod;
  successUrl: string;
  cancelUrl: string;
  referralCode?: string;
  idempotencyKey: string;
}): Promise<{ url: string; sessionId: string; mocked: boolean }> {
  const plan = PLANS[opts.period];
  if (!plan) throw new Error(`Période inconnue : ${opts.period}`);

  if (isStripeMocked()) {
    const fakeSessionId = `cs_mock_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const url = `${opts.successUrl}${opts.successUrl.includes("?") ? "&" : "?"}mock_session=${fakeSessionId}&period=${plan.period}`;
    return { url, sessionId: fakeSessionId, mocked: true };
  }

  if (!plan.stripePriceId) {
    throw new Error(
      `[stripe] Price Stripe manquant pour la période "${plan.period}" en mode prod — renseigne STRIPE_PRICE_${plan.period === "monthly" ? "MONTHLY" : "ANNUAL"}.`
    );
  }

  const stripe = getStripe();
  const discounts =
    plan.period === "monthly" ? [{ coupon: await ensurePromoCoupon(stripe) }] : undefined;

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    payment_method_types: ["card"],
    customer_email: opts.email,
    client_reference_id: opts.userId,
    line_items: [{ price: plan.stripePriceId, quantity: 1 }],
    discounts,
    subscription_data: {
      trial_period_days: plan.trialDays,
      metadata: {
        app_slug: "arogya",
        app: "arogya",
        userId: opts.userId,
        period: plan.period,
        referralCode: opts.referralCode ?? "",
      },
    },
    metadata: {
      app_slug: "arogya",
      app: "arogya",
      userId: opts.userId,
      period: plan.period,
      referralCode: opts.referralCode ?? "",
    },
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
  }, { idempotencyKey: opts.idempotencyKey });

  return {
    url: session.url ?? opts.cancelUrl,
    sessionId: session.id,
    mocked: false,
  };
}

/**
 * Crée un Customer Portal session (gestion moyen de paiement / factures).
 * L'annulation passe par cancelSubscription() ci-dessous (flow in-app avec
 * offre de rétention), pas par le portail — Stripe ne permet pas d'injecter
 * une offre custom dans son écran d'annulation hébergé sans configuration
 * dédiée non vérifiable ici ; on garde donc le contrôle côté app.
 */
export async function createPortalSession(opts: {
  customerId: string;
  returnUrl: string;
}): Promise<{ url: string; mocked: boolean }> {
  if (isStripeMocked()) {
    return { url: opts.returnUrl, mocked: true };
  }
  const stripe = getStripe();
  const session = await stripe.billingPortal.sessions.create({
    customer: opts.customerId,
    return_url: opts.returnUrl,
  });
  return { url: session.url, mocked: false };
}

/**
 * Applique le coupon de rétention -50% à vie sur l'abonnement en cours
 * (déclenché quand l'user accepte l'offre avant d'annuler).
 */
export async function applyRetentionDiscount(
  subscriptionId: string
): Promise<{ applied: boolean; mocked: boolean }> {
  if (isStripeMocked()) return { applied: true, mocked: true };
  const stripe = getStripe();
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const itemId = sub.items.data[0]?.id;
  if (!itemId) return { applied: false, mocked: false };
  const couponId = await ensureRetentionCoupon(stripe);
  await stripe.subscriptions.update(subscriptionId, {
    items: [{ id: itemId, discounts: [{ coupon: couponId }] }],
    proration_behavior: "none",
  });
  return { applied: true, mocked: false };
}

/**
 * Annule l'abonnement — par défaut à la fin de la période payée (garde l'accès
 * jusque-là, cf CGV /pricing). `immediate=true` coupe tout de suite (rare, ex:
 * demande RGPD).
 */
export async function cancelSubscription(
  subscriptionId: string,
  opts: { immediate?: boolean } = {}
): Promise<{ mocked: boolean }> {
  if (isStripeMocked()) return { mocked: true };
  const stripe = getStripe();
  if (opts.immediate) {
    await stripe.subscriptions.cancel(subscriptionId);
  } else {
    await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: true });
  }
  return { mocked: false };
}

/** Annule une annulation programmée (l'user change d'avis avant la fin de période). */
export async function reactivateSubscription(subscriptionId: string): Promise<{ mocked: boolean }> {
  if (isStripeMocked()) return { mocked: true };
  const stripe = getStripe();
  await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: false });
  return { mocked: false };
}
