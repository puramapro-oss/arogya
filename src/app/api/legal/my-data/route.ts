/**
 * GET /api/legal/my-data — export complet des données personnelles au format JSON
 * (droit à la portabilité, art. 20 RGPD ; page « Ma mémoire »).
 *
 * Étend le socle générique avec les mêmes tables que `/api/rgpd/export` (déjà en
 * production) pour rester la seule source d'export complet — évite un second
 * export incomplet qui n'inclurait que les preuves d'acceptation légales.
 */
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseServer } from "@/lib/supabase-server";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const supabase = await getSupabaseServer(req);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const rate = await checkRateLimit(`legal-my-data:${user.id}`);
  if (!rate.success) {
    return NextResponse.json({ error: "Trop de demandes, réessaie dans une minute." }, { status: 429 });
  }

  const [
    { data: profile },
    { data: acceptances },
    { data: cookieConsent },
    { data: consents },
    { data: payments },
    { data: wallet },
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("legal_acceptances").select("doc_type, version, accepted_at").eq("user_id", user.id),
    supabase.from("cookie_consents").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("consents").select("*").eq("user_id", user.id),
    supabase.from("payments").select("*").eq("user_id", user.id),
    supabase.from("wallets").select("*").eq("user_id", user.id).maybeSingle(),
  ]);

  const exportPayload = {
    exportedAt: new Date().toISOString(),
    compte: { id: user.id, email: user.email, createdAt: user.created_at },
    profile: profile ?? null,
    acceptationsLegales: acceptances ?? [],
    consentementCookies: cookieConsent ?? null,
    consents: consents ?? [],
    payments: payments ?? [],
    wallet: wallet ?? null,
  };

  return new NextResponse(JSON.stringify(exportPayload, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="arogya-ma-memoire-${user.id}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
