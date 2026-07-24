// Edge function : stripe-webhook
// Routes by metadata.app: "bimba" → bimba schema; "sara" → sara schema; "arogya" → arogya schema; else → purama_origin schema.
// BIMBA events: checkout.session.completed, customer.subscription.updated/deleted
// SARA events: checkout.session.completed, customer.subscription.deleted, invoice.payment_failed
// AROGYA events: customer.subscription.created/updated/deleted, invoice.paid, invoice.payment_failed
//   (checkout.session.completed is a no-op for AROGYA — state comes from subscription_data.metadata,
//   set at checkout time, which Stripe copies onto the created Subscription object)
// PURAMA_ORIGIN events: all original logic (primes_paliers, invoice, connect)
//
// AROGYA onboarding note (2026-07-09) : ce compte Stripe live plafonne à 16
// webhook endpoints. Plutôt que de demander un 17e slot (refusé par Stripe),
// AROGYA a été ajoutée comme 4e tenant de ce routeur partagé déjà existant
// (créé pour BIMBA/SARA/PURAMA_ORIGIN). Zéro nouveau webhook Stripe créé —
// les events sont déjà tous activés sur l'endpoint existant. Toute nouvelle
// app Purama qui a besoin d'un webhook Stripe doit suivre ce même pattern au
// lieu de demander un nouveau slot. Détails complets : task_plan.md (AROGYA repo, section B2).

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@17.6.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const STRIPE_SECRET = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const WEBHOOK_SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";
const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const stripe = new Stripe(STRIPE_SECRET, {
  apiVersion: "2025-01-27.acacia" as never,
  httpClient: Stripe.createFetchHttpClient(),
});

