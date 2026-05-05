# progress — AROGYA

**Date** : 2026-05-05
**État** : P1 livré à 5/6, **2 bloquants externes** (B1: SSH fail2ban, B2: 16/16 Stripe webhooks)
**Live** : https://arogya.purama.dev (200 OK)
**Commit** : `ae5f040`

## ✅ FAIT cette session

1. **Setup local**
   - `.env.local` rempli depuis `~/purama/.env.secrets` (28 secrets) + CLAUDE.md §5 (vars publiques)
   - `npm install` exit 0
   - `tsc --noEmit` 0 err
   - `npm run build` exit 0 (middleware compile, toutes routes OK)

2. **Bugs template fixés**
   - `src/middleware.ts` créé (était absent → routes privées exposées)
   - `src/app/(auth)/callback/route.ts` : `/auth/login`→`/login`, `/app`→`/dashboard`

3. **Stripe live**
   - Product `prod_USQxGBGP48YwPy` (AROGYA Premium)
   - Price mensuel `price_1TTW5U4Y1unNvKtXBFX5lpUh` (9.99€/mois)
   - Price annuel `price_1TTW5m4Y1unNvKtXJVrIcmxB` (79.99€/an, -33%)
   - Webhook : **NON CRÉÉ** (16/16 atteint, cf B2)

4. **GitHub + Vercel + DNS**
   - Push `puramapro-oss/arogya` main = `ae5f040`
   - Vercel projet `arogya` linké scope `puramapro-oss-projects`
   - 42 env vars resync via API (bug `\n` dans VERCEL_TOKEN + CRON_SECRET nettoyé)
   - Deploy `--prod` SUCCESS : https://arogya.purama.dev
   - DNS A records auto (216.150.1.65, 216.150.16.193 = Vercel)

5. **Tests live partiels**
   - `/` 200 ✅ (logo + CTA AROGYA + design tokens vert santé)
   - `/login` 200 ✅
   - `/signup` 200 ✅
   - `/pricing` 200 ✅
   - `/legal/mentions-legales` 200 ✅
   - `/api/health` 503 (attendu : DB schéma `arogya` absent)

## 🚫 BLOQUANTS (action Tissma requise)

### B1. Schéma DB `arogya` à provisionner
SSH bloqué côté ma machine (fail2ban après tentatives échouées). PostgREST n'expose pas `arogya` (vérifié REST: 23 schémas, pas arogya). Migration SQL prête : `supabase/migrations/001_template_init.sql`.

→ Tissma SSH → ajouter `arogya` à `PGRST_DB_SCHEMAS` + run SQL + `docker compose up -d --force-recreate rest`. Détails dans `task_plan.md` section BLOQUANTS.

### B2. Stripe webhook live (quota plein)
16/16 webhooks live Stripe. Tissma libère une slot OU demande quota +. Curl POST en `task_plan.md`. Une fois `whsec_` reçu : pousser dans Vercel env `STRIPE_WEBHOOK_SECRET` + désactiver `MOCK_STRIPE_CONNECT`.

## 📋 Vars Vercel critiques (déjà set, 42/42)
```
NEXT_PUBLIC_SUPABASE_URL=https://auth.purama.dev
NEXT_PUBLIC_SUPABASE_DB_SCHEMA=arogya
SUPABASE_SERVICE_ROLE_KEY=eyJ…
STRIPE_PRICE_STANDARD=price_1TTW5U4Y1unNvKtXBFX5lpUh
STRIPE_PRICE_PREMIUM=price_1TTW5m4Y1unNvKtXJVrIcmxB
MOCK_STRIPE_CONNECT=true        # ← désactiver après B2
STRIPE_WEBHOOK_SECRET=          # ← à remplir après B2
ANTHROPIC_API_KEY=…
GOOGLE_CLIENT_ID=…  GOOGLE_CLIENT_SECRET=…
RESEND_API_KEY=…  + tous les autres (Sentry, PostHog, Pinecone, Tavily, Upstash, BetterStack)
```

## ⏭️ NEXT (dès B1 levé)

1. `curl https://arogya.purama.dev/api/health` → doit retourner 200
2. Test signup email réel sur `arogya.purama.dev/signup` → trigger crée profil dans schéma `arogya`
3. Test Google OAuth (le bouton existe via OAuthButtons component)
4. **P2.A** : commencer M1 Cercles d'intention + M6 Oracle sommeil + M13 Abonnement
   - Schémas DB additionnels : `circles`, `circle_sessions`, `circle_participants`, `oracle_conversations`
   - Composants : ChatInterface (Oracle), CircleRoom (live audio), PricingCard variants

## Scripts créés

- `scripts/run-migration.mjs` : exécute SQL sur PG via le module `pg` (sans psql) — ne marche pas via Supavisor pooler exposé sur 5432, mais utile en interne
- `scripts/sync-vercel-env.mjs` : synchronise `.env.local` → Vercel via API REST (clean trim, 42/42 OK)
- `scripts/push-vercel-env.sh` : variante CLI (legacy, plus lente)
