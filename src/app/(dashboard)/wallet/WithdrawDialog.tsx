"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { WALLET_MIN_WITHDRAW_CENTS } from "@/lib/constants";
import { formatPriceEUR } from "@/lib/utils";

interface WithdrawDialogProps {
  availableCents: number;
}

export function WithdrawDialog({ availableCents }: WithdrawDialogProps) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [iban, setIban] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const { run, loading, error, done } = useAsyncAction("/api/wallet/withdraw");

  const canWithdraw = availableCents >= WALLET_MIN_WITHDRAW_CENTS;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const amountCents = Math.round(parseFloat(amount.replace(",", ".")) * 100);
    if (!Number.isFinite(amountCents) || amountCents < WALLET_MIN_WITHDRAW_CENTS) {
      setFormError(`Montant minimum : ${formatPriceEUR(WALLET_MIN_WITHDRAW_CENTS)}.`);
      return;
    }
    if (amountCents > availableCents) {
      setFormError("Ce montant dépasse ton solde disponible.");
      return;
    }
    await run({ amountCents, iban: iban.trim() });
  }

  if (!open) {
    return (
      <Button
        variant="outline"
        size="sm"
        data-testid="wallet-withdraw-open"
        disabled={!canWithdraw}
        onClick={() => setOpen(true)}
      >
        {canWithdraw ? "Retirer" : `Minimum ${formatPriceEUR(WALLET_MIN_WITHDRAW_CENTS)} dispo`}
      </Button>
    );
  }

  if (done) {
    return (
      <div className="glass p-4 text-sm text-[var(--secondary-text)]" data-testid="wallet-withdraw-success">
        Demande de retrait envoyée. Traitement sous quelques jours ouvrés.
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="glass p-4 space-y-3"
      data-testid="wallet-withdraw-form"
    >
      <p className="text-xs text-[var(--muted)]">
        Disponible : {formatPriceEUR(availableCents)}
      </p>
      <Input
        label="Montant (€)"
        inputMode="decimal"
        placeholder="5.00"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        data-testid="wallet-withdraw-amount"
      />
      <Input
        label="IBAN"
        placeholder="FR76 XXXX XXXX XXXX XXXX XXXX XXX"
        value={iban}
        onChange={(e) => setIban(e.target.value)}
        data-testid="wallet-withdraw-iban"
      />
      {(formError || error) && (
        <p className="text-xs text-red-600 dark:text-red-400" role="alert" data-testid="wallet-withdraw-error">
          {formError ?? error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={loading} data-testid="wallet-withdraw-submit">
          Confirmer
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
          Annuler
        </Button>
      </div>
    </form>
  );
}
