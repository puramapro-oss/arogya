"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";
import {
  CIRCLE_CATEGORIES,
  CIRCLE_CATEGORY_LABELS,
  CIRCLE_CAPACITIES,
  CIRCLE_DURATIONS_MIN,
  capacityLabel,
  type CircleCategory,
} from "@/lib/circles";

export function CreateCircleForm({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<CircleCategory>("apaisement");
  const [capacity, setCapacity] = useState<number>(10);
  const [duration, setDuration] = useState<number>(5);
  const [autoLaunch, setAutoLaunch] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (disabled) {
    return (
      <div className="glass p-5 flex items-center justify-between">
        <p className="text-sm text-[var(--muted)]">
          Ton essai est terminé. Abonne-toi pour créer ou rejoindre un cercle.
        </p>
        <Link href="/pricing" className="btn-primary shrink-0">
          Voir les tarifs
        </Link>
      </div>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-primary inline-flex items-center gap-2"
        data-testid="create-circle-open"
      >
        <Plus size={18} strokeWidth={1.5} />
        Créer un cercle
      </button>
    );
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/circles/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          capacity,
          durationPerPersonMin: duration,
          rotationMode: "auto",
          autoLaunch,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Création impossible.");
        setBusy(false);
        return;
      }
      router.push(`/cercles/${data.id}`);
    } catch {
      setError("Connexion impossible.");
      setBusy(false);
    }
  }

  return (
    <div className="glass p-6 space-y-5" data-testid="create-circle-form">
      <h2 className="font-semibold text-lg text-[var(--foreground)]">Nouveau cercle</h2>

      <div>
        <p className="text-xs uppercase tracking-wider text-[var(--muted)] mb-2">Catégorie</p>
        <div className="flex flex-wrap gap-2" data-testid="circle-category">
          {CIRCLE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              aria-pressed={category === c}
              data-testid={`circle-category-${c}`}
              className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                category === c
                  ? "bg-[var(--primary)] text-[#0A0A0F] border-[var(--primary)]"
                  : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]"
              }`}
            >
              {CIRCLE_CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-xs uppercase tracking-wider text-[var(--muted)] mb-2">Taille du groupe</p>
        <div className="flex flex-wrap gap-2" data-testid="circle-capacity">
          {CIRCLE_CAPACITIES.map((cap) => (
            <button
              key={cap}
              type="button"
              onClick={() => setCapacity(cap)}
              aria-pressed={capacity === cap}
              data-testid={`circle-capacity-${cap}`}
              className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                capacity === cap
                  ? "bg-[var(--secondary)] text-[#0A0A0F] border-[var(--secondary)]"
                  : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]"
              }`}
            >
              {capacityLabel(cap)}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-xs uppercase tracking-wider text-[var(--muted)] mb-2">Durée par personne</p>
        <div className="flex flex-wrap gap-2" data-testid="circle-duration">
          {CIRCLE_DURATIONS_MIN.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDuration(d)}
              aria-pressed={duration === d}
              data-testid={`circle-duration-${d}`}
              className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                duration === d
                  ? "bg-[var(--secondary)] text-[#0A0A0F] border-[var(--secondary)]"
                  : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]"
              }`}
            >
              {d} min
            </button>
          ))}
        </div>
      </div>

      {capacity !== 0 && (
        <label className="flex items-center gap-2 text-sm text-[var(--foreground)]">
          <input
            type="checkbox"
            checked={autoLaunch}
            onChange={(e) => setAutoLaunch(e.target.checked)}
            className="accent-[var(--primary)]"
          />
          Lancer automatiquement quand le groupe est complet
        </label>
      )}
      {capacity === 0 && (
        <p className="text-xs text-[var(--muted)]">
          Groupe illimité : tu lanceras la session manuellement quand tu seras prêt.
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400" data-testid="create-circle-error">
          {error}
        </p>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={submit}
          disabled={busy}
          className="btn-primary flex-1"
          data-testid="create-circle-submit"
        >
          {busy ? <Spinner size={16} /> : "Créer le cercle"}
        </button>
        <button type="button" onClick={() => setOpen(false)} disabled={busy} className="btn-secondary">
          Annuler
        </button>
      </div>
    </div>
  );
}
