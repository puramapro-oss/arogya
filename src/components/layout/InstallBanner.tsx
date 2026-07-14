"use client";

import { useEffect, useState } from "react";
import { X, Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useLocalStorage } from "@/hooks/useLocalStorage";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * Bandeau d'installation PWA (Chrome/Edge/Android — capte `beforeinstallprompt`).
 * iOS Safari ne déclenche jamais cet event (limitation plateforme, pas un bug
 * ici) — instructions "Ajouter à l'écran d'accueil" spécifiques iOS différées,
 * hors scope de cette passe.
 */
export function InstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useLocalStorage("arogya_install_dismissed", false);

  useEffect(() => {
    function handler(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  if (dismissed || !deferredPrompt) return null;

  async function handleInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  }

  return (
    <div
      className="glass fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-sm z-40 p-4 flex items-center gap-3"
      data-testid="install-banner"
      role="complementary"
      aria-label="Installer AROGYA"
    >
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ background: "var(--gradient-primary)" }}
        aria-hidden="true"
      >
        <Download size={18} className="text-[#0A0A0F]" strokeWidth={1.5} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-[var(--foreground)]">Installer AROGYA</p>
        <p className="text-xs text-[var(--muted)]">Accès rapide depuis ton écran d&apos;accueil.</p>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <Button size="sm" onClick={handleInstall} data-testid="install-banner-accept">
          Installer
        </Button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Fermer"
          data-testid="install-banner-dismiss"
          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--surface)] transition-colors"
        >
          <X size={16} className="text-[var(--muted)]" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
