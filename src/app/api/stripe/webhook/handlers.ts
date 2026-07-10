/**
 * Handlers par type d'event Stripe pour /api/stripe/webhook (route.ts garde
 * seulement signature+idempotence+dispatch). Extrait en fichier séparé —
 * route.ts dépassait 300 lignes (cf audit qa-agent P6, CLAUDE.md §1).
 */
import { getSupabaseServiceClient } from "@/lib/supabase-server";
import { PLANS, type BillingPeriod } from "@/lib/stripe";
import { splitRevenue } from "@/lib/karma";
import type Stripe from "stripe";

export interface SubscriptionEvent {
  id: string;
  customer: string;
  status: Stripe.Subscription.Status;
  current_period_start: number;
  current_period_end: number;
  trial_end: number | null;
  cancel_at_period_end: boolean;
  canceled_at: number | null;
  metadata: { userId?: string; period?: string; referralCode?: string };
  items: { data: Array<{ price: { id: string } }> };
}

export async function handleSubscriptionEvent(
  service: ReturnType<typeof getSupabaseServiceClient>,
  sub: SubscriptionEvent
) {
  const userId = sub.metadata?.userId;
  if (!userId) return;
  const periodFromPrice = inferPeriodFromPriceId(sub.items?.data?.[0]?.price?.id);
  const period: BillingPeriod = (sub.metadata?.period as BillingPeriod | undefined) ?? periodFromPrice ?? "monthly";

  await service.from("subscriptions").upsert(
    {
      user_id: userId,
      stripe_subscription_id: sub.id,
      stripe_customer_id: sub.customer,
      plan: period,
      status: sub.status,
      trial_end: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
      current_period_start: new Date(sub.current_period_start * 1000).toISOString(),
      current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
      cancel_at_period_end: sub.cancel_at_period_end,
      canceled_at: sub.canceled_at ? new Date(sub.canceled_at * 1000).toISOString() : null,
    },
    { onConflict: "stripe_subscription_id" }
  );

  if (sub.status === "active" || sub.status === "trialing") {
    await service.from("profiles").update({ plan: period, stripe_customer_id: sub.customer }).eq("id", userId);
  }
}

export async function handleSubscriptionDeleted(
  service: ReturnType<typeof getSupabaseServiceClient>,
  sub: SubscriptionEvent
) {
  const userId = sub.metadata?.userId;
  if (!userId) return;
  await service
    .from("subscriptions")
    .update({
      status: "canceled",
      canceled_at: new Date().toISOString(),
      cancel_at_period_end: false,
    })
    .eq("stripe_subscription_id", sub.id);

  await service.from("profiles").update({ plan: "free" }).eq("id", userId);
}

export async function handleInvoicePayment(
  service: ReturnType<typeof getSupabaseServiceClient>,
  invoice: Stripe.Invoice
) {
  const meta = readInvoiceMetadata(invoice);
  const userId = meta.userId;
  if (!userId) return;

  const amountCents = invoice.amount_paid ?? 0;
  if (amountCents <= 0) return;

  const { data: payment } = await service
    .from("payments")
    .insert({
      user_id: userId,
      amount_cents: amountCents,
      currency: invoice.currency ?? "eur",
      status: "succeeded",
      stripe_invoice_id: invoice.id ?? null,
      stripe_payment_intent_id: readPaymentIntentId(invoice),
    })
    .select("id")
    .single();

  if (payment) {
    const issued = new Date();
    const invoiceNumber = `FA-${issued.getFullYear()}-${String(Date.now()).slice(-6)}`;
    await service.from("invoices").insert({
      payment_id: payment.id,
      invoice_number: invoiceNumber,
      issued_at: issued.toISOString(),
      legal_mention: "TVA non applicable, art. 293B du CGI",
    });
  }

  // KARMA split 50/10/40 (CLAUDE.md §35.1) — appliqué sur chaque paiement réussi
  if (payment) {
    try {
      await splitRevenue(service, {
        amountCents,
        paymentId: payment.id as string,
        sourceLabel: "stripe_invoice_payment_succeeded",
      });
    } catch (err) {
      console.error("[karma] split failed:", err);
      // On ne bloque pas le webhook si KARMA échoue — log + Sentry côté app
    }
  }

  // Commission parrainage : 50 % du premier paiement (V4)
  const referralCode = meta.referralCode;
  if (referralCode) {
    await maybeCreateReferralCommission(service, userId, amountCents, referralCode);
  }
}

