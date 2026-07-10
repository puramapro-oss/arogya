/**
 * CRON — Rotation collective des cercles live (BRIEF §1.4 + §1.9 "sync
 * temporelle centrale" : le serveur est seul juge du tour, jamais un client).
 *
 * À appeler toutes les 20-30s (n8n / Vercel Cron). Pour chaque cercle 'live'
 * dont le tour en cours dépasse duration_per_person_min, avance au
 * participant actif suivant (recalculé à chaque tick, résiste aux départs
 * en cours de session) ou clôture si c'était le dernier.
 */
import { type NextRequest, NextResponse } from "next/server";
import { assertCronAuth } from "@/lib/cron-auth";
import { getSupabaseServiceClient } from "@/lib/supabase-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface LiveCircleRow {
  id: string;
  duration_per_person_min: number;
  current_turn_index: number;
  current_turn_started_at: string;
}

export async function GET(request: NextRequest) {
  return run(request);
}
export async function POST(request: NextRequest) {
  return run(request);
}

async function run(request: NextRequest) {
  const authError = assertCronAuth(request);
  if (authError) return authError;

  const service = getSupabaseServiceClient();

  const { data: liveCircles, error } = await service
    .from("circles")
    .select("id, duration_per_person_min, current_turn_index, current_turn_started_at")
    .eq("status", "live")
    .not("current_turn_started_at", "is", null)
    .limit(500);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let advanced = 0;
  let closed = 0;

  for (const circle of (liveCircles ?? []) as LiveCircleRow[]) {
    const elapsedMs = Date.now() - new Date(circle.current_turn_started_at).getTime();
    if (elapsedMs < circle.duration_per_person_min * 60 * 1000) continue;

    const { data: activeParticipants } = await service
      .from("circle_participants")
      .select("id")
      .eq("circle_id", circle.id)
      .is("left_at", null)
      .order("turn_order", { ascending: true });

    const activeCount = activeParticipants?.length ?? 0;
    const nextIndex = circle.current_turn_index + 1;

    if (activeCount === 0 || nextIndex >= activeCount) {
      await service
        .from("circles")
        .update({ status: "closed", ended_at: new Date().toISOString() })
        .eq("id", circle.id);
      closed += 1;
    } else {
      await service
        .from("circles")
        .update({ current_turn_index: nextIndex, current_turn_started_at: new Date().toISOString() })
        .eq("id", circle.id);
      advanced += 1;
    }
  }

  return NextResponse.json({ ok: true, checked: liveCircles?.length ?? 0, advanced, closed });
}
