-- =============================================================================
-- AROGYA — Migration 011 : fix comptage participants côté POST /circles/[id]/join
-- =============================================================================
-- Bug (trouvé E2E réel 2026-07-17, en testant le flux mobile create→join) :
-- le COUNT pré-insert dans join/route.ts utilise le client RLS-scopé de
-- l'appelant. Or la policy `circle_participants_select_member` (migration 003)
-- n'autorise à voir les lignes que si `user_id = auth.uid()` OU
-- `is_circle_participant(circle_id, auth.uid())` — et pour un user qui
-- REJOINT (pas encore participant), les deux sont faux avant l'insert.
-- Résultat : currentCount lit TOUJOURS 0 pour un nouveau joiner, quel que
-- soit le nombre réel de participants déjà présents. Conséquences observées :
--   1. turn_order dupliqué (tous les joiners reçoivent 0) — casse la rotation
--   2. le check de capacité (`currentCount >= capacity`) ne bloque JAMAIS
--      un cercle plein — un cercle capacity=2 peut accepter N participants
--   3. l'auto-launch (`newCount >= capacity`) ne se déclenche jamais
--      correctement (sauf capacity=1)
--
-- Fix : fonction SECURITY DEFINER (même pattern que `is_circle_participant`
-- en migration 003) qui donne un compte AUTORITATIF côté serveur, indépendant
-- de la visibilité RLS de l'appelant — legitimate ici car c'est de la
-- business logic serveur (capacité, ordre de tour, auto-launch), pas une
-- lecture user-facing.
-- =============================================================================

CREATE OR REPLACE FUNCTION arogya.count_active_circle_participants(p_circle_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = arogya, pg_temp
AS $$
  SELECT COUNT(*)::integer
  FROM arogya.circle_participants
  WHERE circle_id = p_circle_id AND left_at IS NULL;
$$;

GRANT EXECUTE ON FUNCTION arogya.count_active_circle_participants(uuid) TO authenticated;
