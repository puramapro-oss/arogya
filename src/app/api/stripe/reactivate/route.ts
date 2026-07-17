/**
 * POST /api/stripe/reactivate
 *   Annule une annulation programmée (cancel_at_period_end → false).
 */
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseServer } from "@/lib/supabase-server";
import { reactivateSubscription, isStripeMocked } from "@/lib/stripe";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(_req: NextRequest) {
  const supabase = await getSupabaseServer(_req);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const rate = await checkRateLimit(`stripe-reactivate:${user.id}`);
  if (!rate.success) {
    return NextResponse.json({ error: "Trop de demandes, réessaie dans une minute." }, { status: 429 });
  }

  const { data: sub } = await supabase
    .from("subscriptions")
    .select("stripe_subscription_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!sub?.stripe_subscription_id) {
    return NextResponse.json({ error: "Aucun abonnement trouvé." }, { status: 404 });
  }

  try {
    const result = await reactivateSubscription(sub.stripe_subscription_id);
    if (result.mocked) {
      await supabase
        .from("subscriptions")
        .update({ cancel_at_period_end: false, canceled_at: null })
        .eq("user_id", user.id);
    }
    return NextResponse.json({ ok: true, mocked: result.mocked || isStripeMocked() });
  } catch (error) {
    return NextResponse.json(
      { error: "Réactivation impossible.", debug: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}
