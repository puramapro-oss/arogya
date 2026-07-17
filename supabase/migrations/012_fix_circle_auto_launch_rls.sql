-- =============================================================================
-- AROGYA — Migration 012 : fix auto-launch silencieusement bloqué par RLS
-- =============================================================================
-- Bug (trouvé E2E réel 2026-07-17, même session que migration 011) : après
-- correction du comptage (011), POST /circles/[id]/join renvoie bien
-- `launched: true` quand la capacité est atteinte, mais la ligne `circles`
-- ne passe JAMAIS à `status = 'live'` en base.
--
-- Cause : le UPDATE de auto-launch dans join/route.ts s'exécute avec le
-- client RLS-scopé de l'appelant (le JOIGNEUR, pas le créateur). Or la policy
-- `circles_update_creator` (migration 002) n'autorise que
-- `creator_id = auth.uid()` à modifier la ligne. Un joiner qui déclenche
-- l'auto-launch en remplissant le cercle n'est presque jamais le créateur →
-- le UPDATE affecte silencieusement 0 ligne (`.update()` sans vérif du
-- rowcount ni `.select()`), aucune erreur ne remonte, le cercle reste
-- "open" pour toujours malgré capacité atteinte.
--
-- Fix : fonction SECURITY DEFINER atomique (verrou `FOR UPDATE` sur la ligne
-- circles → évite aussi une race condition si 2 joins concurrents
-- atteignent la capacité en même temps) qui revérifie la capacité et lance
-- le cercle côté serveur, indépendamment de qui appelle. Remplace le
-- comptage + UPDATE manuels de join/route.ts.
-- =============================================================================

CREATE OR REPLACE FUNCTION arogya.try_auto_launch_circle(p_circle_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = arogya, pg_temp
AS $$
DECLARE
  v_capacity integer;
  v_auto_launch boolean;
  v_count integer;
BEGIN
  SELECT capacity, auto_launch INTO v_capacity, v_auto_launch
  FROM arogya.circles
  WHERE id = p_circle_id AND status = 'open'
  FOR UPDATE;

  IF NOT FOUND OR NOT v_auto_launch OR v_capacity = 0 THEN
    RETURN false;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM arogya.circle_participants
  WHERE circle_id = p_circle_id AND left_at IS NULL;

  IF v_count < v_capacity THEN
    RETURN false;
  END IF;

  UPDATE arogya.circles
  SET status = 'live',
      started_at = now(),
      current_turn_index = 0,
      current_turn_started_at = now()
  WHERE id = p_circle_id AND status = 'open';

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION arogya.try_auto_launch_circle(uuid) TO authenticated;
