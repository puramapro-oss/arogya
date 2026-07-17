/**
 * POST /api/boutique/redeem
 *   Échange des points contre une récompense (catalogue REWARDS ci-dessous).
 *   Seule récompense actuellement disponible : extension d'essai (+3j), car
 *   aucun mécanisme de gain de points n'est encore branché (arrive avec P2.E
 *   gamification — achievements/missions/concours) : le solde est à 0 pour
 *   tout le monde tant que P2.E n'est pas construit, ce n'est pas un bug.
 *
 * Check abonnement/essai + débit points + extension `trial_ends_at` en une
 * seule transaction Postgres via `redeem_trial_extension` (migration 007,
 * verrou de ligne `FOR UPDATE` sur les points — rollback automatique natif
 * si une étape échoue, plus de recrédit applicatif compensatoire).
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseServer, getSupabaseServiceClient } from "@/lib/supabase-server";
import { checkRateLimit } from "@/lib/rate-limit";

const REWARDS = {
  trial_3d: { costPoints: 300, extendDays: 3, label: "+3 jours d'essai" },
} as const;
type RewardId = keyof typeof REWARDS;
const REWARD_IDS = Object.keys(REWARDS) as [RewardId, ...RewardId[]];

const schema = z.object({ rewardId: z.enum(REWARD_IDS) });

export async function POST(req: NextRequest) {
  const supabase = await getSupabaseServer(req);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const rate = await checkRateLimit(`boutique-redeem:${user.id}`);
  if (!rate.success) {
    return NextResponse.json({ error: "Trop de demandes, réessaie dans une minute." }, { status: 429 });
  }

  const json = await req.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Récompense invalide." }, { status: 400 });
  }
  const reward = REWARDS[parsed.data.rewardId];

  const service = getSupabaseServiceClient();

  const { data: newTrialEndsAt, error: rpcErr } = await service.rpc("redeem_trial_extension", {
    p_user_id: user.id,
    p_cost_points: reward.costPoints,
    p_extend_days: reward.extendDays,
  });

  if (rpcErr) {
    const errorsByCode: Record<string, { message: string; status: number }> = {
      subscription_active: {
        message: "Ton essai est géré par un abonnement actif — cette récompense ne s'applique pas.",
        status: 400,
      },
      trial_expired: {
        message: "Ton essai est déjà terminé — cette récompense ne peut plus l'étendre.",
        status: 400,
      },
      insufficient_points: { message: "Solde de points insuffisant.", status: 400 },
    };
    const matched = Object.entries(errorsByCode).find(([code]) => rpcErr.message?.includes(code));
    const { message, status } = matched?.[1] ?? { message: "Échange impossible.", status: 500 };
    return NextResponse.json({ error: message }, { status });
  }

  return NextResponse.json({ ok: true, newTrialEndsAt, label: reward.label });
}
