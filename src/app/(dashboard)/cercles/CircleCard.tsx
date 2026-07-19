"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Spinner } from "@/components/ui/Spinner";

interface CircleCardProps {
  id: string;
  categoryLabel: string;
  capacityLabel: string;
  participantCount: number;
  capacity: number;
  status: "open" | "live";
  durationPerPersonMin: number;
  disabled: boolean;
}

export function CircleCard({
  id,
  categoryLabel,
  capacityLabel,
  participantCount,
  capacity,
  status,
  durationPerPersonMin,
  disabled,
}: CircleCardProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isFull = capacity !== 0 && participantCount >= capacity;

  async function join() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/circles/${id}/join`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Impossible de rejoindre.");
        setBusy(false);
        return;
      }
      router.push(`/cercles/${id}`);
    } catch {
      setError("Connexion impossible.");
      setBusy(false);
    }
  }

  return (
    <article className="glass p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-[var(--foreground)]">{categoryLabel}</h3>
        {status === "live" ? (
          <Badge variant="success">En direct</Badge>
        ) : (
          <Badge variant="default">Ouvert</Badge>
        )}
      </div>
      <div className="flex items-center gap-2 text-sm text-[var(--muted)]">
        <Users size={16} strokeWidth={1.5} />
        <span>
          {participantCount}/{capacityLabel} · {durationPerPersonMin} min/pers.
        </span>
      </div>
      {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      <button
        type="button"
        onClick={join}
        disabled={disabled || busy || isFull || status === "live"}
        className="btn-primary w-full disabled:opacity-50"
      >
        {busy ? (
          <Spinner size={16} />
        ) : status === "live" ? (
          "Déjà en cours"
        ) : isFull ? (
          "Complet"
        ) : (
          "Rejoindre"
        )}
      </button>
    </article>
  );
}
