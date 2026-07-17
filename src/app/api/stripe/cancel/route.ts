/**
 * POST /api/stripe/cancel
 *   Body: { acceptRetention?: boolean }
 *   Flow d'annulation in-app (BRIEF.md §13.6 anti-désabonnement) :
 *     - acceptRetention=true  → applique -50% à vie, garde l'abonnement actif
 *     - acceptRetention=false → annule à la fin de la période payée (accès
 *       conservé jusque-là, cf CGV /pricing)
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseServer } from "@/lib/supabase-server";
import { applyRetentionDiscount, cancelSubscription, isStripeMocked } from "@/lib/stripe";
import { checkRateLimit } from "@/lib/rate-limit";

const schema = z.object({
  acceptRetention: z.boolean().optional().default(false),
});

export async function POST(req: NextRequest) {
  const supabase = await getSupabaseServer(req);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const rate = await checkRateLimit(`stripe-cancel:${user.id}`);
  if (!rate.success) {
    return NextResponse.json({ error: "Trop de demandes, réessaie dans une minute." }, { status: 429 });
  }

  const json = await req.json().catch(() => null);
  const parsed = schema.safeParse(json ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const { data: sub } = await supabase
    .from("subscriptions")
    .select("stripe_subscription_id, status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!sub?.stripe_subscription_id) {
    return NextResponse.json({ error: "Aucun abonnement actif trouvé." }, { status: 404 });
  }

  try {
    if (parsed.data.acceptRetention) {
      const result = await applyRetentionDiscount(sub.stripe_subscription_id);
      if (result.mocked) {
        await supabase
          .from("subscriptions")
          .update({ metadata: { retention_discount_applied: true } })
          .eq("user_id", user.id);
      }
      return NextResponse.json({ ok: true, action: "retention_applied", mocked: result.mocked });
    }

    const result = await cancelSubscription(sub.stripe_subscription_id, { immediate: false });
    if (result.mocked) {
      await supabase
        .from("subscriptions")
        .update({ cancel_at_period_end: true, canceled_at: new Date().toISOString() })
        .eq("user_id", user.id);
    }
    return NextResponse.json({
      ok: true,
      action: "canceled_at_period_end",
      mocked: result.mocked || isStripeMocked(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Annulation impossible pour le moment.",
        debug: error instanceof Error ? error.message : "unknown",
      },
      { status: 500 }
    );
  }
}