function readInvoiceMetadata(invoice: Stripe.Invoice): {
  userId?: string;
  referralCode?: string;
} {
  const direct = (invoice.metadata ?? {}) as Record<string, string>;
  const fromInvoice = { userId: direct.userId, referralCode: direct.referralCode };
  if (fromInvoice.userId) return fromInvoice;
  // Stripe API ≥ 2024-09 expose `subscription_details.metadata` ; antérieur via `lines.data[*].metadata`
  const inv = invoice as unknown as {
    subscription_details?: { metadata?: Record<string, string> };
    lines?: { data?: Array<{ metadata?: Record<string, string> }> };
  };
  const subMeta = inv.subscription_details?.metadata ?? inv.lines?.data?.[0]?.metadata ?? {};
  return {
    userId: subMeta.userId,
    referralCode: subMeta.referralCode ?? fromInvoice.referralCode,
  };
}

function readPaymentIntentId(invoice: Stripe.Invoice): string | null {
  const inv = invoice as unknown as {
    payment_intent?: string | { id?: string } | null;
    payments?: { data?: Array<{ payment_intent?: string | { id?: string } | null }> };
  };
  const direct = inv.payment_intent;
  if (typeof direct === "string") return direct;
  if (direct && typeof direct === "object" && typeof direct.id === "string") return direct.id;
  const fromList = inv.payments?.data?.[0]?.payment_intent;
  if (typeof fromList === "string") return fromList;
  if (fromList && typeof fromList === "object" && typeof fromList.id === "string") return fromList.id;
  return null;
}

export async function handleInvoiceFailed(
  service: ReturnType<typeof getSupabaseServiceClient>,
  invoice: Stripe.Invoice
) {
  // Bug 2026-07-09 : invoice.metadata n'est jamais peuplé par Stripe depuis les metadata
  // de subscription — seul invoice.subscription_details.metadata (ou lines[0].metadata en
  // API antérieure) l'est. readInvoiceMetadata() gère déjà ce fallback (utilisé par
  // handleInvoicePayment ci-dessus) ; handleInvoiceFailed ne l'utilisait pas → userId
  // toujours undefined en prod, payment "failed" jamais enregistré.
  const userId = readInvoiceMetadata(invoice).userId;
  if (!userId) return;
  await service.from("payments").insert({
    user_id: userId,
    amount_cents: invoice.amount_due ?? 0,
    currency: invoice.currency ?? "eur",
    status: "failed",
    stripe_invoice_id: invoice.id,
  });
}

async function maybeCreateReferralCommission(
  service: ReturnType<typeof getSupabaseServiceClient>,
  newUserId: string,
  amountCents: number,
  referralCode: string
) {
  const { data: referrer } = await service
    .from("profiles")
    .select("id")
    .eq("referral_code", referralCode)
    .maybeSingle();
  if (!referrer || referrer.id === newUserId) return;

  // Crée la relation referrals si inexistante
  const { data: refRow } = await service
    .from("referrals")
    .upsert(
      {
        referrer_user_id: referrer.id,
        referred_user_id: newUserId,
        status: "converted",
        converted_at: new Date().toISOString(),
        level: 1,
      },
      { onConflict: "referrer_user_id,referred_user_id" }
    )
    .select("id")
    .single();
  if (!refRow) return;

  // Évite la double commission sur le même referral_id
  const { data: existing } = await service
    .from("commissions")
    .select("id")
    .eq("referral_id", refRow.id)
    .eq("type", "subscription_first")
    .maybeSingle();
  if (existing) return;

  const commissionCents = Math.round(amountCents * 0.5);
  await service.from("commissions").insert({
    referral_id: refRow.id,
    user_id: referrer.id,
    amount_cents: commissionCents,
    currency: "eur",
    type: "subscription_first",
    status: "pending",
  });

  // Crédit wallet immédiat (visible), retrait verrouillé 30j (rétractation
  // art. L221-28 3°) — RPC atomique migration 004, met à jour l'agrégat
  // wallets.cash_balance_cents ET insère la ligne d'historique (bug 2026-07-10 :
  // un insert direct dans wallet_transactions ne touchait jamais l'agrégat).
  await service.rpc("wallet_credit_cash", {
    p_user_id: referrer.id,
    p_amount_cents: commissionCents,
    p_reason: "referral_first_payment",
    p_locked_until: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
  });
}

function inferPeriodFromPriceId(priceId: string | undefined): BillingPeriod | undefined {
  if (!priceId) return undefined;
  for (const plan of Object.values(PLANS)) {
    if (plan.stripePriceId === priceId) return plan.period;
  }
  return undefined;
}
