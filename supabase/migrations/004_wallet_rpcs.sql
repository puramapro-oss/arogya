-- =============================================================================
-- Migration 004 — RPCs wallet atomiques (crédit/débit cash+points)
-- =============================================================================
-- Bug trouvé 2026-07-10 : le webhook Stripe (maybeCreateReferralCommission)
-- insérait une ligne dans wallet_transactions mais ne mettait JAMAIS à jour
-- l'agrégat wallets.cash_balance_cents — la commission était invisible sur
-- /wallet malgré la ligne d'historique. Fix : toute écriture wallet passe
-- désormais par une RPC SECURITY DEFINER qui fait les deux atomiquement
-- (même pattern que arogya.karma_credit_pool, cf lib/karma.ts).
--
-- `locked_until` (nouvelle colonne) : la prime de parrainage est visible
-- immédiatement dans cash_balance_cents (CLAUDE.md §9.5) mais son retrait est
-- bloqué 30 jours (rétractation art. L221-28 3°). wallet_available_cash_cents()
-- exclut les crédits encore verrouillés du solde retirable.

ALTER TABLE arogya.wallet_transactions ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_wallet_tx_locked
  ON arogya.wallet_transactions(user_id, locked_until)
  WHERE locked_until IS NOT NULL;

CREATE OR REPLACE FUNCTION arogya.wallet_credit_cash(
  p_user_id uuid,
  p_amount_cents integer,
  p_reason text,
  p_locked_until timestamptz DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = arogya, pg_temp
AS $$
BEGIN
  IF p_amount_cents <= 0 THEN
    RAISE EXCEPTION 'wallet_credit_cash: amount must be positive';
  END IF;

  INSERT INTO arogya.wallet_transactions (user_id, type, amount, currency, reason, locked_until)
  VALUES (p_user_id, 'credit_cash', p_amount_cents, 'eur', p_reason, p_locked_until);

  UPDATE arogya.wallets
    SET cash_balance_cents = cash_balance_cents + p_amount_cents,
        total_earned_cents = total_earned_cents + p_amount_cents,
        updated_at = now()
    WHERE user_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'wallet_credit_cash: no wallet row for user %', p_user_id;
  END IF;
END;
$$;
GRANT EXECUTE ON FUNCTION arogya.wallet_credit_cash(uuid, integer, text, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION arogya.wallet_available_cash_cents(p_user_id uuid)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = arogya, pg_temp
AS $$
  SELECT GREATEST(0,
    COALESCE((SELECT cash_balance_cents FROM arogya.wallets WHERE user_id = p_user_id), 0)
    - COALESCE((
        SELECT SUM(amount) FROM arogya.wallet_transactions
        WHERE user_id = p_user_id AND type = 'credit_cash'
          AND locked_until IS NOT NULL AND locked_until > now()
      ), 0)
  );
$$;
GRANT EXECUTE ON FUNCTION arogya.wallet_available_cash_cents(uuid) TO service_role, authenticated;

CREATE OR REPLACE FUNCTION arogya.wallet_debit_cash(
  p_user_id uuid,
  p_amount_cents integer,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = arogya, pg_temp
AS $$
DECLARE
  v_available bigint;
BEGIN
  IF p_amount_cents <= 0 THEN
    RAISE EXCEPTION 'wallet_debit_cash: amount must be positive';
  END IF;

  SELECT arogya.wallet_available_cash_cents(p_user_id) INTO v_available;
  IF v_available < p_amount_cents THEN
    RAISE EXCEPTION 'insufficient_available_cash';
  END IF;

  INSERT INTO arogya.wallet_transactions (user_id, type, amount, currency, reason)
  VALUES (p_user_id, 'debit_cash', p_amount_cents, 'eur', p_reason);

  UPDATE arogya.wallets
    SET cash_balance_cents = cash_balance_cents - p_amount_cents,
        updated_at = now()
    WHERE user_id = p_user_id;
END;
$$;
GRANT EXECUTE ON FUNCTION arogya.wallet_debit_cash(uuid, integer, text) TO service_role;

CREATE OR REPLACE FUNCTION arogya.wallet_debit_points(
  p_user_id uuid,
  p_amount integer,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = arogya, pg_temp
AS $$
DECLARE
  v_balance integer;
BEGIN
  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'wallet_debit_points: amount must be positive';
  END IF;

  SELECT points_balance INTO v_balance FROM arogya.wallets WHERE user_id = p_user_id FOR UPDATE;
  IF v_balance IS NULL OR v_balance < p_amount THEN
    RAISE EXCEPTION 'insufficient_points';
  END IF;

  INSERT INTO arogya.wallet_transactions (user_id, type, amount, currency, reason)
  VALUES (p_user_id, 'debit_points', p_amount, 'points', p_reason);

  UPDATE arogya.wallets
    SET points_balance = points_balance - p_amount,
        updated_at = now()
    WHERE user_id = p_user_id;
END;
$$;
GRANT EXECUTE ON FUNCTION arogya.wallet_debit_points(uuid, integer, text) TO service_role;
