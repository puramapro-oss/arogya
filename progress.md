# progress — AROGYA

Date de bootstrap : 2026-05-05 01:12
Dernier état : Bootstrap terminé. Prêt pour P1.

## Dernière action
Bootstrap depuis purama-template v1 par init-app.sh.

## État technique
- tsc --noEmit : à vérifier après `npm install`
- npm run build : à vérifier
- Migrations SQL : à exécuter sur le VPS

## Next
```bash
npm install
cp .env.local.example .env.local
# remplir les clés Supabase, Stripe, etc.
npm run dev
# lancer la migration SQL via SSH VPS:
# sshpass -p ... ssh root@72.62.191.111 "PGPASSWORD=... psql ..." < supabase/migrations/001_template_init.sql
```
