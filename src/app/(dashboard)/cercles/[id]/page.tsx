import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSupabaseServer } from "@/lib/supabase-server";
import { CIRCLE_CATEGORY_LABELS, type CircleCategory, type CircleStatus } from "@/lib/circles";
import { CircleRoom, type CircleParticipant } from "./CircleRoom";

export const metadata: Metadata = { title: "Cercle en cours" };
export const dynamic = "force-dynamic";

interface CircleRow {
  id: string;
  category: CircleCategory;
  capacity: number;
  duration_per_person_min: number;
  status: CircleStatus;
  current_turn_index: number;
  current_turn_started_at: string | null;
  creator_id: string;
}

interface ParticipantRow {
  id: string;
  user_id: string;
  turn_order: number;
  intention: string | null;
  left_at: string | null;
  profiles: { full_name: string | null } | null;
}

export default async function CircleRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await getSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/cercles/${id}`);

  const { data: circle } = await supabase
    .from("circles")
    .select("id, category, capacity, duration_per_person_min, status, current_turn_index, current_turn_started_at, creator_id")
    .eq("id", id)
    .maybeSingle();

  if (!circle) notFound();
  const circleRow = circle as CircleRow;

  const { data: participants } = await supabase
    .from("circle_participants")
    .select("id, user_id, turn_order, intention, left_at, profiles(full_name)")
    .eq("circle_id", id)
    .order("turn_order", { ascending: true });

  const rows = ((participants ?? []) as unknown as ParticipantRow[]).map(
    (p): CircleParticipant => ({
      id: p.id,
      userId: p.user_id,
      turnOrder: p.turn_order,
      intention: p.intention,
      leftAt: p.left_at,
      firstName: (p.profiles?.full_name ?? "Anonyme").split(" ")[0],
    })
  );

  const isParticipant = rows.some((p) => p.userId === user.id);
  if (!isParticipant && circleRow.status !== "open") {
    // Cercle déjà lancé/fermé et jamais rejoint → pas d'accès à la room.
    redirect("/cercles");
  }

  return (
    <CircleRoom
      circleId={circleRow.id}
      categoryLabel={CIRCLE_CATEGORY_LABELS[circleRow.category]}
      capacity={circleRow.capacity}
      durationPerPersonMin={circleRow.duration_per_person_min}
      status={circleRow.status}
      currentTurnIndex={circleRow.current_turn_index}
      currentTurnStartedAt={circleRow.current_turn_started_at}
      creatorId={circleRow.creator_id}
      initialParticipants={rows}
      currentUserId={user.id}
    />
  );
}
