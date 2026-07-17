-- 010_fix_handle_new_user_trial_regression.sql
-- Migration 009 a réécrit handle_new_user() à partir de la version STALE de
-- 001_template_init.sql (id, email, full_name) au lieu de la version RÉELLEMENT
-- déployée en prod (002_p2a.sql, qui pose aussi trial_ends_at = now()+14j) —
-- résultat : 009 a silencieusement supprimé la pose de l'essai 14 jours. Tout
-- nouvel utilisateur créé entre le déploiement de 009 et ce correctif se
-- retrouvait avec trial_ends_at NULL → getAccessStatus() → "none" → canAct=false
-- dès la 1ère connexion (bloqué en mode promenade immédiatement après signup).
-- Trouvé par un test P4 qui passait avant 009 et a régressé juste après —
-- leçon : un CREATE OR REPLACE FUNCTION doit toujours partir de la DERNIÈRE
-- version réellement appliquée (grep TOUTES les migrations qui touchent cette
-- fonction), jamais de la première/du fichier où elle a été définie initialement.
CREATE OR REPLACE FUNCTION arogya.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO arogya.profiles (id, email, full_name, trial_ends_at, referred_by_code)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    now() + interval '14 days',
    NEW.raw_user_meta_data->>'referred_by_code'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO arogya.wallets (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = arogya, pg_temp;

-- Répare les comptes créés dans la fenêtre de régression (entre déploiement de
-- 009 et ce fix) qui se seraient retrouvés avec trial_ends_at NULL alors qu'ils
-- n'avaient pas d'abonnement — même logique corrective que 002_p2a.sql.
UPDATE arogya.profiles p
SET trial_ends_at = now() + interval '14 days'
WHERE p.trial_ends_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM arogya.subscriptions s WHERE s.user_id = p.id);
