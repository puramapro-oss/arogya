-- =============================================================================
-- Migration 005 — arogya.wallet_credit_points (rollback boutique/redeem)
-- =============================================================================
-- Nécessaire pour recréditer les points si l'effet d'une récompense échoue
-- après le débit (ex: /api/boutique/redeem — jamais perdre les points d'un
-- user sur une erreur serveur, même pattern que le rollback withdraw).

CREATE OR REPLACE FUNCTION arogya.wallet_credit_points(
  p_user_id uuid,
  p_amount integer,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = arogya, pg_temp
AS $$
BEGIN
  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'wallet_credit_points: amount must be positive';
  END IF;

  INSERT INTO arogya.wallet_transactions (user_id, type, amount, currency, reason)
  VALUES (p_user_id, 'credit_points', p_amount, 'points', p_reason);

  UPDATE arogya.wallets
    SET points_balance = points_balance + p_amount,
        updated_at = now()
    WHERE user_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'wallet_credit_points: no wallet row for user %', p_user_id;
  END IF;
END;
$$;
GRANT EXECUTE ON FUNCTION arogya.wallet_credit_points(uuid, integer, text) TO service_role;
