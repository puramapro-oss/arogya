interface HealthDisclaimerBannerProps {
  className?: string;
}

/**
 * Disclaimer légal unique (art. R4127 exercice illégal médecine — AROGYA ne
 * diagnostique/traite jamais). Centralisé pour éviter la dérive de wording
 * trouvée en audit P6 (texte dupliqué à la main sur oracle-sommeil/cercles,
 * absent sur aide/SavChatWidget). Toute page proposant du contenu bien-être/
 * IA/accompagnement doit monter ce composant plutôt que retaper le texte.
 */
export function HealthDisclaimerBanner({ className }: HealthDisclaimerBannerProps) {
  return (
    <p className={`text-xs text-[var(--muted)] ${className ?? ""}`} data-testid="health-disclaimer">
      Ne remplace jamais un avis médical ou psychologique professionnel. En cas d&apos;urgence :
      15 (SAMU) ou 112.
    </p>
  );
}
