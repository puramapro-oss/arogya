import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { ROUTES } from "@/lib/routes";
import { ScrollReveal } from "@/components/landing/ScrollReveal";

export const metadata: Metadata = {
  title: "Écosystème Purama",
  description: "Découvre les autres apps de l'écosystème Purama — un compte unique pour tout l'écosystème.",
};

interface EcosystemApp {
  slug: string;
  name: string;
  domain: string;
}

// Catalogue réel de l'écosystème Purama (CLAUDE.md §12). AROGYA elle-même
// n'apparaît pas dans sa propre liste cross-promo. "adya"/"satya" (réservé,
// pas encore de domaine défini) exclus tant qu'ils ne sont pas lancés.
const ECOSYSTEM_APPS: EcosystemApp[] = [
  { slug: "jurispurama", name: "JurisPurama", domain: "juridique — avocat IA" },
  { slug: "kaia", name: "KAÏA", domain: "santé — médecine généraliste" },
  { slug: "vida_sante", name: "VIDA", domain: "bien-être holistique" },
  { slug: "vida_aide", name: "VIDA Aide", domain: "recherche aides sociales / handicap" },
  { slug: "vida_assoc", name: "VIDA Asso", domain: "gestion association solidaire" },
  { slug: "lingora", name: "Lingora", domain: "apprentissage des langues" },
  { slug: "kash", name: "KASH", domain: "conseil financier personnel" },
  { slug: "dona", name: "DONA", domain: "assistant générosité / dons" },
  { slug: "voya", name: "VOYA", domain: "guide de voyage immersif" },
  { slug: "entreprise_pilot", name: "EntreprisePilot", domain: "pilotage TPE / PME" },
  { slug: "purama_ai", name: "Purama AI", domain: "assistant généraliste écosystème" },
  { slug: "purama_origin", name: "Origin", domain: "écosystème terre / spiritualité" },
  { slug: "akasha_ai", name: "AKASHA", domain: "multi-expert IA" },
  { slug: "lumios", name: "LUMIOS", domain: "consultant business & stratégie" },
  { slug: "sutra", name: "SUTRA", domain: "création vidéo IA" },
  { slug: "mana", name: "MANA", domain: "finances hyper-simplifiées" },
  { slug: "midas", name: "MIDAS", domain: "trading & analyse de marchés" },
  { slug: "prana", name: "PRANA", domain: "yoga, méditation & respiration" },
  { slug: "aether", name: "AETHER", domain: "art génératif & musique méditative" },
  { slug: "exodus", name: "EXODUS", domain: "détox écran & sevrage" },
  { slug: "purama_compta", name: "Compta", domain: "comptabilité auto-entrepreneur" },
];

// Convention documentée CLAUDE.md §12 : domaine = `{SLUG}.purama.dev` (slug
// littéral, pas de transformation — ne jamais deviner un autre format DNS
// non documenté ici).
function ecosystemUrl(slug: string): string {
  return `https://${slug}.purama.dev`;
}

export default function EcosystemPage() {
  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-16 space-y-10">
      <header className="space-y-3 text-center">
        <h1 className="text-3xl sm:text-4xl font-semibold text-[var(--foreground)]">
          L&apos;écosystème Purama
        </h1>
        <p className="text-[var(--muted)] max-w-2xl mx-auto">
          Un seul compte pour toutes les apps Purama. Connecte-toi avec les mêmes identifiants
          partout — ton profil, ton wallet et tes points te suivent.
        </p>
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {ECOSYSTEM_APPS.map((app, i) => (
          <ScrollReveal key={app.slug} delay={(i % 6) * 0.04}>
            <a
              href={ecosystemUrl(app.slug)}
              target="_blank"
              rel="noopener noreferrer"
              className="glass p-5 flex flex-col gap-1 hover:scale-[1.02] transition-transform"
              data-testid={`ecosystem-app-${app.slug}`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--foreground)]">{app.name}</span>
                <ExternalLink size={14} className="text-[var(--muted)]" aria-hidden="true" />
              </div>
              <span className="text-sm text-[var(--muted)]">{app.domain}</span>
            </a>
          </ScrollReveal>
        ))}
      </section>

      <footer className="text-center">
        <Link href={ROUTES.dashboard} className="text-sm text-[var(--primary)] hover:underline">
          ← Retour au tableau de bord
        </Link>
      </footer>
    </main>
  );
}
