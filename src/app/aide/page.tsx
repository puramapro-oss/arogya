import type { Metadata } from "next";
import { getSupabaseServer } from "@/lib/supabase-server";
import { HealthDisclaimerBanner } from "@/components/shared/HealthDisclaimerBanner";
import { FAQ_CATEGORIES } from "@/lib/faq";
import { FaqSearch } from "./FaqSearch";
import { SavChatWidget } from "./SavChatWidget";

export const metadata: Metadata = {
  title: "Aide",
  description: "FAQ AROGYA et support en direct — compte, abonnement, cercles, wallet, confidentialité.",
};

export const dynamic = "force-dynamic";

export default async function AidePage() {
  const supabase = await getSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-16 space-y-12">
      <header className="text-center space-y-3">
        <h1 className="text-3xl sm:text-4xl font-semibold text-[var(--foreground)]">Aide</h1>
        <p className="text-[var(--muted)]">
          Réponses aux questions fréquentes, ou discute directement avec le support.
        </p>
      </header>

      <FaqSearch categories={FAQ_CATEGORIES} />

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-[var(--foreground)]">Toujours bloqué ?</h2>
        <SavChatWidget isAuthed={!!user} />
        <HealthDisclaimerBanner />
      </section>
    </main>
  );
}
