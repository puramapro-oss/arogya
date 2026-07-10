import { z } from "zod";

/** Règle mot de passe partagée signup + reset-password (cf /simplify 2026-07-03). */
export const passwordSchema = z
  .string()
  .min(8, "Au moins 8 caractères.")
  .regex(/[A-Z]/, "Au moins une majuscule.")
  .regex(/[0-9]/, "Au moins un chiffre.");
