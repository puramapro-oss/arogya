import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Hors ligne",
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="glass max-w-md w-full p-10 flex flex-col items-center gap-4">
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center text-2xl font-bold text-[#0A0A0F]"
          style={{ background: "var(--gradient-primary)" }}
          aria-hidden
        >
          {"AROGYA".charAt(0)}
        </div>
        <h1 className="text-2xl font-semibold text-[var(--foreground)]">Pas de connexion</h1>
        <p className="text-sm text-[var(--muted)]">
          Cette page a besoin d&apos;internet. Reconnecte-toi et réessaie — tes cercles et ton
          historique t&apos;attendent.
        </p>
      </div>
    </main>
  );
}
