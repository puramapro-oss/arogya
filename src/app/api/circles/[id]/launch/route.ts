/**
 * POST /api/circles/[id]/launch
 *   Lancement manuel (créateur uniquement) — cercles illimités ou auto_launch=false.
 */
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseServer } from "@/lib/supabase-server";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await getSupabaseServer(_req);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const rate = await checkRateLimit(`circles-launch:${user.id}`);
  if (!rate.success) {
    return NextResponse.json({ error: "Trop de demandes, réessaie dans une minute." }, { status: 429 });
  }

  const { data: circle } = await supabase
    .from("circles")
    .select("id, creator_id, status")
    .eq("id", id)
    .maybeSingle();
  if (!circle) return NextResponse.json({ error: "Cercle introuvable." }, { status: 404 });
  if (circle.creator_id !== user.id) {
    return NextResponse.json({ error: "Seul le créateur peut lancer ce cercle." }, { status: 403 });
  }
  if (circle.status !== "open") {
    return NextResponse.json({ error: "Ce cercle a déjà démarré ou est terminé." }, { status: 409 });
  }

  const { count } = await supabase
    .from("circle_participants")
    .select("id", { count: "exact", head: true })
    .eq("circle_id", id)
    .is("left_at", null);

  if ((count ?? 0) < 2) {
    return NextResponse.json({ error: "Il faut au moins 2 participants pour lancer." }, { status: 409 });
  }

  await supabase
    .from("circles")
    .update({
      status: "live",
      started_at: new Date().toISOString(),
      current_turn_index: 0,
      current_turn_started_at: new Date().toISOString(),
    })
    .eq("id", id);

  return NextResponse.json({ ok: true });
}
