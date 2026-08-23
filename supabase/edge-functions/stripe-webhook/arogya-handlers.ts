import { Stripe, sbAdmin } from "./shared.ts";

export interface ArogyaInvoiceMeta {
  app?: string;
  userId?: string;
  referralCode?: string;
}

export function readArogyaInvoiceMetadata(invoice: Stripe.Invoice): ArogyaInvoiceMeta {
  const direct = (invoice.metadata ?? {}) as Record<string, string>;
  if (direct.app === "arogya") {
    return { app: direct.app, userId: direct.userId, referralCode: direct.referralCode };
  }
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

export function readPaymentIntentId(invoice: Stripe.Invoice): string | null {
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

export async function arogyaProcessOnce(event: Stripe.Event, fn: () => Promise<void>) {
  const { data: existing } = await sbAdmin
    .schema("arogya")
    .from("stripe_events")
    .select("event_id")
    .eq("event_id", event.id)
    .maybeSingle();
  if (existing) {
    console.error("[stripe-webhook][arogya] idempotent skip:", event.id);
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

export async function arogyaUpsertSubscription(sub: Stripe.Subscription) {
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
  console.error("[stripe-webhook][arogya] subscription upsert:", sub.id, sub.status);
}

export async function arogyaHandleSubscriptionDeleted(sub: Stripe.Subscription) {
  const userId = sub.metadata?.userId;
  if (!userId) return;

  await sbAdmin
    .schema("arogya")
    .from("subscriptions")
    .update({ status: "canceled", canceled_at: new Date().toISOString(), cancel_at_period_end: false })
    .eq("stripe_subscription_id", sub.id);

  await sbAdmin.schema("arogya").from("profiles").update({ plan: "free" }).eq("id", userId);
  console.error("[stripe-webhook][arogya] subscription deleted:", sub.id);
}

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

  await sbAdmin.schema("arogya").rpc("wallet_credit_cash", {
    p_user_id: referrer.id,
    p_amount_cents: commissionCents,
    p_reason: "referral_first_payment",
    p_locked_until: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
  });
}

export async function arogyaHandleInvoicePaid(invoice: Stripe.Invoice, meta: ArogyaInvoiceMeta) {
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
  console.error("[stripe-webhook][arogya] invoice paid:", invoice.id, amountCents);
}

export async function arogyaHandleInvoiceFailed(invoice: Stripe.Invoice, meta: ArogyaInvoiceMeta) {
  const userId = meta.userId;
  if (!userId) return;
  await sbAdmin.schema("arogya").from("payments").insert({
    user_id: userId,
    amount_cents: invoice.amount_due ?? 0,
    currency: invoice.currency ?? "eur",
    status: "failed",
    stripe_invoice_id: invoice.id,
  });
  console.error("[stripe-webhook][arogya] invoice failed:", invoice.id);
}
