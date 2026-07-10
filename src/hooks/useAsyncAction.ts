"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";

interface UseAsyncActionResult {
  run: (body: unknown) => Promise<void>;
  loading: boolean;
  error: string | null;
  done: boolean;
}

/**
 * POST JSON à `url`, gère loading/error/done + `router.refresh()` au succès.
 * Factorise le boilerplate répété par les formulaires d'action (retrait
 * wallet, échange boutique...) — cf /simplify 2026-07-10.
 */
export function useAsyncAction(url: string): UseAsyncActionResult {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const run = useCallback(
    async (body: unknown) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error ?? "Action impossible.");
          return;
        }
        setDone(true);
        router.refresh();
      } catch {
        setError("Erreur réseau, réessaie.");
      } finally {
        setLoading(false);
      }
    },
    [url, router]
  );

  return { run, loading, error, done };
}
