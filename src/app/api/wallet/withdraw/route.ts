/**
 * POST /api/wallet/withdraw
 *   Demande de retrait IBAN (min 5€, CLAUDE.md §11 WALLET_MIN). Ne débite que
 *   le solde DISPONIBLE (exclut les primes encore verrouillées 30j, cf
 *   rétractation art. L221-28 3°). Volontairement pas de gate
 *   getAccessStatus() : retirer un solde déjà gagné (ex: commission
 *   parrainage) n'est pas une action "produit" à bloquer si l'essai est
 *   terminé — c'est l'argent de l'utilisateur.
 *
 * Débit + insert `withdrawals` en une seule transaction Postgres via
 * `wallet_request_withdrawal` (migration 007, verrou de ligne `FOR UPDATE`
 * avant calcul du disponible — rollback automatique natif si une étape
 * échoue, plus de recrédit applicatif compensatoire).
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSupabaseServer, getSupabaseServiceClient } from "@/lib/supabase-server";
import { checkRateLimit } from "@/lib/rate-limit";
import { encryptIban, isValidIban } from "@/lib/iban";
import { WALLET_MIN_WITHDRAW_CENTS } from "@/lib/constants";

const schema = z.object({
  amountCents: z.number().int().min(WALLET_MIN_WITHDRAW_CENTS),
  iban: z.string().trim().min(15).max(34).refine(isValidIban, "IBAN invalide."),
});

export async function POST(req: NextRequest) {
  const supabase = await getSupabaseServer(req);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

  const rate = await checkRateLimit(`wallet-withdraw:${user.id}`);
  if (!rate.success) {
    return NextResponse.json({ error: "Trop de demandes, réessaie dans une minute." }, { status: 429 });
  }

  const json = await req.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Montant ou IBAN invalide." },
      { status: 400 }
    );
  }
  const { amountCents, iban } = parsed.data;

  const service = getSupabaseServiceClient();

  const { data: withdrawalId, error: rpcErr } = await service.rpc("wallet_request_withdrawal", {
    p_user_id: user.id,
    p_amount_cents: amountCents,
    p_iban_encrypted: encryptIban(iban),
  });

  if (rpcErr) {
    const insufficient = rpcErr.message?.includes("insufficient_available_cash");
    return NextResponse.json(
      {
        error: insufficient
          ? "Solde disponible insuffisant — certaines primes sont encore verrouillées 30 jours (délai de rétractation)."
          : "Demande de retrait impossible, réessaie.",
        code: insufficient ? "insufficient_available_cash" : undefined,
      },
      { status: insufficient ? 400 : 500 }
    );
  }

  return NextResponse.json({ ok: true, withdrawalId });
}
