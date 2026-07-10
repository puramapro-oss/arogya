# Edge Functions — mirror, not deployed from here

Fichiers Deno hébergés et exécutés sur le VPS partagé Purama
(`/opt/supabase/docker/volumes/functions/`), **pas** par Vercel/Next.js.
Ce dossier n'est PAS build par `next build` (exclu de `tsconfig.json`) et
n'est PAS auto-déployé — c'est une copie locale pour revue/diff/versioning.

## `stripe-webhook/`

Routeur Stripe **partagé par tout l'écosystème Purama** (BIMBA, SARA,
PURAMA_ORIGIN, AROGYA — routing par `metadata.app`). Existait déjà avant
AROGYA (créé pour BIMBA/SARA/PURAMA_ORIGIN) ; AROGYA a été ajoutée comme 4e
tenant le 2026-07-09 pour contourner le plafond de 16 webhook endpoints
Stripe (refusé à l'augmentation). Voir `task_plan.md` (racine du repo
AROGYA) section B2 pour l'architecture complète et la procédure d'onboarding
d'une future app.

**Déploiement réel** (SSH, jamais dashboard) :
```bash
sshpass -p "$VPS_SSH_PASSWORD" scp supabase/edge-functions/stripe-webhook/index.ts \
  root@72.62.191.111:/opt/supabase/docker/volumes/functions/stripe-webhook/index.ts
sshpass -p "$VPS_SSH_PASSWORD" ssh root@72.62.191.111 \
  "docker exec supabase-edge-functions deno cache /home/deno/functions/stripe-webhook/index.ts && \
   cd /opt/supabase/docker && docker compose restart functions"
```
`docker compose restart functions` redémarre TOUT le conteneur `supabase-edge-functions`
(~80 fonctions partagées) — quelques secondes d'indisponibilité globale, pas juste ce endpoint.
