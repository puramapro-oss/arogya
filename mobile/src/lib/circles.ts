/**
 * AROGYA mobile — Cercles d'intention constants (mirrored from web).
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

export const CIRCLE_CAPACITIES = [2, 5, 10, 50, 100, 0] as const;
export const CIRCLE_DURATIONS_MIN = [3, 5, 10, 15] as const;
export type CircleStatus = "open" | "live" | "closed";

export function capacityLabel(capacity: number): string {
  return capacity === 0 ? "Illimité" : String(capacity);
}
