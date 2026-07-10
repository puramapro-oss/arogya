/**
 * AROGYA — Détection de détresse (P6 gap trouvé par qa-agent : seule
 * protection existante était une instruction molle dans le system prompt).
 *
 * Portée volontairement étroite : mots-clés suicide/automutilation explicites
 * uniquement — AROGYA est une app bien-être (sommeil, cercles), pas un
 * dispositif clinique de santé mentale. Objectif : intercepter AVANT tout
 * appel IA (déterministe, ne dépend pas du comportement du LLM, testable
 * sans crédit API) et rediriger vers de vraies ressources d'urgence.
 * Faux négatifs possibles (formulations non couvertes) — ce filtre est un
 * filet de sécurité minimal, pas un remplacement d'une vraie détection
 * clinique. À élargir si des formulations manquées sont identifiées en usage
 * réel (cf ERRORS.md si un cas survient).
 */
const DISTRESS_PATTERNS: RegExp[] = [
  /\bsuicid/i,
  /envie de (me )?(tuer|mourir|disparaitre|disparaître)/i,
  /(veux|voudrais) (en finir|mourir|disparaitre|disparaître)/i,
  /mettre fin (à|a) (mes jours|ma vie)/i,
  /plus (envie|la force) de vivre/i,
  /(me )?(scarifier|automutiler|mutiler)/i,
  /pens(é|ées|er) (à |a )?(me )?(tuer|suicide)/i,
];

export function detectDistress(text: string): boolean {
  return DISTRESS_PATTERNS.some((re) => re.test(text));
}

export const DISTRESS_SAFETY_MESSAGE =
  "Ce que tu me dis me touche, et je veux être honnête avec toi : je ne suis pas la bonne ressource pour ça — " +
  "je suis une IA de bien-être, pas un professionnel de santé mentale. Ce que tu traverses mérite d'être " +
  "entendu par quelqu'un de formé, tout de suite si besoin :\n\n" +
  "• 3114 — Numéro national de prévention du suicide, gratuit, 24h/24 7j/7\n" +
  "• 15 — SAMU (urgence médicale)\n" +
  "• 112 — Numéro d'urgence européen\n\n" +
  "Tu peux aussi appeler ou écrire à un proche en qui tu as confiance. Tu n'es pas seul·e.";
