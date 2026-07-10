/**
 * AROGYA — Cercles d'intention infinis (BRIEF.md module 1).
 * Constantes partagées front/back — aucune maladie/symptôme/pathologie ici,
 * catégories volontairement non-médicales (cf reformulation légale #1).
 */

export const CIRCLE_CATEGORIES = [
  "abondance",
  "amour_de_soi",
  "apaisement",
  "motivation",
  "renouveau",
  "confiance",
  "protection",
  "alignement",
] as const;
export type CircleCategory = (typeof CIRCLE_CATEGORIES)[number];

export const CIRCLE_CATEGORY_LABELS: Record<CircleCategory, string> = {
  abondance: "Abondance",
  amour_de_soi: "Amour de soi",
  apaisement: "Apaisement",
  motivation: "Motivation",
  renouveau: "Renouveau",
  confiance: "Confiance",
  protection: "Protection",
  alignement: "Alignement",
};

export const CIRCLE_CAPACITIES = [2, 5, 10, 50, 100, 0] as const; // 0 = illimité
export const CIRCLE_DURATIONS_MIN = [3, 5, 10, 15] as const;
export const CIRCLE_ROTATION_MODES = ["auto", "aleatoire", "defini"] as const;
export type CircleRotationMode = (typeof CIRCLE_ROTATION_MODES)[number];
export type CircleStatus = "open" | "live" | "closed";

export function capacityLabel(capacity: number): string {
  return capacity === 0 ? "Illimité" : String(capacity);
}

/** Phrases d'intention non-manipulatoires (BRIEF §1.7a), tirage neutre côté UI. */
export const INTENTION_PHRASES = [
  "Tu es en sécurité dans la vie.",
  "Tu es soutenu(e) par le flux.",
  "Tu reçois ce dont tu as besoin.",
  "Tu mérites l'abondance sous toutes ses formes.",
  "La vie t'accompagne.",
  "Tu peux recevoir.",
];
