"use client";

import Link from "next/link";
import { HeartHandshake } from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";

interface CircleClosedPanelProps {
  isParticipant: boolean;
  ressenti: string;
  ressentiSent: boolean;
  busy: boolean;
  onRessentiChange: (value: string) => void;
  onSend: () => void;
}

/** Panneau "cercle terminé" (retour ressenti optionnel). Extrait de CircleRoom.tsx (cf /simplify P6). */
export function CircleClosedPanel({
  isParticipant,
  ressenti,
  ressentiSent,
  busy,
  onRessentiChange,
  onSend,
}: CircleClosedPanelProps) {
  if (!isParticipant) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
        <p className="text-lg text-[var(--foreground)]">Ce cercle est terminé.</p>
        <Link href="/cercles" className="btn-primary">
          Voir les cercles ouverts
        </Link>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center gap-5">
      <HeartHandshake size={40} strokeWidth={1.5} className="text-[var(--primary)]" aria-hidden="true" />
      <p className="text-xl font-semibold text-[var(--foreground)]">Cercle terminé. Merci.</p>
      {!ressentiSent ? (
        <div className="w-full max-w-sm space-y-3">
          <textarea
            value={ressenti}
            onChange={(e) => onRessentiChange(e.target.value)}
            placeholder="Ton ressenti (optionnel)…"
            rows={3}
            className="w-full px-4 py-3 rounded-[var(--radius-md)] bg-[var(--surface)] text-[var(--foreground)] border border-[var(--border)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--primary)]"
          />
          <button type="button" onClick={onSend} disabled={busy} className="btn-primary w-full">
            {busy ? <Spinner size={16} /> : "Terminer"}
          </button>
        </div>
      ) : (
        <Link href="/cercles" className="btn-secondary">
          Retour aux cercles
        </Link>
      )}
    </div>
  );
}
