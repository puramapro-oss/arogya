import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/routes";
import { getSupabaseServer } from "@/lib/supabase-server";
import { OnboardingFlow } from "./OnboardingFlow";

export const metadata: Metadata = {
  title: "Bienvenue chez AROGYA",
  description: "Quelques questions pour commencer ton parcours.",
  robots: { index: false, follow: false },
};

export default async function OnboardingPage() {
  const supabase = await getSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`${ROUTES.login}?next=${ROUTES.onboarding}`);
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, tutorial_completed")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.tutorial_completed === true) {
    redirect(ROUTES.dashboard);
  }

  return <OnboardingFlow defaultName={profile?.full_name ?? ""} />;
}
