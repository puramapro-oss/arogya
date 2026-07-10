-- =============================================================================
-- AROGYA — Migration 002 : P2.A (Abonnement essai 14j, Oracle sommeil, Cercles)
-- =============================================================================
-- Dépend de 001_template_init.sql (déjà exécutée ou à exécuter avant celle-ci).
-- =============================================================================

SET search_path = arogya, public;

-- -----------------------------------------------------------------------------
-- M13 — Essai 14 jours posé automatiquement à l'inscription (BRIEF §13.1)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION arogya.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO arogya.profiles (id, email, full_name, trial_ends_at)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    now() + interval '14 days'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO arogya.wallets (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Comptes déjà créés avant cette migration (P1) sans trial_ends_at : on leur
-- pose un essai de 14 jours à partir de MAINTENANT (pas rétroactif sur leur
-- created_at, pour ne pas les court-circuiter en mode promenade immédiat).
UPDATE arogya.profiles SET trial_ends_at = now() + interval '14 days' WHERE trial_ends_at IS NULL;

-- subscriptions.plan / profiles.plan stockent désormais la PÉRIODE de
-- facturation ('monthly'/'annual'), pas un tier ('standard'/'premium') —
-- AROGYA n'a qu'un seul plan (BRIEF §13.2).
ALTER TABLE arogya.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_plan_check;
ALTER TABLE arogya.subscriptions ADD CONSTRAINT subscriptions_plan_check
  CHECK (plan IN ('monthly','annual'));

ALTER TABLE arogya.profiles DROP CONSTRAINT IF EXISTS profiles_plan_check;
ALTER TABLE arogya.profiles ADD CONSTRAINT profiles_plan_check
  CHECK (plan IN ('free','monthly','annual'));

-- -----------------------------------------------------------------------------
-- M1 — Cercles d'intention infinis
-- -----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE arogya.circle_category_enum AS ENUM (
    'abondance','amour_de_soi','apaisement','motivation','renouveau','confiance','protection','alignement'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE arogya.circle_rotation_enum AS ENUM ('auto','aleatoire','defini');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE arogya.circle_status_enum AS ENUM ('open','live','closed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS arogya.circles (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id          UUID NOT NULL REFERENCES arogya.profiles(id) ON DELETE CASCADE,
  category            arogya.circle_category_enum NOT NULL,
  capacity            INTEGER NOT NULL CHECK (capacity IN (2,5,10,50,100,0)), -- 0 = illimité
  duration_per_person_min INTEGER NOT NULL CHECK (duration_per_person_min IN (3,5,10,15)),
  rotation_mode       arogya.circle_rotation_enum NOT NULL DEFAULT 'auto',
  auto_launch         BOOLEAN NOT NULL DEFAULT true, -- true = démarre quand complet, false = manuel
  status              arogya.circle_status_enum NOT NULL DEFAULT 'open',
  current_turn_index  INTEGER NOT NULL DEFAULT 0,
  current_turn_started_at TIMESTAMPTZ,
  started_at          TIMESTAMPTZ,
  ended_at            TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_circles_open ON arogya.circles(category, status) WHERE status = 'open';

CREATE TABLE IF NOT EXISTS arogya.circle_participants (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id     UUID NOT NULL REFERENCES arogya.circles(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES arogya.profiles(id) ON DELETE CASCADE,
  turn_order    INTEGER NOT NULL,
  intention     TEXT,
  joined_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  left_at       TIMESTAMPTZ,
  UNIQUE(circle_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_circle_participants_circle ON arogya.circle_participants(circle_id, turn_order);

CREATE TABLE IF NOT EXISTS arogya.circle_sessions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id     UUID NOT NULL REFERENCES arogya.circles(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES arogya.profiles(id) ON DELETE CASCADE,
  ressenti      TEXT,
  reported_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_circle_sessions_circle ON arogya.circle_sessions(circle_id);

ALTER TABLE arogya.circles ENABLE ROW LEVEL SECURITY;
ALTER TABLE arogya.circle_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE arogya.circle_sessions ENABLE ROW LEVEL SECURITY;

-- Cercles ouverts/live visibles par tous les authentifiés (matching), lecture
-- seule pour les cercles fermés (historique perso via participants).
DO $$ BEGIN
  CREATE POLICY "circles_select_open_or_participant" ON arogya.circles FOR SELECT
    USING (
      status IN ('open','live')
      OR creator_id = auth.uid()
      OR EXISTS (SELECT 1 FROM arogya.circle_participants cp WHERE cp.circle_id = id AND cp.user_id = auth.uid())
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "circles_insert_own" ON arogya.circles FOR INSERT WITH CHECK (creator_id = auth.uid());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "circles_update_creator" ON arogya.circles FOR UPDATE USING (creator_id = auth.uid());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "circle_participants_select_member" ON arogya.circle_participants FOR SELECT
    USING (
      user_id = auth.uid()
      OR EXISTS (SELECT 1 FROM arogya.circle_participants me WHERE me.circle_id = circle_id AND me.user_id = auth.uid())
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "circle_participants_insert_own" ON arogya.circle_participants FOR INSERT WITH CHECK (user_id = auth.uid());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "circle_participants_update_own" ON arogya.circle_participants FOR UPDATE USING (user_id = auth.uid());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "circle_sessions_own" ON arogya.circle_sessions FOR ALL USING (user_id = auth.uid());
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Realtime : circles + circle_participants doivent émettre sur UPDATE/INSERT
-- pour la rotation live (souscription côté client via supabase.channel()).
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE arogya.circles;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE arogya.circle_participants;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- =============================================================================
-- DONE.
-- =============================================================================
