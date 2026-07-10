/**
 * AROGYA — chemins internes canoniques.
 *
 * Toutes les routes `(auth)`/`(dashboard)` vivent dans des groupes Next.js
 * (parenthèses) qui n'apparaissent PAS dans l'URL réelle — ex: le fichier
 * `src/app/(auth)/login/page.tsx` sert `/login`, jamais `/auth/login`.
 * C'est une source d'erreur récurrente (cf ERRORS.md 2026-07-03, 8 occurrences
 * du même bug `/auth/xxx` au lieu de `/xxx`) : toute construction de chemin
 * DOIT passer par cet objet plutôt que par un littéral recopié à la main.
 */
export const ROUTES = {
  login: "/login",
  signup: "/signup",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  callback: "/callback",
  dashboard: "/dashboard",
  onboarding: "/onboarding",
  ecosystem: "/ecosystem",
  boutique: "/boutique",
  aide: "/aide",
} as const;
