import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSupabaseServer } from "@/lib/supabase-server";
import { AppHeader } from "@/components/layout/AppHeader";
import { HealthDisclaimerBanner } from "@/components/shared/HealthDisclaimerBanner";
import { getAccessStatus } from "@/lib/subscription";
import { ORACLE_SOMMEIL_CONTEXT } from "@/lib/oracle-sommeil";
import { OracleChat, type OracleMessage } from "./OracleChat";

export const metadata: Metadata = {
  title: "Oracle du sommeil",
  description: "Toutes tes questions sur le sommeil, sans jargon, sans jugement.",
};

export const dynamic = "force-dynamic";

interface MessageRow {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  created_at: string;
}

export default async function OracleSommeilPage() {
  const supabase = await getSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/oracle-sommeil");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();

  const access = await getAccessStatus(supabase, user.id);

  const { data: conversation } = await supabase
    .from("conversations")
    .select("id")
    .eq("user_id", user.id)
    .eq("context", ORACLE_SOMMEIL_CONTEXT)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let initialMessages: OracleMessage[] = [];
  if (conversation) {
    const { data: rows } = await supabase
      .from("messages")
      .select("id, role, content, created_at")
      .eq("conversation_id", conversation.id)
      .order("created_at", { ascending: true });
    initialMessages = ((rows ?? []) as MessageRow[])
      .filter((m) => m.role !== "system")
      .map((m) => ({ id: m.id, role: m.role as "user" | "assistant", content: m.content }));
  }

  return (
    <>
      <AppHeader
        displayName={(profile as { full_name?: string } | null)?.full_name ?? user.email?.split("@")[0] ?? "Toi"}
        email={user.email}
      />
      <main id="main-content" className="max-w-3xl mx-auto px-4 sm:px-6 py-8 h-[calc(100vh-73px)] flex flex-col">
        <header className="mb-4">
          <h1 className="text-2xl font-semibold text-[var(--foreground)]">Oracle du sommeil</h1>
          <HealthDisclaimerBanner />
        </header>
        <OracleChat
          conversationId={conversation?.id ?? null}
          initialMessages={initialMessages}
          canAct={access.canAct}
        />
      </main>
    </>
  );
}
