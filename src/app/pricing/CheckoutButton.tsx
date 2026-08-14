"use client";

import { useState } from "react";
import type { BillingPeriod } from "@/lib/stripe";

export function CheckoutButton({
  period,
  highlighted,
  returnUrl,
}: {
  period: BillingPeriod;
  highlighted: boolean;
  returnUrl?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ period, returnUrl, idempotencyKey: crypto.randomUUID() }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setError(data.error ?? "Création du paiement impossible.");
        setBusy(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Connexion impossible.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={start}
        disabled={busy}
        className={`w-full text-center px-5 py-3 rounded-full font-medium transition-opacity disabled:opacity-60 hover:opacity-90 ${
          highlighted ? "bg-[var(--primary)] text-[#0A0A0F]" : "bg-[var(--secondary)] text-[#0A0A0F]"
        }`}
      >
        {busy ? "Redirection…" : "Démarrer mon essai"}
      </button>
      {error && (
        <p role="alert" className="text-xs text-red-600 text-center">
          {error}
        </p>
      )}
    </div>
  );
}
