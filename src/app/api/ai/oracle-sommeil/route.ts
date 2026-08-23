/**
 * POST /api/ai/oracle-sommeil
 *   Body: { conversationId?: string, message: string }
 *   Crée une conversation (context='sleep_oracle') si absente, persiste les
 *   deux messages, appelle Claude avec le cadre sécurité strict (jamais de
 *   diagnostic). Gating : bloqué en mode promenade (essai expiré sans abo).
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseServer } from "@/lib/supabase-server";
import { askClaudeDetailed } from "@/lib/claude";
import { ORACLE_SOMMEIL_SYSTEM_PROMPT, ORACLE_SOMMEIL_CONTEXT } from "@/lib/oracle-sommeil";
import { getAccessStatus } from "@/lib/subscription";
import { checkRateLimit } from "@/lib/rate-limit";
import { detectDistress, DISTRESS_SAFETY_MESSAGE } from "@/lib/distress-detection";

const schema = z.object({
  conversationId: z.string().uuid().optional(),
  message: z.string().trim().min(1).max(4000),
});

interface MessageRow {
  role: "user" | "assistant" | "system";
  content: string;
}

export async function POST(req: NextRequest) {
  const supabase = await getSupabaseServer(req);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const access = await getAccessStatus(supabase, user.id);
  if (!access.canAct) {
    return NextResponse.json(
      {
        error:
          "Ton essai est terminé. Abonne-toi pour continuer à parler à l'Oracle du Sommeil.",
        code: "promenade",
      },
      { status: 403 }
    );
  }

  const rate = await checkRateLimit(user.id);
  if (!rate.success) {
    return NextResponse.json(
      { error: "Trop de messages envoyés d'un coup — respire, réessaie dans une minute." },
      { status: 429 }
    );
  }

  const json = await req.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Message invalide." }, { status: 400 });
  }

  let conversationId = parsed.data.conversationId;

  if (!conversationId) {
    const { data: conv, error: convErr } = await supabase
      .from("conversations")
      .insert({
        user_id: user.id,
        context: ORACLE_SOMMEIL_CONTEXT,
        title: parsed.data.message.slice(0, 60),
      })
      .select("id")
      .single();
    if (convErr || !conv) {
      return NextResponse.json({ error: "Impossible de démarrer la conversation." }, { status: 500 });
    }
    conversationId = conv.id;
  } else {
    const { data: owned } = await supabase
      .from("conversations")
      .select("id")
      .eq("id", conversationId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!owned) {
      return NextResponse.json({ error: "Conversation introuvable." }, { status: 404 });
    }
  }

  await supabase.from("messages").insert({
    conversation_id: conversationId,
    user_id: user.id,
    role: "user",
    content: parsed.data.message,
  });

  // Détection de détresse AVANT tout appel IA — déterministe, ne dépend pas
  // du comportement du LLM (cf lib/distress-detection.ts).
  if (detectDistress(parsed.data.message)) {
    await supabase.from("messages").insert({
      conversation_id: conversationId,
      user_id: user.id,
      role: "assistant",
      content: DISTRESS_SAFETY_MESSAGE,
    });
    await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId);
    return NextResponse.json({ conversationId, reply: DISTRESS_SAFETY_MESSAGE });
  }

  const { data: history } = await supabase
    .from("messages")
    .select("role, content")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .limit(20);

  const messages = ((history ?? []) as MessageRow[])
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

  try {
    const result = await askClaudeDetailed({
      tier: "main",
      systemPrompt: ORACLE_SOMMEIL_SYSTEM_PROMPT,
      messages,
      maxTokens: 1024,
      userId: user.id,
    });

    await supabase.from("messages").insert({
      conversation_id: conversationId,
      user_id: user.id,
      role: "assistant",
      content: result.text,
      model_used: result.model,
      tokens_input: result.inputTokens,
      tokens_output: result.outputTokens,
    });

    await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId);

    return NextResponse.json({ conversationId, reply: result.text });
  } catch (error) {
    return NextResponse.json(
      {
        error: "L'Oracle n'a pas pu répondre. Réessaie dans un instant.",
        debug: error instanceof Error ? error.message : "unknown",
      },
      { status: 500 }
    );
  }
}
