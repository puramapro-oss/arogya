/**
 * POST /api/circles/[id]/ressenti
 *   Retour post-session (BRIEF §1.10). Aucun score, aucun jugement.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseServer } from "@/lib/supabase-server";
import { checkRateLimit } from "@/lib/rate-limit";

const schema = z.object({ ressenti: z.string().trim().max(1000).optional() });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await getSupabaseServer(req);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const rate = await checkRateLimit(`circles-ressenti:${user.id}`);
  if (!rate.success) {
    return NextResponse.json({ error: "Trop de demandes, réessaie dans une minute." }, { status: 429 });
  }

  const json = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(json ?? {});
  if (!parsed.success) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });

  await supabase.from("circle_sessions").insert({
    circle_id: id,
    user_id: user.id,
    ressenti: parsed.data.ressenti ?? null,
  });

  return NextResponse.json({ ok: true });
}
