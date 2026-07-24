import type { Metadata } from "next";
import { Gift } from "lucide-react";
import { redirect } from "next/navigation";
import { getSupabaseServer } from "@/lib/supabase-server";
import { AppHeader } from "@/components/layout/AppHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { ROUTES } from "@/lib/routes";
import { RedeemButton } from "./RedeemButton";

export const metadata: Metadata = {
  title: "Boutique",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const REWARDS = [
  {
    id: "trial_3d",
    label: "+3 jours d'essai",
    description: "Prolonge ton essai gratuit de 3 jours (uniquement si aucun abonnement actif).",
    costPoints: 300,
  },
] as const;

export default async function BoutiquePage() {
  const supabase = await getSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`${ROUTES.login}?next=${ROUTES.boutique}`);

  const [{ data: profile }, { data: wallet }, { data: subscription }] = await Promise.all([
    supabase.from("profiles").select("full_name, trial_ends_at").eq("id", user.id).maybeSingle(),
    supabase.from("wallets").select("points_balance").eq("user_id", user.id).maybeSingle(),
    supabase.from("subscriptions").select("id").eq("user_id", user.id).maybeSingle(),
  ]);

  const displayName =
    (profile as { full_name?: string } | null)?.full_name ?? user.email?.split("@")[0] ?? "Toi";
  const points = ((wallet as { points_balance?: number } | null)?.points_balance ?? 0) as number;
  const trialEndsAt = (profile as { trial_ends_at?: string | null } | null)?.trial_ends_at ?? null;
  // eslint-disable-next-line react-hooks/pure
  const trialActive = !!trialEndsAt && new Date(trialEndsAt).getTime() > Date.now();
  const hasSubscription = !!subscription;

  return (
    <>
      <AppHeader displayName={displayName} email={user.email} />
      <main id="main-content" className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <header className="space-y-1">
          <h1 className="text-3xl font-semibold text-[var(--foreground)]">Boutique</h1>
          <p className="text-[var(--muted)] text-sm">
            Échange tes points contre des récompenses. Solde actuel :{" "}
            <span className="text-[var(--foreground)] font-semibold">
              {points.toLocaleString("fr-FR")} pts
            </span>
          </p>
        </header>

        {points === 0 && (
          <EmptyState
            icon={Gift}
            title="Pas encore de points"
            description="Les points s'accumulent via les missions, concours et achievements (à venir prochainement). Reviens échanger tes gains ici."
          />
        )}

        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {REWARDS.map((reward) => {
            const eligible = trialActive && !hasSubscription;
            const affordable = points >= reward.costPoints;
            return (
              <div key={reward.id} className="glass p-6 space-y-3" data-testid={`boutique-reward-${reward.id}`}>
                <p className="text-lg font-semibold text-[var(--foreground)]">{reward.label}</p>
                <p className="text-sm text-[var(--muted)]">{reward.description}</p>
                <p className="text-xs uppercase tracking-wider text-[var(--muted)]">
                  {reward.costPoints.toLocaleString("fr-FR")} pts
                </p>
                <RedeemButton rewardId={reward.id} affordable={affordable} eligible={eligible} />
                {!eligible && (
                  <p className="text-xs text-[var(--muted)]">
                    {hasSubscription
                      ? "Abonnement actif — cette récompense ne s'applique pas."
                      : "Disponible uniquement pendant l&apos;essai gratuit."}
                  </p>
                )}
              </div>
            );
          })}
        </section>
      </main>
    </>
  );
}