const sbAdmin = createClient(SB_URL, SB_SERVICE, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// ─── BIMBA helpers ─────────────────────────────────────────────────────────

function bimbaStatus(stripeStatus: string): "trial" | "active" | "expired" {
  if (stripeStatus === "trialing") return "trial";
  if (stripeStatus === "active") return "active";
  return "expired";
}

async function bimbaUpdateStatus(userId: string, status: "trial" | "active" | "expired") {
  await sbAdmin
    .schema("bimba")
    .from("profiles")
    .update({ subscription_status: status })
    .eq("user_id", userId);
}

// ─── SARA helpers ──────────────────────────────────────────────────────────

async function saraSetPremium(userId: string, customerId: string) {
  await sbAdmin
    .schema("sara")
    .from("profiles")
    .update({ plan: "premium", subscription_status: "active", stripe_customer_id: customerId })
    .eq("id", userId);
}

async function saraSetFree(userId: string) {
  await sbAdmin
    .schema("sara")
    .from("profiles")
    .update({ plan: "free", subscription_status: "inactive" })
    .eq("id", userId);
}

async function saraFindUserByCustomer(customerId: string): Promise<string | null> {
  const { data } = await sbAdmin
    .schema("sara")
    .from("profiles")
    .select("id")
    .eq("stripe_customer_id", customerId)
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

// ─── PURAMA_ORIGIN helpers ─────────────────────────────────────────────────

const PRIME_SCHEDULE_PHASE_1 = [
  { palier: 1, amount: 25, month: 1 },
  { palier: 2, amount: 25, month: 2 },
  { palier: 3, amount: 50, month: 3 },
];

async function findUserByCustomer(customerId: string): Promise<string | null> {
  const { data } = await sbAdmin
    .schema("purama_origin")
    .from("stripe_subscriptions_v2")
    .select("user_id")
    .eq("stripe_customer_id", customerId)
    .limit(1)
    .maybeSingle();
  return data?.user_id ?? null;
}

async function markInvoicePaid(subId: string, paidAt: string) {
  await sbAdmin
    .schema("purama_origin")
    .from("stripe_subscriptions_v2")
    .update({
      last_invoice_paid_at: paidAt,
      months_paid_count: (undefined as unknown as number),
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_subscription_id", subId);

  await sbAdmin.rpc("increment_months_paid", { sub_id: subId }).catch(() => {
    return sbAdmin
      .schema("purama_origin")
      .from("stripe_subscriptions_v2")
      .select("months_paid_count")
      .eq("stripe_subscription_id", subId)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return;
        return sbAdmin
          .schema("purama_origin")
          .from("stripe_subscriptions_v2")
          .update({ months_paid_count: (data.months_paid_count ?? 0) + 1 })
          .eq("stripe_subscription_id", subId);
      });
  });
}

async function unlockNextPalier(userId: string) {
  const { data: sub } = await sbAdmin
    .schema("purama_origin")
    .from("stripe_subscriptions_v2")
    .select("months_paid_count")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const monthsPaid = sub?.months_paid_count ?? 0;
  if (monthsPaid === 0) return;

  const match = PRIME_SCHEDULE_PHASE_1.find((p) => p.month === monthsPaid);
  if (!match) return;

  await sbAdmin
    .schema("purama_origin")
    .from("primes_paliers")
    .upsert(
      {
        user_id: userId,
        app_slug: "purama_origin",
        palier: match.palier,
        amount_eur: match.amount,
        subscription_month_required: match.month,
        subscription_paid: true,
        suspended: false,
        suspended_reason: null,
      },
      { onConflict: "user_id,app_slug,palier" }
    );
}

async function suspendPalierOfCurrentMonth(userId: string, reason: string) {
  const { data: sub } = await sbAdmin
    .schema("purama_origin")
    .from("stripe_subscriptions_v2")
    .select("months_paid_count")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const currentMonth = (sub?.months_paid_count ?? 0) + 1;
  const match = PRIME_SCHEDULE_PHASE_1.find((p) => p.month === currentMonth);
  if (!match) return;

  await sbAdmin
    .schema("purama_origin")
    .from("primes_paliers")
    .upsert(
      {
        user_id: userId,
        app_slug: "purama_origin",
        palier: match.palier,
        amount_eur: match.amount,
        subscription_month_required: match.month,
        subscription_paid: false,
        suspended: true,
        suspended_reason: reason,
      },
      { onConflict: "user_id,app_slug,palier" }
    );
}

async function reverseLastTransfer(userId: string, amount: number, reason: string) {
  await sbAdmin
    .schema("purama_origin")
    .from("primes_ledger")
    .insert({
      user_id: userId,
      app_slug: "purama_origin",
      amount_eur: amount,
      direction: "reversal",
      funding_source: "sasu_cpa",
      note: reason,
    });
}

// ─── AROGYA helpers ────────────────────────────────────────────────────────
// AROGYA n'a pas de webhook Stripe dédié (quota 16/16). Toute la logique
// métier normalement en src/app/api/stripe/webhook/route.ts (repo AROGYA)
// est répliquée ici, gatée par metadata.app === "arogya". Garder synchro
// avec le repo AROGYA si cette logique change (cf task_plan.md → B2).

interface ArogyaInvoiceMeta {
  app?: string;
  userId?: string;
  referralCode?: string;
}

function readArogyaInvoiceMetadata(invoice: Stripe.Invoice): ArogyaInvoiceMeta {
  const direct = (invoice.metadata ?? {}) as Record<string, string>;
  if (direct.app === "arogya") {
    return { app: direct.app, userId: direct.userId, referralCode: direct.referralCode };
  }
  // Stripe API ≥ 2024-09 copie les metadata de la subscription sur
  // invoice.subscription_details.metadata ; antérieur via lines.data[*].metadata.
  const inv = invoice as unknown as {
    subscription_details?: { metadata?: Record<string, string> };
    lines?: { data?: Array<{ metadata?: Record<string, string> }> };
  };
  const subMeta = inv.subscription_details?.metadata ?? inv.lines?.data?.[0]?.metadata ?? {};
  if (subMeta.app === "arogya") {
    return { app: subMeta.app, userId: subMeta.userId, referralCode: subMeta.referralCode };
  }
  return {};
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

/** Idempotence par event.id, scopée arogya.stripe_events (même contrat que le repo AROGYA). */
async function arogyaProcessOnce(event: Stripe.Event, fn: () => Promise<void>) {
  const { data: existing } = await sbAdmin
    .schema("arogya")
    .from("stripe_events")
    .select("event_id")
    .eq("event_id", event.id)
    .maybeSingle();
  if (existing) {
    console.log("[stripe-webhook][arogya] idempotent skip:", event.id);
    return;
  }
  let status = "processed";
  try {
    await fn();
  } catch (err) {
    status = "failed";
    throw err;
  } finally {
    await sbAdmin
      .schema("arogya")
      .from("stripe_events")
      .insert({ event_id: event.id, event_type: event.type, payload: event, status });
  }
}

async function arogyaUpsertSubscription(sub: Stripe.Subscription) {
  const userId = sub.metadata?.userId;
  if (!userId) return;
  const period = (sub.metadata?.period as "monthly" | "annual" | undefined) ?? "monthly";

  await sbAdmin
    .schema("arogya")
    .from("subscriptions")
    .upsert(
      {
        user_id: userId,
        stripe_subscription_id: sub.id,
        stripe_customer_id: String(sub.customer),
        plan: period,
        status: sub.status,
        trial_end: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
        current_period_start: new Date(sub.current_period_start * 1000).toISOString(),
        current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
        cancel_at_period_end: sub.cancel_at_period_end ?? false,
        canceled_at: sub.canceled_at ? new Date(sub.canceled_at * 1000).toISOString() : null,
      },
      { onConflict: "stripe_subscription_id" }
    );

  if (sub.status === "active" || sub.status === "trialing") {
    await sbAdmin
      .schema("arogya")
      .from("profiles")
      .update({ plan: period, stripe_customer_id: String(sub.customer) })
      .eq("id", userId);
  }
  console.log("[stripe-webhook][arogya] subscription upsert:", sub.id, sub.status);
}

async function arogyaHandleSubscriptionDeleted(sub: Stripe.Subscription) {
  const userId = sub.metadata?.userId;
  if (!userId) return;

  await sbAdmin
    .schema("arogya")
    .from("subscriptions")
    .update({ status: "canceled", canceled_at: new Date().toISOString(), cancel_at_period_end: false })
    .eq("stripe_subscription_id", sub.id);

  await sbAdmin.schema("arogya").from("profiles").update({ plan: "free" }).eq("id", userId);
  console.log("[stripe-webhook][arogya] subscription deleted:", sub.id);
}

/** Split KARMA 50/10/40 (CLAUDE.md §35.1) — port de src/lib/karma.ts splitRevenue(). */
async function arogyaSplitRevenue(amountCents: number, paymentId: string) {
  const { data: existing } = await sbAdmin
    .schema("arogya")
    .from("pool_transactions")
    .select("id")
    .eq("ref_payment_id", paymentId)
    .eq("reason", "ca_split")
    .maybeSingle();
  if (existing) return;

  const usersCents = Math.floor(amountCents * 0.5);
  const assoCents = Math.floor(amountCents * 0.1);
  const sasuCents = amountCents - usersCents - assoCents;
  const now = new Date().toISOString();

  const rows = [
    { pool_type: "users", amount_cents: usersCents },
    { pool_type: "asso", amount_cents: assoCents },
    { pool_type: "sasu", amount_cents: sasuCents },
  ].map((r) => ({
    ...r,
    direction: "in",
    reason: "ca_split",
    ref_payment_id: paymentId,
    source_label: "stripe_invoice_paid",
    created_at: now,
  }));

  const { error: txErr } = await sbAdmin.schema("arogya").from("pool_transactions").insert(rows);
  if (txErr) throw new Error(`[arogya][karma] insert pool_transactions: ${txErr.message}`);

  for (const r of rows) {
    const { error: poolErr } = await sbAdmin
      .schema("arogya")
      .rpc("karma_credit_pool", { p_pool_type: r.pool_type, p_amount_cents: r.amount_cents });
    if (poolErr) {
      console.error("[stripe-webhook][arogya] karma_credit_pool RPC failed:", poolErr.message);
    }
  }
}

async function arogyaMaybeCreateReferralCommission(newUserId: string, amountCents: number, referralCode: string) {
  const { data: referrer } = await sbAdmin
    .schema("arogya")
    .from("profiles")
    .select("id")
    .eq("referral_code", referralCode)
    .maybeSingle();
  if (!referrer || referrer.id === newUserId) return;

  const { data: refRow } = await sbAdmin
    .schema("arogya")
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

  const { data: existingCommission } = await sbAdmin
    .schema("arogya")
    .from("commissions")
    .select("id")
    .eq("referral_id", refRow.id)
    .eq("type", "subscription_first")
    .maybeSingle();
  if (existingCommission) return;

  const commissionCents = Math.round(amountCents * 0.5);
  await sbAdmin.schema("arogya").from("commissions").insert({
    referral_id: refRow.id,
    user_id: referrer.id,
    amount_cents: commissionCents,
    currency: "eur",
    type: "subscription_first",
    status: "pending",
  });

  // Crédit wallet immédiat (visible), retrait verrouillé 30j (rétractation
  // art. L221-28 3°) — RPC atomique migration 004 (met à jour l'agrégat
  // wallets.cash_balance_cents ET insère l'historique ; un insert direct dans
  // wallet_transactions comme avant ne touchait jamais l'agrégat, bug 2026-07-10,
  // même fix que le handler local src/app/api/stripe/webhook/route.ts).
  await sbAdmin.schema("arogya").rpc("wallet_credit_cash", {
    p_user_id: referrer.id,
    p_amount_cents: commissionCents,
    p_reason: "referral_first_payment",
    p_locked_until: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
  });
}

async function arogyaHandleInvoicePaid(invoice: Stripe.Invoice, meta: ArogyaInvoiceMeta) {
  const userId = meta.userId;
  if (!userId) return;

  const amountCents = invoice.amount_paid ?? 0;
  if (amountCents <= 0) return;

  const { data: payment } = await sbAdmin
    .schema("arogya")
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
  if (!payment) return;

  const issued = new Date();
  const invoiceNumber = `FA-${issued.getFullYear()}-${String(Date.now()).slice(-6)}`;
  await sbAdmin.schema("arogya").from("invoices").insert({
    payment_id: payment.id,
    invoice_number: invoiceNumber,
    issued_at: issued.toISOString(),
    legal_mention: "TVA non applicable, art. 293B du CGI",
  });

  try {
    await arogyaSplitRevenue(amountCents, payment.id as string);
  } catch (err) {
    console.error("[stripe-webhook][arogya] karma split failed:", err instanceof Error ? err.message : err);
  }

  if (meta.referralCode) {
    await arogyaMaybeCreateReferralCommission(userId, amountCents, meta.referralCode);
  }
  console.log("[stripe-webhook][arogya] invoice paid:", invoice.id, amountCents);
}

async function arogyaHandleInvoiceFailed(invoice: Stripe.Invoice, meta: ArogyaInvoiceMeta) {
  const userId = meta.userId;
  if (!userId) return;
  await sbAdmin.schema("arogya").from("payments").insert({
    user_id: userId,
    amount_cents: invoice.amount_due ?? 0,
    currency: invoice.currency ?? "eur",
    status: "failed",
    stripe_invoice_id: invoice.id,
  });
  console.log("[stripe-webhook][arogya] invoice failed:", invoice.id);
}

// ─── Handler ───────────────────────────────────────────────────────────────

serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("method_not_allowed", { status: 405 });
  }

  const sig = req.headers.get("stripe-signature") ?? "";
  const body = await req.text();

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, sig, WEBHOOK_SECRET);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    console.error("[stripe-webhook] signature invalid:", msg);
    return new Response(`signature_invalid: ${msg}`, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object as Stripe.Checkout.Session;

        // BIMBA branch
        if (s.metadata?.app === "bimba") {
          if (s.client_reference_id) {
            await bimbaUpdateStatus(s.client_reference_id, "trial");
            console.log("[stripe-webhook] bimba checkout → trial:", s.client_reference_id);
          }
          break;
        }

        // SARA branch
        if (s.metadata?.app === "sara") {
          if (s.client_reference_id && s.customer) {
            await saraSetPremium(s.client_reference_id, String(s.customer));
            console.log("[stripe-webhook] sara checkout → premium:", s.client_reference_id);
          }
          break;
        }

        // AROGYA branch — no-op ici : l'état arrive via customer.subscription.created
        // (subscription_data.metadata). Ce garde empêche surtout la session de tomber
        // dans la branche PURAMA_ORIGIN ci-dessous, qui écrirait par erreur dans
        // purama_origin.stripe_subscriptions_v2 (customer/subscription/client_reference_id
        // sont aussi posés côté AROGYA, donc les conditions ci-dessous matcheraient).
        if (s.metadata?.app === "arogya") break;

        // PURAMA_ORIGIN branch
        if (!s.customer || !s.subscription || !s.client_reference_id) break;
        const userId = s.client_reference_id;
        const plan = (s.metadata?.plan as string) ?? "starter";
        const subId = String(s.subscription);
        await sbAdmin
          .schema("purama_origin")
          .from("stripe_subscriptions_v2")
          .upsert(
            {
              user_id: userId,
              stripe_subscription_id: subId,
              stripe_customer_id: String(s.customer),
              plan,
              status: "active",
              months_paid_count: 0,
            },
            { onConflict: "stripe_subscription_id" }
          );
        break;
      }

      case "customer.subscription.created": {
        const sub = event.data.object as Stripe.Subscription;
        // Seul AROGYA a besoin de cet événement aujourd'hui — BIMBA/SARA/
        // PURAMA_ORIGIN initialisent leur état via checkout.session.completed
        // (comportement inchangé : ce case n'existait pas avant, donc
        // customer.subscription.created tombait dans le `default: break`).
        if (sub.metadata?.app === "arogya") {
          await arogyaProcessOnce(event, () => arogyaUpsertSubscription(sub));
        }
        break;
      }

      case "invoice.paid": {
        const inv = event.data.object as Stripe.Invoice;

        // AROGYA branch
        const arogyaMetaPaid = readArogyaInvoiceMetadata(inv);
        if (arogyaMetaPaid.app === "arogya") {
          await arogyaProcessOnce(event, () => arogyaHandleInvoicePaid(inv, arogyaMetaPaid));
          break;
        }

        const subId = inv.subscription as string | null;
        if (!subId) break;
        const userId = await findUserByCustomer(String(inv.customer));
        if (!userId) break;
        const paidAt = new Date((inv.status_transitions?.paid_at ?? Date.now() / 1000) * 1000).toISOString();
        await markInvoicePaid(subId, paidAt);
        await unlockNextPalier(userId);
        break;
      }

      case "invoice.payment_failed": {
        const inv = event.data.object as Stripe.Invoice;
        const customerId = String(inv.customer);

        // AROGYA branch
        const arogyaMetaFailed = readArogyaInvoiceMetadata(inv);
        if (arogyaMetaFailed.app === "arogya") {
          await arogyaProcessOnce(event, () => arogyaHandleInvoiceFailed(inv, arogyaMetaFailed));
          break;
        }

        // SARA branch
        const saraUserId = await saraFindUserByCustomer(customerId);
        if (saraUserId) {
          await saraSetFree(saraUserId);
          console.log("[stripe-webhook] sara invoice.payment_failed → free:", saraUserId);
          break;
        }

        // PURAMA_ORIGIN branch
        const originUserId = await findUserByCustomer(customerId);
        if (!originUserId) break;
        await suspendPalierOfCurrentMonth(originUserId, "invoice_payment_failed");
        break;
      }

      case "charge.refunded": {
        const ch = event.data.object as Stripe.Charge;
        const userId = await findUserByCustomer(String(ch.customer));
        if (!userId) break;
        await reverseLastTransfer(userId, (ch.amount_refunded ?? 0) / 100, "charge_refunded");
        break;
      }

      case "account.updated": {
        const acc = event.data.object as Stripe.Account;
        await sbAdmin
          .schema("purama_origin")
          .from("connect_accounts")
          .update({
            onboarding_complete: acc.details_submitted ?? false,
            charges_enabled: acc.charges_enabled ?? false,
            payouts_enabled: acc.payouts_enabled ?? false,
            details_submitted: acc.details_submitted ?? false,
            updated_at: new Date().toISOString(),
          })
          .eq("stripe_account_id", acc.id);
        break;
      }

      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;

        // AROGYA branch
        if (sub.metadata?.app === "arogya") {
          await arogyaProcessOnce(event, () =>
            event.type === "customer.subscription.deleted"
              ? arogyaHandleSubscriptionDeleted(sub)
              : arogyaUpsertSubscription(sub)
          );
          break;
        }

        // BIMBA branch
        if (sub.metadata?.app === "bimba") {
          const userId = sub.metadata?.user_id;
          if (userId) {
            const status = bimbaStatus(sub.status);
            await bimbaUpdateStatus(userId, status);
            console.log("[stripe-webhook] bimba sub →", status, ":", userId);
          }
          break;
        }

        // SARA branch
        if (sub.metadata?.app === "sara") {
          const userId = sub.metadata?.user_id;
          if (userId) {
            const isCanceled = event.type === "customer.subscription.deleted" || sub.status === "canceled";
            if (isCanceled) {
              await saraSetFree(userId);
              console.log("[stripe-webhook] sara sub.deleted → free:", userId);
            }
          }
          break;
        }

        // PURAMA_ORIGIN branch
        await sbAdmin
          .schema("purama_origin")
          .from("stripe_subscriptions_v2")
          .update({
            status: sub.status,
            cancel_at_period_end: sub.cancel_at_period_end ?? false,
            current_period_end: sub.current_period_end
              ? new Date(sub.current_period_end * 1000).toISOString()
              : null,
            updated_at: new Date().toISOString(),
          })
          .eq("stripe_subscription_id", sub.id);
        break;
      }

      default:
        break;
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    console.error(`[stripe-webhook] handler_error (${event.type}):`, msg);
    return new Response(JSON.stringify({ error: "handler_error", detail: msg }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
