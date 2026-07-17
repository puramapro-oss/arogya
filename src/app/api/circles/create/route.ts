/**
 * POST /api/circles/create
 *   Crée un cercle d'intention + inscrit le créateur comme premier participant.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseServer } from "@/lib/supabase-server";
import { getAccessStatus } from "@/lib/subscription";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  CIRCLE_CATEGORIES,
  CIRCLE_CAPACITIES,
  CIRCLE_DURATIONS_MIN,
  CIRCLE_ROTATION_MODES,
} from "@/lib/circles";

const schema = z.object({
  category: z.enum(CIRCLE_CATEGORIES),
  capacity: z.number().refine((v) => (CIRCLE_CAPACITIES as readonly number[]).includes(v)),
  durationPerPersonMin: z.number().refine((v) => (CIRCLE_DURATIONS_MIN as readonly number[]).includes(v)),
  rotationMode: z.enum(CIRCLE_ROTATION_MODES).default("auto"),
  autoLaunch: z.boolean().default(true),
  intention: z.string().trim().max(200).optional(),
});

export async function POST(req: NextRequest) {
  const supabase = await getSupabaseServer(req);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const access = await getAccessStatus(supabase, user.id);
  if (!access.canAct) {
    return NextResponse.json(
      { error: "Ton essai est terminé. Abonne-toi pour créer un cercle.", code: "promenade" },
      { status: 403 }
    );
  }

  const rate = await checkRateLimit(user.id);
  if (!rate.success) {
    return NextResponse.json({ error: "Trop de créations d'un coup, réessaie dans une minute." }, { status: 429 });
  }

  const json = await req.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Paramètres de cercle invalides." }, { status: 400 });
  }

  const { category, capacity, durationPerPersonMin, rotationMode, autoLaunch, intention } = parsed.data;

  // Illimité (0) = jamais d'auto-launch par remplissage, toujours manuel.
  const effectiveAutoLaunch = capacity === 0 ? false : autoLaunch;

  const { data: circle, error: circleErr } = await supabase
    .from("circles")
    .insert({
      creator_id: user.id,
      category,
      capacity,
      duration_per_person_min: durationPerPersonMin,
      rotation_mode: rotationMode,
      auto_launch: effectiveAutoLaunch,
      status: "open",
    })
    .select("id")
    .single();

  if (circleErr || !circle) {
    return NextResponse.json({ error: "Création du cercle impossible." }, { status: 500 });
  }

  await supabase.from("circle_participants").insert({
    circle_id: circle.id,
    user_id: user.id,
    turn_order: 0,
    intention: intention ?? null,
  });

  return NextResponse.json({ id: circle.id });
}
