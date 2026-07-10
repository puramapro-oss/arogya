/**
 * AROGYA — Statut d'accès (BRIEF.md §13.1 : essai 14j obligatoire, "mode
 * promenade" après essai sans abonnement = voir sans agir).
 */
import type { SupabaseLike } from "./karma";

export type AccessStatus = "trialing" | "active" | "past_due" | "canceled" | "promenade" | "none";

export interface AccessState {
  status: AccessStatus;
  /** false = mode promenade : lecture seule, actions bloquées côté UI + API. */
  canAct: boolean;
  trialEndsAt: string | null;
  /** jours restants d'essai, null si pas en essai. */
  trialDaysLeft: number | null;
}

interface ProfileRow {
  trial_ends_at: string | null;
}

interface SubscriptionRow {
  status: string;
  trial_end: string | null;
}

/**
 * Lit le statut d'accès de l'utilisateur. Priorité : abonnement Stripe actif/
 * trialing > trial_ends_at du profil (avant tout abonnement créé) > promenade.
 */
export async function getAccessStatus(supabase: SupabaseLike, userId: string): Promise<AccessState> {
  const { data: sub } = await supabase
    .from("subscriptions")
    .select("status, trial_end")
    .eq("user_id", userId)
    .maybeSingle();

  const subscription = sub as SubscriptionRow | null;

  if (subscription) {
    if (subscription.status === "active") {
      return { status: "active", canAct: true, trialEndsAt: null, trialDaysLeft: null };
    }
    if (subscription.status === "trialing") {
      const daysLeft = subscription.trial_end ? daysUntil(subscription.trial_end) : null;
      return {
        status: "trialing",
        canAct: true,
        trialEndsAt: subscription.trial_end,
        trialDaysLeft: daysLeft,
      };
    }
    if (subscription.status === "past_due") {
      // Grâce : on laisse agir le temps que Stripe retente le prélèvement.
      return { status: "past_due", canAct: true, trialEndsAt: null, trialDaysLeft: null };
    }
    // canceled / incomplete_expired / unpaid...
    return { status: "canceled", canAct: false, trialEndsAt: null, trialDaysLeft: null };
  }

  // Pas d'abonnement créé : essai implicite basé sur profiles.trial_ends_at
  // (posé par le trigger handle_new_user à l'inscription).
  const { data: profile } = await supabase
    .from("profiles")
    .select("trial_ends_at")
    .eq("id", userId)
    .maybeSingle();

  const trialEndsAt = (profile as ProfileRow | null)?.trial_ends_at ?? null;
  if (trialEndsAt && new Date(trialEndsAt).getTime() > Date.now()) {
    return { status: "trialing", canAct: true, trialEndsAt, trialDaysLeft: daysUntil(trialEndsAt) };
  }

  if (trialEndsAt) {
    // Essai posé mais expiré, jamais d'abonnement pris → mode promenade.
    return { status: "promenade", canAct: false, trialEndsAt, trialDaysLeft: 0 };
  }

  // Pas de trial_ends_at du tout (compte très ancien / seed manuel) → traité
  // comme promenade par prudence plutôt que de donner un accès non voulu.
  return { status: "none", canAct: false, trialEndsAt: null, trialDaysLeft: null };
}

function daysUntil(isoDate: string): number {
  const ms = new Date(isoDate).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (24 * 3600 * 1000)));
}
