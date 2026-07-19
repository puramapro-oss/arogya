import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSupabaseServer } from "@/lib/supabase-server";
import { PLANS } from "@/lib/stripe";
import { getAccessStatus } from "@/lib/subscription";
import { Badge } from "@/components/ui/Badge";
import { AbonnementActions } from "./AbonnementActions";

export const metadata: Metadata = {
  title: "Abonnement",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

interface SubscriptionRow {
  plan: "monthly" | "annual";
  status: string;
  trial_end: string | null;
  current_period_end: string;
  cancel_at_period_end: boolean;
}

export default async function AbonnementPage() {
  const supabase = await getSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/parametres/abonnement");

  const [{ data: sub }, access] = await Promise.all([
    supabase
      .from("subscriptions")
      .select("plan, status, trial_end, current_period_end, cancel_at_period_end")
      .eq("user_id", user.id)
      .maybeSingle(),
    getAccessStatus(supabase, user.id),
  ]);

  const subscription = sub as SubscriptionRow | null;
  const plan = subscription ? PLANS[subscription.plan] : null;

  return (
    <main className="min-h-screen bg-[var(--background)] py-10 px-4">
      <div className="max-w-2xl mx-auto">
        <Link
          href="/parametres"
          className="text-sm text-[var(--muted)] hover:text-[var(--foreground)]"
        >
          ← Paramètres
        </Link>
        <h1 className="font-semibold text-4xl text-[var(--foreground)] mt-3 mb-8">Abonnement</h1>

        {!subscription ? (
          <NoSubscriptionCard trialDaysLeft={access.trialDaysLeft} status={access.status} />
        ) : (
          <div className="glass rounded-[var(--radius-lg)] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[var(--muted)]">Plan</p>
                <p className="text-xl font-semibold text-[var(--foreground)]">
                  AROGYA {plan?.label ?? subscription.plan}
                </p>
              </div>
              <StatusBadge status={subscription.status} cancelAtPeriodEnd={subscription.cancel_at_period_end} />
            </div>

            {subscription.status === "trialing" && access.trialDaysLeft !== null && (
              <p className="text-sm text-[var(--primary-text)]">
                {access.trialDaysLeft} jour{access.trialDaysLeft > 1 ? "s" : ""} d&apos;essai restant
                {access.trialDaysLeft > 1 ? "s" : ""}.
              </p>
            )}

            {subscription.cancel_at_period_end && (
              <p className="text-sm text-amber-400">
                Ton abonnement se termine le{" "}
                {new Date(subscription.current_period_end).toLocaleDateString("fr-FR", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
                . Tu gardes l&apos;accès complet jusque-là.
              </p>
            )}

            <p className="text-sm text-[var(--muted)]">
              Prochain prélèvement / fin de période :{" "}
              {new Date(subscription.current_period_end).toLocaleDateString("fr-FR", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>

            <AbonnementActions canceled={subscription.cancel_at_period_end} />
          </div>
        )}

        <p className="text-xs text-[var(--muted)] mt-8 leading-relaxed">
          AROGYA ne remplace pas un avis médical professionnel. En cas de détresse, appelle
          le 3114 (souffrance psychique) ou le 15 (SAMU).
        </p>
      </div>
    </main>
  );
}

function StatusBadge({
  status,
  cancelAtPeriodEnd,
}: {
  status: string;
  cancelAtPeriodEnd: boolean;
}) {
  if (cancelAtPeriodEnd) return <Badge variant="warning">Annulation programmée</Badge>;
  if (status === "active") return <Badge variant="success">Actif</Badge>;
  if (status === "trialing") return <Badge variant="primary">Essai</Badge>;
  if (status === "past_due") return <Badge variant="warning">Paiement en attente</Badge>;
  return <Badge variant="danger">Terminé</Badge>;
}

function NoSubscriptionCard({
  trialDaysLeft,
  status,
}: {
  trialDaysLeft: number | null;
  status: string;
}) {
  return (
    <div className="glass rounded-[var(--radius-lg)] p-6 space-y-4">
      {status === "promenade" ? (
        <>
          <p className="text-lg font-semibold text-[var(--foreground)]">
            Ton essai est terminé
          </p>
          <p className="text-sm text-[var(--muted)] leading-relaxed">
            Tu es en mode lecture : ton historique reste accessible, mais créer un cercle,
            parler à l&apos;Oracle ou rejoindre une session nécessite un abonnement.
          </p>
        </>
      ) : (
        <>
          <p className="text-lg font-semibold text-[var(--foreground)]">
            {trialDaysLeft !== null
              ? `${trialDaysLeft} jour${trialDaysLeft > 1 ? "s" : ""} d'essai restant${trialDaysLeft > 1 ? "s" : ""}`
              : "Aucun abonnement actif"}
          </p>
          <p className="text-sm text-[var(--muted)]">
            Choisis un plan pour continuer après ton essai.
          </p>
        </>
      )}
      <Link href="/pricing" className="btn-primary inline-block">
        Voir les tarifs
      </Link>
    </div>
  );
}
