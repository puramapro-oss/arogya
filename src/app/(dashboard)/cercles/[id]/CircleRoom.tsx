"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { getSupabaseBrowser, SUPABASE_PUBLIC_SCHEMA } from "@/lib/supabase";
import { ParticleBackground } from "@/components/shared/ParticleBackground";
import { Badge } from "@/components/ui/Badge";
import { Spinner } from "@/components/ui/Spinner";
import { INTENTION_PHRASES, type CircleStatus } from "@/lib/circles";
import { CircleLivePanel } from "./CircleLivePanel";
import { CircleClosedPanel } from "./CircleClosedPanel";

export interface CircleParticipant {
  id: string;
  userId: string;
  turnOrder: number;
  intention: string | null;
  leftAt: string | null;
  firstName: string;
}

interface CircleRoomProps {
  circleId: string;
  categoryLabel: string;
  capacity: number;
  durationPerPersonMin: number;
  status: CircleStatus;
  currentTurnIndex: number;
  currentTurnStartedAt: string | null;
  creatorId: string;
  initialParticipants: CircleParticipant[];
  currentUserId: string;
}

export function CircleRoom({
  circleId,
  categoryLabel,
  capacity: _capacity,
  durationPerPersonMin,
  status: initialStatus,
  currentTurnIndex: initialTurnIndex,
  currentTurnStartedAt: initialTurnStartedAt,
  creatorId,
  initialParticipants,
  currentUserId,
}: CircleRoomProps) {
  const router = useRouter();
  const [status, setStatus] = useState<CircleStatus>(initialStatus);
  const [turnIndex, setTurnIndex] = useState(initialTurnIndex);
  const [turnStartedAt, setTurnStartedAt] = useState(initialTurnStartedAt);
  const [participants, setParticipants] = useState(initialParticipants);
  const [now, setNow] = useState(() => Date.now());
  const [ressenti, setRessenti] = useState("");
  const [ressentiSent, setRessentiSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showSafety, setShowSafety] = useState(false);

  const activeParticipants = useMemo(() => participants.filter((p) => !p.leftAt), [participants]);
  const isCreator = creatorId === currentUserId;
  const isParticipant = activeParticipants.some((p) => p.userId === currentUserId);
  const current = activeParticipants[turnIndex] ?? null;
  const isMyTurn = current?.userId === currentUserId;

  // Tick local pour le compte à rebours — la vérité serveur reste le CRON,
  // ceci n'est qu'un affichage optimiste.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const secondsLeft = turnStartedAt
    ? Math.max(0, durationPerPersonMin * 60 - Math.floor((now - new Date(turnStartedAt).getTime()) / 1000))
    : null;

  // Realtime : la room entière suit le même minuteur (BRIEF §1.9 sync centrale).
  useEffect(() => {
    const supabase = getSupabaseBrowser();
    const channel = supabase
      .channel(`circle-${circleId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: SUPABASE_PUBLIC_SCHEMA, table: "circles", filter: `id=eq.${circleId}` },
        (
          payload: RealtimePostgresChangesPayload<{
            status: CircleStatus;
            current_turn_index: number;
            current_turn_started_at: string | null;
          }>
        ) => {
          const row = payload.new as {
            status: CircleStatus;
            current_turn_index: number;
            current_turn_started_at: string | null;
          };
          setStatus(row.status);
          setTurnIndex(row.current_turn_index);
          setTurnStartedAt(row.current_turn_started_at);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: SUPABASE_PUBLIC_SCHEMA,
          table: "circle_participants",
          filter: `circle_id=eq.${circleId}`,
        },
        async () => {
          const { data } = await supabase
            .from("circle_participants")
            .select("id, user_id, turn_order, intention, left_at, profiles(full_name)")
            .eq("circle_id", circleId)
            .order("turn_order", { ascending: true });
          if (data) {
            setParticipants(
              (data as unknown as Array<{
                id: string;
                user_id: string;
                turn_order: number;
                intention: string | null;
                left_at: string | null;
                profiles: { full_name: string | null } | null;
              }>).map((p) => ({
                id: p.id,
                userId: p.user_id,
                turnOrder: p.turn_order,
                intention: p.intention,
                leftAt: p.left_at,
                firstName: (p.profiles?.full_name ?? "Anonyme").split(" ")[0],
              }))
            );
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [circleId]);

  const launch = useCallback(async () => {
    setBusy(true);
    await fetch(`/api/circles/${circleId}/launch`, { method: "POST" });
    setBusy(false);
  }, [circleId]);

  const leave = useCallback(async () => {
    setBusy(true);
    await fetch(`/api/circles/${circleId}/leave`, { method: "POST" });
    router.push("/cercles");
  }, [circleId, router]);

  const sendRessenti = useCallback(async () => {
    setBusy(true);
    await fetch(`/api/circles/${circleId}/ressenti`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ressenti: ressenti.trim() || undefined }),
    });
    setRessentiSent(true);
    setBusy(false);
  }, [circleId, ressenti]);

  const intentionPhrase = useMemo(
    () => INTENTION_PHRASES[turnIndex % INTENTION_PHRASES.length],
    [turnIndex]
  );

  const groupSize = activeParticipants.length;
  const displayMode = groupSize > 50 ? "large" : groupSize > 10 ? "medium" : "small";

  return (
    <main className="relative min-h-screen overflow-hidden flex flex-col" data-testid="circle-room">
      <ParticleBackground variant="focus" overlayOpacity={0.55} />

      <div className="relative z-10 flex-1 flex flex-col max-w-2xl mx-auto w-full px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">{categoryLabel}</p>
            <Badge variant={status === "live" ? "success" : status === "closed" ? "default" : "primary"}>
              {status === "live" ? "En direct" : status === "closed" ? "Terminé" : "En attente"}
            </Badge>
          </div>
          <button
            type="button"
            onClick={leave}
            disabled={busy}
            aria-label="Quitter le cercle"
            className="glass w-10 h-10 rounded-full flex items-center justify-center"
          >
            <LogOut size={16} strokeWidth={1.5} className="text-[var(--muted)]" />
          </button>
        </div>

        {status === "open" && (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-6">
            <p className="text-lg text-[var(--foreground)]" aria-live="polite">
              {groupSize} participant{groupSize > 1 ? "s" : ""} en attente
            </p>
            <ul className="flex flex-wrap justify-center gap-2">
              {activeParticipants.map((p) => (
                <li key={p.id} className="glass px-3 py-1.5 rounded-full text-sm text-[var(--foreground)]">
                  {p.firstName}
                </li>
              ))}
            </ul>
            {isCreator && (
              <button type="button" onClick={launch} disabled={busy || groupSize < 2} className="btn-primary">
                {busy ? <Spinner size={16} /> : groupSize < 2 ? "En attente d'un 2e participant" : "Lancer le cercle"}
              </button>
            )}
            {!isCreator && <p className="text-sm text-[var(--muted)]">En attente du lancement…</p>}
          </div>
        )}

        {status === "live" && current && (
          <CircleLivePanel
            currentFirstName={current.firstName}
            isMyTurn={isMyTurn}
            displayMode={displayMode}
            intentionPhrase={intentionPhrase}
            secondsLeft={secondsLeft}
            turnIndex={turnIndex}
            groupSize={groupSize}
            showSafety={showSafety}
            busy={busy}
            onToggleSafety={setShowSafety}
            onLeave={leave}
          />
        )}

        {status === "closed" && (
          <CircleClosedPanel
            isParticipant={isParticipant}
            ressenti={ressenti}
            ressentiSent={ressentiSent}
            busy={busy}
            onRessentiChange={setRessenti}
            onSend={sendRessenti}
          />
        )}
      </div>
    </main>
  );
}
