"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui/Spinner";

type Step = "idle" | "retention" | "confirming-cancel";

export function AbonnementActions({ canceled }: { canceled: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("idle");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openPortal() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/portal", { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setError(data.error ?? "Portail indisponible.");
        setBusy(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Connexion impossible.");
      setBusy(false);
    }
  }

  async function acceptRetention() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acceptRetention: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Impossible d'appliquer l'offre.");
        setBusy(false);
        return;
      }
      setStep("idle");
      router.refresh();
    } catch {
      setError("Connexion impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmCancel() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acceptRetention: false }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Annulation impossible.");
        setBusy(false);
        return;
      }
      setStep("idle");
      router.refresh();
    } catch {
      setError("Connexion impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function reactivate() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/reactivate", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Réactivation impossible.");
        setBusy(false);
        return;
      }
      router.refresh();
    } catch {
      setError("Connexion impossible.");
    } finally {
      setBusy(false);
    }
  }

  if (canceled) {
    return (
      <div className="space-y-3 pt-2 border-t border-[var(--border)]">
        <button type="button" onClick={reactivate} disabled={busy} className="btn-primary w-full">
          {busy ? <Spinner size={16} /> : "Reprendre mon abonnement"}
        </button>
        {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400 text-center">{error}</p>}
      </div>
    );
  }

  if (step === "retention") {
    return (
      <div className="space-y-3 pt-2 border-t border-[var(--border)]">
        <p className="text-sm font-medium text-[var(--foreground)]">
          Avant de partir : -50% à vie sur ton abonnement ?
        </p>
        <p className="text-xs text-[var(--muted)]">
          Applicable immédiatement, sans limite de durée, tant que tu restes abonné.
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={acceptRetention} disabled={busy} className="btn-primary flex-1">
            {busy ? <Spinner size={16} /> : "Oui, -50% à vie"}
          </button>
          <button
            type="button"
            onClick={() => setStep("confirming-cancel")}
            disabled={busy}
            className="btn-secondary flex-1"
          >
            Non merci
          </button>
        </div>
        {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400 text-center">{error}</p>}
      </div>
    );
  }

  if (step === "confirming-cancel") {
    return (
      <div className="space-y-3 pt-2 border-t border-[var(--border)]">
        <p className="text-sm font-medium text-[var(--foreground)]">
          Confirmer l&apos;annulation ?
        </p>
        <p className="text-xs text-[var(--muted)]">
          Tu gardes l&apos;accès complet jusqu&apos;à la fin de la période déjà payée.
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={confirmCancel} disabled={busy} className="btn-secondary flex-1">
            {busy ? <Spinner size={16} /> : "Confirmer l'annulation"}
          </button>
          <button type="button" onClick={() => setStep("idle")} disabled={busy} className="btn-primary flex-1">
            Garder mon abonnement
          </button>
        </div>
        {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400 text-center">{error}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-[var(--border)]">
      <button type="button" onClick={openPortal} disabled={busy} className="btn-secondary flex-1">
        {busy ? <Spinner size={16} /> : "Gérer facturation"}
      </button>
      <button
        type="button"
        onClick={() => setStep("retention")}
        disabled={busy}
        className="text-sm text-red-600 dark:text-red-400 underline flex-1 sm:flex-none sm:self-center"
      >
        Annuler mon abonnement
      </button>
      {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400 text-center w-full">{error}</p>}
    </div>
  );
}
