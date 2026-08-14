/**
 * POST /api/stripe/checkout
 *   Body: { period: 'monthly' | 'annual' }
 *   Crée une checkout session (mock ou réelle) et renvoie l'URL.
 *   Lit le cookie de parrainage `arogya_ref` pour propager au webhook.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { cookies } from "next/headers";
import { getSupabaseServer } from "@/lib/supabase-server";
import { createCheckoutSession, isStripeMocked } from "@/lib/stripe";
import { checkRateLimit } from "@/lib/rate-limit";

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const schema = z.object({
  period: z.enum(["monthly", "annual"]),
  returnUrl: z.string().url().optional(),
  idempotencyKey: z.string().regex(uuidRegex, "Clé invalide"),
});

export async function POST(req: NextRequest) {
  const supabase = await getSupabaseServer(req);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const rate = await checkRateLimit(`stripe-checkout:${user.id}`);
  if (!rate.success) {
    return NextResponse.json({ error: "Trop de demandes, réessaie dans une minute." }, { status: 429 });
  }

  const json = await req.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Période invalide." }, { status: 400 });
  }

  const cookieStore = await cookies();
  const referralCode = cookieStore.get("arogya_ref")?.value;

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ?? new URL(req.url).origin;
  const successUrl = parsed.data.returnUrl ?? `${baseUrl}/parametres/abonnement?status=success`;
  const cancelUrl = `${baseUrl}/pricing?status=cancelled`;

  try {
    const session = await createCheckoutSession({
      userId: user.id,
      email: user.email ?? "",
      period: parsed.data.period,
      successUrl,
      cancelUrl,
      referralCode,
      idempotencyKey: parsed.data.idempotencyKey,
    });

    // En mock-mode, on simule le succès immédiatement côté DB pour offrir
    // un parcours testable sans Stripe live.
    if (session.mocked) {
      const trialEnd = new Date(Date.now() + 14 * 24 * 3600 * 1000);
      const periodEnd = new Date(
        Date.now() + (parsed.data.period === "annual" ? 379 : 44) * 24 * 3600 * 1000
      );
      await supabase.from("subscriptions").upsert(
        {
          user_id: user.id,
          stripe_subscription_id: session.sessionId,
          stripe_customer_id: `cus_mock_${user.id.slice(0, 8)}`,
          plan: parsed.data.period,
          status: "trialing",
          trial_end: trialEnd.toISOString(),
          current_period_start: new Date().toISOString(),
          current_period_end: periodEnd.toISOString(),
          cancel_at_period_end: false,
        },
        { onConflict: "user_id" }
      );
      await supabase
        .from("profiles")
        .update({
          plan: parsed.data.period,
          stripe_customer_id: `cus_mock_${user.id.slice(0, 8)}`,
        })
        .eq("id", user.id);
    }

    return NextResponse.json({
      url: session.url,
      sessionId: session.sessionId,
      mocked: session.mocked || isStripeMocked(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Création de la session impossible.",
        debug: error instanceof Error ? error.message : "unknown",
      },
      { status: 500 }
    );
  }
}
