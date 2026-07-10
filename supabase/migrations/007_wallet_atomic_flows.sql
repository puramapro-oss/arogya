-- =============================================================================
-- Migration 007 — /simplify (altitude) : debit+effet en une seule transaction
-- =============================================================================
-- 2 problèmes trouvés en review 2026-07-10 sur la migration 004 :
--
-- 1. `wallet_debit_cash` vérifiait le solde disponible via un SELECT simple
--    (pas de verrou de ligne), contrairement à `wallet_debit_points` qui utilise
--    `FOR UPDATE`. Deux retraits concurrents du même user pouvaient donc tous
--    les deux passer le check de solde avant qu'aucun ne commit (double-dépense).
--    Fix : `FOR UPDATE` sur la ligne wallets AVANT de calculer le disponible.
--
-- 2. Les routes API faisaient "debit RPC" → effet (insert withdrawals / update
--    trial_ends_at) → rollback manuel (recrédit) si l'effet échouait — 2
--    aller-retours réseau, non atomique (un crash entre les deux perd la trace).
--    Fix : une RPC par flux qui fait TOUT dans la même transaction Postgres
--    (rollback automatique natif si n'importe quelle étape échoue).

-- --- Fix wallet_debit_cash : verrou de ligne avant calcul du disponible ---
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

  PERFORM 1 FROM arogya.wallets WHERE user_id = p_user_id FOR UPDATE;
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

-- --- Retrait : débit + insert withdrawals, atomique ---
CREATE OR REPLACE FUNCTION arogya.wallet_request_withdrawal(
  p_user_id uuid,
  p_amount_cents integer,
  p_iban_encrypted text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = arogya, pg_temp
AS $$
DECLARE
  v_available bigint;
  v_withdrawal_id uuid;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'not authorized for this user';
  END IF;
  IF p_amount_cents <= 0 THEN
    RAISE EXCEPTION 'amount must be positive';
  END IF;

  PERFORM 1 FROM arogya.wallets WHERE user_id = p_user_id FOR UPDATE;
  SELECT arogya.wallet_available_cash_cents(p_user_id) INTO v_available;
  IF v_available < p_amount_cents THEN
    RAISE EXCEPTION 'insufficient_available_cash';
  END IF;

  INSERT INTO arogya.wallet_transactions (user_id, type, amount, currency, reason)
  VALUES (p_user_id, 'debit_cash', p_amount_cents, 'eur', 'withdraw_request');

  UPDATE arogya.wallets
    SET cash_balance_cents = cash_balance_cents - p_amount_cents,
        updated_at = now()
    WHERE user_id = p_user_id;

  INSERT INTO arogya.withdrawals (user_id, amount_cents, iban_encrypted, status)
  VALUES (p_user_id, p_amount_cents, p_iban_encrypted, 'pending')
  RETURNING id INTO v_withdrawal_id;

  RETURN v_withdrawal_id;
END;
$$;
GRANT EXECUTE ON FUNCTION arogya.wallet_request_withdrawal(uuid, integer, text) TO service_role;

-- --- Boutique : débit points + extension d'essai, atomique ---
CREATE OR REPLACE FUNCTION arogya.redeem_trial_extension(
  p_user_id uuid,
  p_cost_points integer,
  p_extend_days integer
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = arogya, pg_temp
AS $$
DECLARE
  v_points integer;
  v_trial_ends_at timestamptz;
  v_has_subscription boolean;
  v_new_trial_ends_at timestamptz;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'not authorized for this user';
  END IF;
  IF p_cost_points <= 0 OR p_extend_days <= 0 THEN
    RAISE EXCEPTION 'invalid reward parameters';
  END IF;

  SELECT EXISTS(SELECT 1 FROM arogya.subscriptions WHERE user_id = p_user_id) INTO v_has_subscription;
  IF v_has_subscription THEN
    RAISE EXCEPTION 'subscription_active';
  END IF;

  SELECT trial_ends_at INTO v_trial_ends_at FROM arogya.profiles WHERE id = p_user_id;
  IF v_trial_ends_at IS NULL OR v_trial_ends_at < now() THEN
    RAISE EXCEPTION 'trial_expired';
  END IF;

  SELECT points_balance INTO v_points FROM arogya.wallets WHERE user_id = p_user_id FOR UPDATE;
  IF v_points IS NULL OR v_points < p_cost_points THEN
    RAISE EXCEPTION 'insufficient_points';
  END IF;

  INSERT INTO arogya.wallet_transactions (user_id, type, amount, currency, reason)
  VALUES (p_user_id, 'debit_points', p_cost_points, 'points', 'boutique_redeem_trial_extension');

  UPDATE arogya.wallets
    SET points_balance = points_balance - p_cost_points,
        updated_at = now()
    WHERE user_id = p_user_id;

  v_new_trial_ends_at := v_trial_ends_at + make_interval(days => p_extend_days);
  UPDATE arogya.profiles SET trial_ends_at = v_new_trial_ends_at WHERE id = p_user_id;

  RETURN v_new_trial_ends_at;
END;
$$;
GRANT EXECUTE ON FUNCTION arogya.redeem_trial_extension(uuid, integer, integer) TO service_role;
