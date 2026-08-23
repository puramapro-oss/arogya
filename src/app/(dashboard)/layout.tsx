import { getSupabaseServer } from "@/lib/supabase-server";
import { computeDocsEnAttente, type LegalDocType } from "@/lib/legal";
import LegalReacceptanceGateWrapper from "@/components/legal/LegalReacceptanceGateWrapper";

interface AcceptanceRow {
  doc_type: LegalDocType;
  version: string;
}

/**
 * Layout partagé du groupe `(dashboard)` — n'ajoute aucun segment d'URL, mais s'applique
 * à toutes les pages privées de l'app. Monte `LegalReacceptanceGate` (NIYAMA-BRIEF.md §1) :
 * bloque l'accès tant qu'une nouvelle version de CGU/CGV/confidentialité publiée après la
 * dernière acceptation de l'utilisateur n'a pas été ré-acceptée. Middleware garantit déjà
 * que ces routes sont auth-only (`src/middleware.ts`), mais on reste défensif si `user` est
 * absent (edge case SSR) : on ne bloque jamais l'app pour un utilisateur non identifiable ici.
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await getSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let docsEnAttente: LegalDocType[] = [];

  if (user) {
    const { data: rows } = await supabase
      .from("legal_acceptances")
      .select("doc_type, version")
      .eq("user_id", user.id)
      .order("accepted_at", { ascending: false });

    const latestByType = new Map<LegalDocType, string>();
    ((rows ?? []) as AcceptanceRow[]).forEach((row) => {
      if (!latestByType.has(row.doc_type)) {
        latestByType.set(row.doc_type, row.version);
      }
    });

    const dernieresAcceptations = Object.fromEntries(latestByType) as Partial<
      Record<LegalDocType, string>
    >;

    // "mentions" est informatif (jamais soumis à acceptation explicite — ni à l'inscription
    // via `recordLegalAcceptance()` dans SignupForm.tsx, ni ailleurs dans ce repo : grep sur
    // `docType: "mentions"` = 0 résultat). L'inclure ferait apparaître un gate qu'aucun
    // utilisateur ne peut jamais lever → on le retire du périmètre de ré-acceptation, comme
    // le fait déjà `LegalAcceptanceNotice` à l'inscription (cgu/cgv/confidentialite only).
    docsEnAttente = computeDocsEnAttente(dernieresAcceptations).filter(
      (doc) => doc !== "mentions"
    );
  }

  return (
    <>
      {docsEnAttente.length > 0 && (
        <LegalReacceptanceGateWrapper appName="AROGYA" docsEnAttente={docsEnAttente} />
      )}
      {children}
    </>
  );
}
