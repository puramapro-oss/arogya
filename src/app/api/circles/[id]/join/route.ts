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
  const supabase = await getSupabaseServer();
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

  const { count } = await supabase
    .from("circle_participants")
    .select("id", { count: "exact", head: true })
    .eq("circle_id", id)
    .is("left_at", null);

  const currentCount = count ?? 0;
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

  const newCount = currentCount + 1;
  const shouldAutoLaunch =
    circleRow.auto_launch && circleRow.capacity !== 0 && newCount >= circleRow.capacity;

  if (shouldAutoLaunch) {
    await supabase
      .from("circles")
      .update({
        status: "live",
        started_at: new Date().toISOString(),
        current_turn_index: 0,
        current_turn_started_at: new Date().toISOString(),
      })
      .eq("id", id);
  }

  return NextResponse.json({ ok: true, launched: shouldAutoLaunch });
}
