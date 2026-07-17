/**
 * POST /api/circles/[id]/leave
 *   Sortie douce (BRIEF §1.11 "je ne me sens pas bien" ou sortie volontaire).
 *   Marque left_at — ne réassigne pas les turn_order (V1, cf task_plan.md).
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

  const rate = await checkRateLimit(`circles-leave:${user.id}`);
  if (!rate.success) {
    return NextResponse.json({ error: "Trop de demandes, réessaie dans une minute." }, { status: 429 });
  }

  await supabase
    .from("circle_participants")
    .update({ left_at: new Date().toISOString() })
    .eq("circle_id", id)
    .eq("user_id", user.id)
    .is("left_at", null);

  return NextResponse.json({ ok: true });
}
