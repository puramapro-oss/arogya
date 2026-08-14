/**
 * AROGYA — constantes partagées (CLAUDE.md §11).
 */

/** Seuil minimum de retrait wallet (CHECK amount_cents >= 500 en DB, migration 001). */
export const WALLET_MIN_WITHDRAW_CENTS = 500;

export const COMPANY_INFO = {
  name: "SASU PURAMA",
  address: "8 Rue Chapelle, 25560 Frasne",
  siret: process.env.NEXT_PUBLIC_SIRET ?? "SIRET en cours d'attribution",
  legalMention: "TVA non applicable, art. 293B du CGI",
} as const;
