-- =============================================================================
-- AROGYA — Migration 003 : fix récursion infinie RLS sur circle_participants
-- =============================================================================
-- Bug (trouvé E2E 2026-07-03) : POST /rest/v1/circles → 42P17 "infinite
-- recursion detected in policy for relation circle_participants".
--
-- Cause : la policy SELECT de `circle_participants` interroge SA PROPRE table
-- dans un EXISTS pour vérifier "suis-je membre de ce cercle" — Postgres
-- réévalue la même policy RLS pour cette sous-requête → boucle infinie.
-- La policy SELECT de `circles` a le même souci indirect (elle interroge
-- `circle_participants`, qui déclenche la policy récursive ci-dessus).
--
-- Fix standard Postgres : fonction SECURITY DEFINER (appartient au owner de
-- la table, donc bypass RLS par défaut) — casse le cycle.
-- =============================================================================

CREATE OR REPLACE FUNCTION arogya.is_circle_participant(p_circle_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = arogya, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM arogya.circle_participants
    WHERE circle_id = p_circle_id AND user_id = p_user_id
  );
$$;

GRANT EXECUTE ON FUNCTION arogya.is_circle_participant(uuid, uuid) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "circle_participants_select_member" ON arogya.circle_participants;
CREATE POLICY "circle_participants_select_member" ON arogya.circle_participants FOR SELECT
  USING (
    user_id = auth.uid()
    OR arogya.is_circle_participant(circle_id, auth.uid())
  );

DROP POLICY IF EXISTS "circles_select_open_or_participant" ON arogya.circles;
CREATE POLICY "circles_select_open_or_participant" ON arogya.circles FOR SELECT
  USING (
    status IN ('open','live')
    OR creator_id = auth.uid()
    OR arogya.is_circle_participant(id, auth.uid())
  );
