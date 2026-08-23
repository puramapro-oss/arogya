import { sbAdmin } from "./shared.ts";

const PRIME_SCHEDULE_PHASE_1 = [
  { palier: 1, amount: 25, month: 1 },
  { palier: 2, amount: 25, month: 2 },
  { palier: 3, amount: 50, month: 3 },
];

export async function findUserByCustomer(customerId: string): Promise<string | null> {
  const { data } = await sbAdmin
    .schema("purama_origin")
    .from("stripe_subscriptions_v2")
    .select("user_id")
    .eq("stripe_customer_id", customerId)
    .limit(1)
    .maybeSingle();
  return data?.user_id ?? null;
}

export async function markInvoicePaid(subId: string, paidAt: string) {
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

export async function unlockNextPalier(userId: string) {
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

export async function suspendPalierOfCurrentMonth(userId: string, reason: string) {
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

export async function reverseLastTransfer(userId: string, amount: number, reason: string) {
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
