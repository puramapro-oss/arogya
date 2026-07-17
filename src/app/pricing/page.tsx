import type { Metadata } from "next";
import Link from "next/link";
import { PLANS, type BillingPeriod } from "@/lib/stripe";
import { getSupabaseServer } from "@/lib/supabase-server";
import { CheckoutButton } from "./CheckoutButton";

export const metadata: Metadata = {
  title: "Tarifs",
  description:
    "Un seul plan AROGYA. 9.99€/mois (-10% le premier mois) ou 79.99€/an (-33%). 14 jours d'essai. Annulation à tout moment.",
};

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ return?: string; app?: string }>;
}

const PERKS = [
  "Cercles d'intention illimités",
  "Oracle du sommeil IA",
  "Wallet & parrainage rémunéré (retrait IBAN)",
  "Boutique de récompenses",
];

export default async function PricingPage({ searchParams }: PageProps) {
  const supabase = await getSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isAuthed = Boolean(user);

  const params = await searchParams;
  const returnUrl = params.return;

  let activePeriod: string | null = null;
  let hasSubscription = false;
  if (user) {
    const { data: sub } = await supabase
      .from("subscriptions")
      .select("plan, status")
      .eq("user_id", user.id)
      .maybeSingle();
    if (sub && (sub.status === "trialing" || sub.status === "active")) {
      activePeriod = sub.plan;
      hasSubscription = true;
    }
  }

  return (
    <div className="min-h-screen bg-[var(--background)] py-12 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-10">
        <header className="text-center space-y-3">
          <p className="text-xs uppercase tracking-[0.2em] text-[var(--primary)]">Tarifs</p>
          <h1 className="text-4xl sm:text-5xl font-semibold text-[var(--foreground)] leading-tight">
            Un seul plan. Tout AROGYA.
          </h1>
          <p className="text-[var(--muted)] max-w-2xl mx-auto">
            14 jours d&apos;essai gratuit. Annulation à tout moment depuis ton espace.
            TVA non applicable (art. 293B du CGI).
          </p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-3xl mx-auto">
          <PlanCard
            period="monthly"
            isAuthed={isAuthed}
            isActive={activePeriod === "monthly"}
            hasSubscription={hasSubscription}
            highlighted={false}
            returnUrl={returnUrl}
          />
          <PlanCard
            period="annual"
            isAuthed={isAuthed}
            isActive={activePeriod === "annual"}
            hasSubscription={hasSubscription}
            highlighted={true}
            returnUrl={returnUrl}
          />
        </div>

        <section className="max-w-3xl mx-auto glass p-6 space-y-3">
          <h2 className="text-xl font-semibold text-[var(--foreground)]">À savoir</h2>
          <ul className="text-sm text-[var(--muted)] space-y-2">
            <li>
              <strong className="text-[var(--foreground)]">Rétractation :</strong> en
              démarrant ton essai, tu acceptes que la prestation numérique commence
              immédiatement (art. L221-28 3° du Code de la consommation). Le droit de
              rétractation de 14 jours ne s&apos;applique donc pas — mais tu peux
              annuler à tout moment, et tu gardes l&apos;accès jusqu&apos;à la fin du
              cycle payé.
            </li>
            <li>
              <strong className="text-[var(--foreground)]">Annulation :</strong> en un
              clic depuis <span className="font-mono">/parametres/abonnement</span>.
              Aucune question, aucun ticket support à ouvrir.
            </li>
            <li>
              <strong className="text-[var(--foreground)]">Sans abonnement après
              l&apos;essai :</strong> tu gardes un accès en lecture (historique, cercles
              passés) mais ne peux plus créer ni rejoindre de session tant que tu ne
              t&apos;abonnes pas.
            </li>
          </ul>
          <p className="text-xs text-[var(--muted)] pt-2 border-t border-[var(--border)]">
            <Link href="/legal/cgv" className="hover:text-[var(--foreground)]">
              CGV
            </Link>{" "}
            ·{" "}
            <Link href="/legal/cgu" className="hover:text-[var(--foreground)]">
              CGU
            </Link>{" "}
            ·{" "}
            <Link href="/legal/confidentialite" className="hover:text-[var(--foreground)]">
              Confidentialité
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}

function PlanCard({
  period,
  isAuthed,
  isActive,
  hasSubscription,
  highlighted,
  returnUrl,
}: {
  period: BillingPeriod;
  isAuthed: boolean;
  isActive: boolean;
  hasSubscription: boolean;
  highlighted: boolean;
  returnUrl?: string;
}) {
  const plan = PLANS[period];
  const priceEuro = (plan.priceCents / 100).toFixed(2).replace(".", ",");
  const promoEuro = plan.promoFirstCents
    ? (plan.promoFirstCents / 100).toFixed(2).replace(".", ",")
    : null;

  return (
    <article
      className={`glass p-6 sm:p-7 space-y-4 ${
        highlighted ? "ring-2 ring-[var(--primary)] shadow-[var(--shadow-medium)]" : ""
      }`}
    >
      <header className="space-y-1">
        {highlighted && (
          <p className="text-[10px] uppercase tracking-[0.18em] text-[var(--secondary)]">
            ⭐ -33% à l&apos;année
          </p>
        )}
        <h2 className="text-2xl font-semibold text-[var(--foreground)]">{plan.label}</h2>
        {promoEuro ? (
          <p className="space-y-0.5">
            <span className="block text-sm text-[var(--muted)] line-through">{priceEuro}€</span>
            <span className="text-4xl font-semibold text-[var(--foreground)]">
              {promoEuro}€
              <span className="text-base text-[var(--muted)] font-normal"> le premier mois</span>
            </span>
          </p>
        ) : (
          <p className="text-4xl font-semibold text-[var(--foreground)]">
            {priceEuro}€
            <span className="text-base text-[var(--muted)] font-normal"> /an</span>
          </p>
        )}
        <p className="text-xs text-[var(--primary)]">{plan.trialDays} jours d&apos;essai gratuit</p>
      </header>

      <ul className="space-y-2 text-sm">
        {PERKS.map((perk) => (
          <li key={perk} className="flex items-start gap-2 text-[var(--foreground)]">
            <span aria-hidden="true" className="text-[var(--secondary)] mt-0.5">
              ✓
            </span>
            <span>{perk}</span>
          </li>
        ))}
      </ul>

      {isActive ? (
        <Link
          href="/parametres/abonnement"
          className="block text-center px-5 py-3 rounded-full bg-[var(--secondary)]/15 text-[var(--secondary)] font-medium"
        >
          Plan actif · Gérer
        </Link>
      ) : hasSubscription ? (
        <Link
          href="/parametres/abonnement"
          className="block text-center px-5 py-3 rounded-full bg-[var(--surface)] text-[var(--muted)] font-medium"
        >
          Changer depuis mon espace
        </Link>
      ) : isAuthed ? (
        <CheckoutButton period={period} highlighted={highlighted} returnUrl={returnUrl} />
      ) : (
        <Link
          href={`/signup?period=${period}`}
          className={`block text-center w-full ${highlighted ? "btn-primary" : "btn-secondary"}`}
        >
          Démarrer mon essai
        </Link>
      )}
    </article>
  );
}
