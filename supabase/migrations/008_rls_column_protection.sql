-- =============================================================================
-- Migration 008 — Fix CRITICAL : policies RLS sans WITH CHECK (audit security-agent 2026-07-10)
-- =============================================================================
-- Root cause commune : `GRANT ALL ON ALL TABLES IN SCHEMA arogya TO ... authenticated`
-- (001_template_init.sql:27) + policies `USING` seules (visibilité de ligne) sans
-- `WITH CHECK` (intégrité de colonne/valeur) = un user authentifié peut écrire
-- N'IMPORTE QUELLE valeur sur sa propre ligne via un appel REST direct
-- (`PATCH .../rest/v1/<table>` avec l'anon key publique + son propre JWT),
-- entièrement hors du contrôle de l'app Next.js (src/middleware.ts ne garde que
-- les routes Next, pas l'API REST Supabase elle-même).
--
-- 2 CRITICAL corrigées :
--   1. profiles : un user pouvait se passer `role='super_admin'`, `plan='premium'`,
--      `wallet_balance`, `xp`, `level`, `tier`, `stripe_customer_id` arbitraires.
--   2. withdrawals : policy `FOR ALL` couvrait INSERT/UPDATE/DELETE — un user
--      pouvait forger un retrait `status='completed'` avec un montant arbitraire,
--      contournant entièrement les RPC atomiques (migration 007).
-- + 2 MEDIUM (même pattern, périmètre self-only mais à corriger par cohérence) :
--   3. consents : `granted_at`/`ip_address`/`user_agent` forgeables (valeur
--      probante de l'audit trail RGPD affaiblie).
--   4. account_deletion_requests : `status` pouvait être mis à `completed`/
--      `executing` directement par le client (réservé au CRON).
--
-- Vérifié AVANT d'écrire cette migration : les 3 SEULS points d'écriture réels
-- sur `profiles` dans le code (grep exhaustif) sont `service_role` (webhook
-- Stripe, referral/track) SAUF `OnboardingFlow.tsx` qui écrit `tutorial_completed`
-- + `metadata` via le client browser (RLS user session) — ces 2 colonnes restent
-- donc explicitement autorisées ci-dessous.

-- --- 1. profiles : trigger bloquant les colonnes protégées pour les non-service_role ---
CREATE OR REPLACE FUNCTION arogya.protect_profile_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = arogya, pg_temp
AS $$
BEGIN
  -- auth.uid() est NULL pour tout appel service_role (pas de JWT) — cf pattern
  -- déjà établi sur les RPC wallet (migration 006). Laisser passer sans check.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.plan IS DISTINCT FROM OLD.plan
     OR NEW.wallet_balance IS DISTINCT FROM OLD.wallet_balance
     OR NEW.xp IS DISTINCT FROM OLD.xp
     OR NEW.level IS DISTINCT FROM OLD.level
     OR NEW.tier IS DISTINCT FROM OLD.tier
     OR NEW.stripe_customer_id IS DISTINCT FROM OLD.stripe_customer_id
     OR NEW.stripe_subscription_id IS DISTINCT FROM OLD.stripe_subscription_id
     OR NEW.referral_code IS DISTINCT FROM OLD.referral_code
     OR NEW.referred_by_code IS DISTINCT FROM OLD.referred_by_code
     OR NEW.trial_ends_at IS DISTINCT FROM OLD.trial_ends_at
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.id IS DISTINCT FROM OLD.id
  THEN
    RAISE EXCEPTION 'colonne protégée non modifiable par le client (%).', TG_TABLE_NAME
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_columns ON arogya.profiles;
CREATE TRIGGER trg_protect_profile_columns
  BEFORE UPDATE ON arogya.profiles
  FOR EACH ROW EXECUTE FUNCTION arogya.protect_profile_columns();

-- --- 2. withdrawals : retire l'écriture directe, seule la RPC atomique (owner postgres,
--        exempte de RLS par défaut) peut créer/modifier une ligne ---
DROP POLICY IF EXISTS "own_withdrawals_all" ON arogya.withdrawals;
CREATE POLICY "own_withdrawals_select" ON arogya.withdrawals
  FOR SELECT USING (auth.uid() = user_id);
REVOKE INSERT, UPDATE, DELETE ON arogya.withdrawals FROM authenticated;

-- --- 3. consents : garde l'INSERT client (utilisé par OnboardingFlow.tsx et
--        ParametresControls.tsx), mais force granted_at/ip_address/user_agent
--        côté serveur — jamais depuis la valeur envoyée par le client ---
CREATE OR REPLACE FUNCTION arogya.protect_consent_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = arogya, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  NEW.granted_at := now();
  NEW.ip_address := NULL;
  NEW.user_agent := NULL;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_consent_columns ON arogya.consents;
CREATE TRIGGER trg_protect_consent_columns
  BEFORE INSERT ON arogya.consents
  FOR EACH ROW EXECUTE FUNCTION arogya.protect_consent_columns();

DROP POLICY IF EXISTS "own_consents_all" ON arogya.consents;
CREATE POLICY "own_consents_select" ON arogya.consents
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "own_consents_insert" ON arogya.consents
  FOR INSERT WITH CHECK (auth.uid() = user_id);
REVOKE UPDATE, DELETE ON arogya.consents FROM authenticated;

-- --- 4. account_deletion_requests : le client garde INSERT/UPDATE (nécessaire pour
--        POST/DELETE /api/account/delete, via getSupabaseServer() session user),
--        mais ne peut jamais passer status à 'completed'/'executing' (réservé au
--        CRON service_role) ni écrire completed_at lui-même ---
CREATE OR REPLACE FUNCTION arogya.protect_deletion_request_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = arogya, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.status IN ('completed', 'executing') THEN
    RAISE EXCEPTION 'statut réservé au traitement CRON, non modifiable par le client.'
      USING ERRCODE = '42501';
  END IF;
  -- OLD n'existe qu'en UPDATE (non assigné en INSERT) — TG_OP obligatoire avant d'y accéder.
  IF TG_OP = 'UPDATE' AND OLD.completed_at IS NOT NULL AND NEW.completed_at IS DISTINCT FROM OLD.completed_at THEN
    RAISE EXCEPTION 'completed_at non modifiable par le client.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_deletion_request_columns ON arogya.account_deletion_requests;
CREATE TRIGGER trg_protect_deletion_request_columns
  BEFORE INSERT OR UPDATE ON arogya.account_deletion_requests
  FOR EACH ROW EXECUTE FUNCTION arogya.protect_deletion_request_columns();
