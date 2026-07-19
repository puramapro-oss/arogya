import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSupabaseServer } from "@/lib/supabase-server";
import { AppHeader } from "@/components/layout/AppHeader";
import { HealthDisclaimerBanner } from "@/components/shared/HealthDisclaimerBanner";
import { EmptyState } from "@/components/ui/EmptyState";
import { CIRCLE_CATEGORY_LABELS, capacityLabel, type CircleCategory } from "@/lib/circles";
import { getAccessStatus } from "@/lib/subscription";
import { Sparkles } from "lucide-react";
import { CircleCard } from "./CircleCard";
import { CreateCircleForm } from "./CreateCircleForm";

export const metadata: Metadata = {
  title: "Cercles d'intention",
  description: "Soins intentionnels collectifs en live mondial, sans limite de participants.",
};

export const dynamic = "force-dynamic";

interface OpenCircleRow {
  id: string;
  category: CircleCategory;
  capacity: number;
  status: "open" | "live";
  duration_per_person_min: number;
  circle_participants: { count: number }[];
}

export default async function CerclesPage() {
  const supabase = await getSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/cercles");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();

  const access = await getAccessStatus(supabase, user.id);

  const { data: circles } = await supabase
    .from("circles")
    .select("id, category, capacity, status, duration_per_person_min, circle_participants(count)")
    .in("status", ["open", "live"])
    .order("created_at", { ascending: false })
    .limit(60);

  const rows = (circles ?? []) as unknown as OpenCircleRow[];

  return (
    <>
      <AppHeader
        displayName={(profile as { full_name?: string } | null)?.full_name ?? user.email?.split("@")[0] ?? "Toi"}
        email={user.email}
      />
      <main id="main-content" className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold text-[var(--foreground)]">Cercles d&apos;intention</h1>
          <p className="text-[var(--muted)] max-w-2xl">
            Rejoins un cercle ouvert ou crée le tien. Expérience spirituelle collective, volontaire
            et anonyme.
          </p>
          <HealthDisclaimerBanner />
        </header>

        <CreateCircleForm disabled={!access.canAct} />

        {rows.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="Aucun cercle ouvert pour l'instant"
            description="Sois le premier à en créer un — quelqu'un te rejoindra."
          />
        ) : (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {rows.map((c) => (
              <CircleCard
                key={c.id}
                id={c.id}
                categoryLabel={CIRCLE_CATEGORY_LABELS[c.category]}
                capacityLabel={capacityLabel(c.capacity)}
                participantCount={c.circle_participants?.[0]?.count ?? 0}
                capacity={c.capacity}
                status={c.status}
                durationPerPersonMin={c.duration_per_person_min}
                disabled={!access.canAct}
              />
            ))}
          </section>
        )}
      </main>
    </>
  );
}
