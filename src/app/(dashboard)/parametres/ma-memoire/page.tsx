import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSupabaseServer } from "@/lib/supabase-server";
import MaMemoirePage, { type LegalAcceptanceRow } from "@/lib/legal/components/MaMemoirePage";

export const metadata: Metadata = {
  title: "Ma mémoire",
  robots: { index: false, follow: false },
};

interface AcceptanceRawRow {
  doc_type: string;
  version: string;
  accepted_at: string;
}

export default async function MaMemoirePageRoute() {
  const supabase = await getSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/parametres/ma-memoire");

  const [{ data: acceptanceRows }, { data: deletionRequest }] = await Promise.all([
    supabase
      .from("legal_acceptances")
      .select("doc_type, version, accepted_at")
      .eq("user_id", user.id)
      .order("accepted_at", { ascending: false }),
    supabase
      .from("account_deletion_requests")
      .select("scheduled_for")
      .eq("user_id", user.id)
      .eq("status", "scheduled")
      .maybeSingle(),
  ]);

  const acceptations: LegalAcceptanceRow[] = ((acceptanceRows ?? []) as AcceptanceRawRow[]).map((row) => ({
    docType: row.doc_type,
    version: row.version,
    acceptedAt: row.accepted_at,
  }));

  return (
    <MaMemoirePage
      appName="AROGYA"
      acceptations={acceptations}
      deletionScheduledFor={deletionRequest?.scheduled_for ?? null}
    />
  );
}
