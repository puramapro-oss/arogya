"use client";

import { Component, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * Filet de sécurité app-wide (CLAUDE.md §0 : "si plante, jamais écran blanc → message FR + solution").
 * Les erreurs de rendu React (hors handlers async) sont interceptées ici.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error("[ErrorBoundary]", error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
        <div
          className="glass w-14 h-14 rounded-full flex items-center justify-center"
          aria-hidden="true"
        >
          <AlertTriangle size={24} strokeWidth={1.5} className="text-[var(--foreground)]" />
        </div>
        <h1 className="text-xl font-semibold text-[var(--foreground)]">
          Une erreur inattendue s&apos;est produite
        </h1>
        <p className="max-w-sm text-sm text-[var(--muted)] leading-relaxed">
          Rien n&apos;est perdu. Recharge la page pour continuer — si le problème persiste,
          contacte le support depuis la page Aide.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn-primary"
        >
          Recharger la page
        </button>
      </main>
    );
  }
}
