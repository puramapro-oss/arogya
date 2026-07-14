-- 009_fix_referral_capture.sql
-- CRITICAL trouvé en écrivant tests/client-sim-21.spec.ts (persona 5) : handle_new_user()
-- (001_template_init.sql) ne copiait JAMAIS raw_user_meta_data->>'referred_by_code' vers
-- profiles.referred_by_code. SignupForm.tsx pose bien `referred_by_code` dans les
-- options.data de supabase.auth.signUp(), mais le trigger l'ignorait silencieusement —
-- AUCUN parrainage n'a jamais été enregistré depuis le lancement, quel que soit le lien
-- utilisé. Impact revenu direct (commission de parrainage jamais déclenchée en aval).
CREATE OR REPLACE FUNCTION arogya.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO arogya.profiles (id, email, full_name, referred_by_code)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'referred_by_code'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO arogya.wallets (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = arogya, pg_temp;
