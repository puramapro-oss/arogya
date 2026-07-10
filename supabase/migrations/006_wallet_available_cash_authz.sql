-- =============================================================================
-- Migration 006 — Fix sécurité : wallet_available_cash_cents fuyait le solde
-- de N'IMPORTE QUEL user à n'importe quel utilisateur authentifié.
-- =============================================================================
-- La fonction est SECURITY DEFINER (bypass RLS par nécessité, elle lit
-- wallets+wallet_transactions) et était GRANT à `authenticated` sans vérifier
-- que l'appelant demande bien SON PROPRE solde — n'importe quel user connecté
-- pouvait passer le p_user_id d'un autre et lire son solde disponible.
-- Fix : si l'appel vient d'un rôle avec un JWT (authenticated/anon —
-- auth.uid() non NULL), on exige p_user_id = auth.uid(). Les appels
-- service_role (webhooks, routes API backend) n'ont pas de auth.uid() et
-- restent donc libres de calculer le solde de n'importe quel user (usage
-- interne légitime).

CREATE OR REPLACE FUNCTION arogya.wallet_available_cash_cents(p_user_id uuid)
RETURNS bigint
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = arogya, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'wallet_available_cash_cents: not authorized for this user';
  END IF;

  RETURN GREATEST(0,
    COALESCE((SELECT cash_balance_cents FROM arogya.wallets WHERE user_id = p_user_id), 0)
    - COALESCE((
        SELECT SUM(amount) FROM arogya.wallet_transactions
        WHERE user_id = p_user_id AND type = 'credit_cash'
          AND locked_until IS NOT NULL AND locked_until > now()
      ), 0)
  );
END;
$$;
GRANT EXECUTE ON FUNCTION arogya.wallet_available_cash_cents(uuid) TO service_role, authenticated;
