"use client";

import { Button } from "@/components/ui/Button";
import { useAsyncAction } from "@/hooks/useAsyncAction";

interface RedeemButtonProps {
  rewardId: string;
  affordable: boolean;
  eligible: boolean;
}

export function RedeemButton({ rewardId, affordable, eligible }: RedeemButtonProps) {
  const { run, loading, error, done } = useAsyncAction("/api/boutique/redeem");

  if (done) {
    return (
      <p className="text-xs text-[var(--secondary-text)]" data-testid="boutique-redeem-success">
        Récompense appliquée !
      </p>
    );
  }

  return (
    <div className="space-y-1">
      <Button
        size="sm"
        variant="secondary"
        loading={loading}
        disabled={!affordable || !eligible}
        onClick={() => run({ rewardId })}
        data-testid={`boutique-redeem-${rewardId}`}
      >
        {!eligible ? "Non applicable" : affordable ? "Échanger" : "Points insuffisants"}
      </Button>
      {error && (
        <p className="text-xs text-red-600 dark:text-red-400" role="alert" data-testid="boutique-redeem-error">
          {error}
        </p>
      )}
    </div>
  );
}
