/**
 * POST /api/circles/[id]/join
 *   Rejoint un cercle ouvert. Auto-lance si capacité atteinte + auto_launch.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseServer } from "@/lib/supabase-server";
import { getAccessStatus } from "@/lib/subscription";
import { checkRateLimit } from "@/lib/rate-limit";

const schema = z.object({ intention: z.string().trim().max(200).optional() });

interface CircleRow {
  id: string;
  capacity: number;
  status: "open" | "live" | "closed";
  auto_launch: boolean;
  duration_per_person_min: number;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await getSupabaseServer(req);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const rate = await checkRateLimit(`circles-join:${user.id}`);
  if (!rate.success) {
    return NextResponse.json({ error: "Trop de demandes, réessaie dans une minute." }, { status: 429 });
  }

  const access = await getAccessStatus(supabase, user.id);
  if (!access.canAct) {
    return NextResponse.json(
      { error: "Ton essai est terminé. Abonne-toi pour rejoindre un cercle.", code: "promenade" },
      { status: 403 }
    );
  }

  const json = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(json ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const { data: circle } = await supabase
    .from("circles")
    .select("id, capacity, status, auto_launch, duration_per_person_min")
    .eq("id", id)
    .maybeSingle();
  const circleRow = circle as CircleRow | null;
  if (!circleRow) return NextResponse.json({ error: "Cercle introuvable." }, { status: 404 });
  if (circleRow.status !== "open") {
    return NextResponse.json({ error: "Ce cercle n'accepte plus de nouveaux participants." }, { status: 409 });
  }

  const { data: existing } = await supabase
    .from("circle_participants")
    .select("id")
    .eq("circle_id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (existing) {
    return NextResponse.json({ ok: true, alreadyJoined: true });
  }

  // RPC SECURITY DEFINER (migration 011) : le client RLS-scopé de l'appelant
  // ne voit pas encore les participants du cercle avant d'en être un lui-même
  // (policy `circle_participants_select_member`), donc un COUNT direct sous-
  // compte systématiquement à 0 pour un nouveau joiner. Le compte doit être
  // autoritatif côté serveur pour la capacité/l'ordre de tour/l'auto-launch.
  const { data: countData, error: countErr } = await supabase.rpc(
    "count_active_circle_participants",
    { p_circle_id: id }
  );
  if (countErr) {
    return NextResponse.json({ error: "Impossible de rejoindre le cercle." }, { status: 500 });
  }
  const currentCount = countData ?? 0;
  if (circleRow.capacity !== 0 && currentCount >= circleRow.capacity) {
    return NextResponse.json({ error: "Ce cercle est complet." }, { status: 409 });
  }

  const { error: insertErr } = await supabase.from("circle_participants").insert({
    circle_id: id,
    user_id: user.id,
    turn_order: currentCount,
    intention: parsed.data.intention ?? null,
  });
  if (insertErr) {
    return NextResponse.json({ error: "Impossible de rejoindre le cercle." }, { status: 500 });
  }

  // RPC SECURITY DEFINER (migration 012) : la policy `circles_update_creator`
  // n'autorise que le créateur à modifier sa ligne circles. Un joiner qui
  // déclenche l'auto-launch en atteignant la capacité n'est presque jamais
  // le créateur — un UPDATE via le client RLS-scopé de l'appelant affecterait
  // silencieusement 0 ligne. La fonction revérifie la capacité et lance de
  // façon atomique côté serveur (verrou FOR UPDATE, évite aussi une race
  // condition entre deux joins concurrents).
  const { data: launched } = await supabase.rpc("try_auto_launch_circle", {
    p_circle_id: id,
  });

  return NextResponse.json({ ok: true, launched: launched ?? false });
}
