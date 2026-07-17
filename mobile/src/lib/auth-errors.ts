/**
 * AROGYA mobile — traduction FR des erreurs Supabase Auth.
 * Miroir exact de src/lib/auth-errors.ts (web) — dupliqué intentionnellement,
 * pas de monorepo/workspace partagé. Toute modification doit être appliquée
 * aux DEUX côtés.
 */
export type AuthErrorContext = "login" | "signup" | "reset";

export function traduireErreurAuth(raw: string, context: AuthErrorContext): string {
  const lower = raw.toLowerCase();

  if (lower.includes("rate limit")) {
    return context === "signup"
      ? "Trop de tentatives. Patiente quelques minutes."
      : "Trop de tentatives. Réessaie dans quelques minutes.";
  }

  if (context === "login") {
    if (lower.includes("invalid login") || lower.includes("invalid credentials")) {
      return "Email ou mot de passe incorrect. Vérifie tes identifiants.";
    }
    if (lower.includes("email not confirmed")) {
      return "Email pas encore confirmé. Vérifie ta boîte de réception.";
    }
    return "Connexion impossible. Réessaie ou utilise « Mot de passe oublié ».";
  }

  if (context === "signup") {
    if (lower.includes("already registered") || lower.includes("already exists")) {
      return "Un compte existe déjà avec cet email. Connecte-toi.";
    }
    if (lower.includes("password") && lower.includes("weak")) {
      return "Mot de passe trop simple. Choisis un mot de passe plus robuste.";
    }
    return "Inscription impossible. Réessaie ou contacte le support.";
  }

  // context === "reset"
  if (lower.includes("same") || lower.includes("different")) {
    return "Choisis un mot de passe différent de l'ancien.";
  }
  return "Mise à jour impossible. Réessaie ou demande un nouveau lien.";
}
