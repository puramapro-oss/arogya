import { z } from "zod";

// Miroir exact de src/lib/auth-validation.ts (web) — pas de monorepo/workspace
// partagé entre web et mobile, dupliqué intentionnellement pour rester 1:1.
// Toute modification de la règle doit être appliquée aux DEUX côtés.
export const passwordSchema = z
  .string()
  .min(8, "Au moins 8 caractères.")
  .regex(/[A-Z]/, "Au moins une majuscule.")
  .regex(/[0-9]/, "Au moins un chiffre.");
