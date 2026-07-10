"use client";

import { useEffect } from "react";

/** Enregistre /sw.js une fois monté — no-op silencieux si non supporté (SSR, vieux navigateurs). */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Échec silencieux — l'app fonctionne normalement sans SW (juste pas de fallback offline).
    });
  }, []);

  return null;
}
