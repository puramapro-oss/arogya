"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * État persisté dans localStorage, SSR-safe (retourne `initialValue` tant
 * que non monté côté client — évite un hydration mismatch).
 */
export function useLocalStorage<T>(key: string, initialValue: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(initialValue);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw !== null) setValue(JSON.parse(raw) as T);
    } catch {
      // localStorage indisponible (mode privé strict, quota...) — reste sur initialValue.
    }
    setHydrated(true);
  }, [key]);

  const setPersisted = useCallback(
    (next: T) => {
      setValue(next);
      if (!hydrated) return;
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // idem — échec silencieux, l'état en mémoire reste correct pour la session.
      }
    },
    [key, hydrated]
  );

  return [value, setPersisted];
}
