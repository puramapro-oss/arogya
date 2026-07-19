"use client";

import { LifeBuoy } from "lucide-react";

interface CircleLivePanelProps {
  currentFirstName: string;
  isMyTurn: boolean;
  displayMode: "small" | "medium" | "large";
  intentionPhrase: string;
  secondsLeft: number | null;
  turnIndex: number;
  groupSize: number;
  showSafety: boolean;
  busy: boolean;
  onToggleSafety: (show: boolean) => void;
  onLeave: () => void;
}

/** Panneau "cercle en direct" (soutien collectif + minuteur + sortie douce). Extrait de CircleRoom.tsx (cf /simplify P6). */
export function CircleLivePanel({
  currentFirstName,
  isMyTurn,
  displayMode,
  intentionPhrase,
  secondsLeft,
  turnIndex,
  groupSize,
  showSafety,
  busy,
  onToggleSafety,
  onLeave,
}: CircleLivePanelProps) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center gap-6">
      <div
        className="w-28 h-28 rounded-full flex items-center justify-center animate-pulse"
        style={{ background: "var(--gradient-aurora)", boxShadow: "var(--shadow-glow)" }}
        aria-hidden="true"
      >
        <span className="text-2xl font-semibold text-white">{currentFirstName[0]}</span>
      </div>
      <div>
        {/* Annoncé au changement de tour (1x), pas le décompte en secondes juste
            en dessous — sinon un décompte aria-live="polite" mis à jour chaque
            seconde spamme les lecteurs d'écran pendant toute la session live
            (trouvé lors de l'audit accessibilité P6). */}
        <p className="text-2xl font-semibold text-[var(--foreground)]" aria-live="polite">
          {isMyTurn ? "C'est ton tour" : `Soutien collectif en cours pour ${currentFirstName}`}
        </p>
        {displayMode === "small" && (
          <p className="text-[var(--muted)] mt-2 max-w-sm mx-auto">{intentionPhrase}</p>
        )}
        {displayMode === "medium" && (
          <p className="text-[var(--muted)] mt-2">Visualisation commune, rythme partagé.</p>
        )}
        {displayMode === "large" && (
          <p className="text-[var(--muted)] mt-2">Intention silencieuse. Pulsation collective.</p>
        )}
      </div>
      {secondsLeft !== null && (
        <p className="text-4xl font-mono text-[var(--primary-text)]">
          {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
        </p>
      )}
      <p className="text-xs text-[var(--muted)]">
        {turnIndex + 1} / {groupSize}
      </p>

      {!showSafety ? (
        <button
          type="button"
          onClick={() => onToggleSafety(true)}
          className="text-xs text-[var(--muted)] hover:text-[var(--foreground)] inline-flex items-center gap-1.5 mt-2"
        >
          <LifeBuoy size={14} strokeWidth={1.5} />
          Je ne me sens pas bien
        </button>
      ) : (
        <div className="glass p-5 max-w-sm space-y-3 text-sm mt-2">
          <p className="text-[var(--foreground)]">
            Prends un instant. Respire lentement. Tu peux quitter le cercle à tout moment,
            sans justification.
          </p>
          <p className="text-[var(--muted)]">
            Besoin d&apos;en parler maintenant ? 3114 (souffrance psychique, gratuit, 24/7)
            ou 15 (SAMU). En cas de danger immédiat : 112.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={onLeave} disabled={busy} className="btn-primary flex-1">
              Quitter en douceur
            </button>
            <button type="button" onClick={() => onToggleSafety(false)} className="btn-secondary flex-1">
              Ça va, je reste
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
