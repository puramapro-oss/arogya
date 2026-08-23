/**
 * POST /api/legal/cookie-consent — synchronise en base le choix de cookies d'un
 * utilisateur authentifié. Le bandeau cookies fonctionnel d'AROGYA (`CookieBanner.tsx`)
 * reste en localStorage uniquement (2 choix, pas de compte requis) — cette route sert
 * les futurs usages du socle NIYAMA (`CookieConsentBanner`, 3 choix + sync), pas encore
 * branchée ici tant que le bandeau existant reste la seule UI cookies de l'app.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseServer } from "@/lib/supabase-server";
import { checkRateLimit } from "@/lib/rate-limit";

const bodySchema = z.object({
  mesure: z.boolean(),
  marketing: z.boolean(),
});

export async function POST(req: NextRequest) {
  const supabase = await getSupabaseServer(req);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // Visiteur anonyme : le choix reste en localStorage seul, rien à synchroniser.
  if (!user) return NextResponse.json({ ok: true, synced: false });

  const rate = await checkRateLimit(`cookie-consent:${user.id}`);
  if (!rate.success) {
    return NextResponse.json({ error: "Trop de demandes, réessaie dans une minute." }, { status: 429 });
  }

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const { error } = await supabase.from("cookie_consents").upsert(
    {
      user_id: user.id,
      necessaire: true,
      mesure: parsed.data.mesure,
      marketing: parsed.data.marketing,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );

  if (error) {
    return NextResponse.json({ error: "Enregistrement impossible.", debug: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, synced: true });
}
