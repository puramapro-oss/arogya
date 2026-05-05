# task_plan — AROGYA

## P0 — Setup (fait par le template) ✅
- [x] Structure Next.js 14 + Supabase + Stripe + KARMA
- [x] Auth (login, signup, callback, forgot-password)
- [x] Layout dark mode + glass cards
- [x] Pages legal (mentions, confidentialité, CGV, CGU)
- [x] Webhook Stripe + KARMA split 50/10/40
- [x] Sub-agents qa + security pré-configurés

## P1 — DB + Auth provisionning ⏳ (5/6 — 2 bloquants externes)
- [x] `.env.local` rempli (depuis ~/purama/.env.secrets + CLAUDE.md §5)
- [x] `src/middleware.ts` créé (Supabase SSR auth gate, public/admin paths)
- [x] Bug callback fix : `/auth/login`→`/login`, `/app`→`/dashboard`
- [x] `tsc --noEmit` 0 err + `npm run build` exit 0 (middleware compile)
- [x] **Stripe prices** : `price_1TTW5U4Y1unNvKtXBFX5lpUh` (mensuel 9.99€) + `price_1TTW5m4Y1unNvKtXJVrIcmxB` (annuel 79.99€ -33%)
- [x] **Vercel deploy** : `arogya.purama.dev` 200 OK (5 pages publiques: /, /login, /signup, /pricing, /legal/* validées)
- [x] Repo GitHub `puramapro-oss/arogya` push commit `ae5f040`
- [ ] **🚫 Schéma `arogya` sur VPS** — bloqué (cf BLOQUANTS ci-dessous)
- [ ] **🚫 Stripe webhook live** — bloqué (16/16 webhooks live atteint)
- [ ] **🚫 Tests E2E** : signup + OAuth + checkout (dépend des 2 bloquants)

## 🚫 BLOQUANTS P1 — action Tissma requise

### B1. Schéma DB `arogya` à provisionner sur VPS
SSH sur mon IP est en fail2ban (kex_exchange reset après plusieurs tentatives). Le schéma `arogya` n'est PAS dans `PGRST_DB_SCHEMAS` (vérifié via REST: liste expose 23 schémas, pas arogya).

**À exécuter par Tissma depuis son IP (non-bannie)** :
```bash
sshpass -p '+Awy3cwg;NoutOTH' ssh root@72.62.191.111
# 1. Ajouter `arogya` à PGRST_DB_SCHEMAS dans /opt/supabase/docker/.env
sed -i 's/PGRST_DB_SCHEMAS=\(.*\)/PGRST_DB_SCHEMAS=\1,arogya/' /opt/supabase/docker/.env

# 2. Run migration
PGPASSWORD='2c60bf54d83f0da9398f107fe17ebc0f' psql -h localhost -p 5432 -U postgres -d postgres -f /dev/stdin < /tmp/001_template_init.sql
# (transférer 001_template_init.sql via scp d'abord)

# 3. Force-recreate REST (pas restart, cf MOKSHA error 2026-04-25)
cd /opt/supabase/docker && docker compose up -d --force-recreate rest

# 4. Vérifier OAuth Google déjà actif (probablement via wildcard *.purama.dev)
grep -E "GOTRUE_EXTERNAL_GOOGLE_ENABLED|GOTRUE_URI_ALLOW_LIST" /opt/supabase/docker/.env
# Doit avoir GOTRUE_EXTERNAL_GOOGLE_ENABLED=true et URI_ALLOW_LIST=https://*.purama.dev/**
```

### B2. Stripe webhook live (16/16 atteint)
Le compte Stripe live a 16 webhooks (limite). Tissma doit :
- Soit supprimer un webhook obsolète d'une app Purama plus utilisée
- Soit demander à Stripe l'augmentation de quota
- Puis re-créer le webhook AROGYA :
```bash
curl -u $STRIPE_SECRET_KEY: https://api.stripe.com/v1/webhook_endpoints \
  -d url=https://arogya.purama.dev/api/stripe/webhook \
  -d "enabled_events[]=customer.subscription.created" \
  -d "enabled_events[]=customer.subscription.updated" \
  -d "enabled_events[]=customer.subscription.deleted" \
  -d "enabled_events[]=customer.subscription.trial_will_end" \
  -d "enabled_events[]=invoice.payment_succeeded" \
  -d "enabled_events[]=invoice.payment_failed"
# → récupérer whsec_… et le pousser dans Vercel env STRIPE_WEBHOOK_SECRET (production+preview)
# → puis désactiver MOCK_STRIPE_CONNECT (le supprimer ou mettre à false)
```

Une fois les 2 bloquants levés : `curl https://arogya.purama.dev/api/health` doit renvoyer 200.

## P2 — Features core (BRIEF) — 33 modules
Voir BRIEF.md. Phasage proposé (validé) :
- **P2.A** : M1 Cercles d'intention infinis + M6 Oracle sommeil + M13 Abonnement
- **P2.B** : M4 VIDA Sleep 13 modes + M5 AURORA OMEGA + M22 Multisensoriel
- **P2.C** : M3 AR Energy Mirror + M2 C.O.R.E. Moment Z
- **P2.D** : M9-12 Impact + Fil de vie + Personal Universe + Living Economy
- **P2.E** : M14-21 Concours + missions + dons + communauté + bien-faits

## P3 — Universels Purama
- [ ] Parrainage : webhook KARMA déjà câblé, tester end-to-end après B1+B2
- [ ] Wallet : enrichir page /wallet (template a un placeholder)
- [ ] Points VIDA : créer boutique /boutique
- [ ] Cross-promo : intégrer `/ecosystem`

## P4 — SAV + Aide
- [ ] FAQ statique avec recherche
- [ ] Chatbot SAV `/api/ai/chat` (Claude Sonnet 4.6)
- [ ] Page `/aide` avec catégories

## P5 — Design polish + i18n
- [ ] Animations Framer Motion (cinématique 13s, magnetic buttons, scroll reveal)
- [ ] Thème dark/oled/light
- [ ] i18n 16 langues via next-intl
- [ ] PWA InstallBanner + Service Worker

## P6 — QA + Security + Compliance
- [ ] qa-agent (22 points) sur tous les modules
- [ ] security-agent (RGPD, RLS, CSP)
- [ ] Lighthouse > 90 (perf, a11y, SEO)
- [ ] **Audit wording compliance** : zéro "guérir/soigner/traiter", disclaimer 112 partout
- [ ] 21 personas testés
- [ ] Accessibilité aveugles/sourds/muets

## P7 — Mobile Expo
- [ ] `mkdir mobile && npx create-expo-app@latest .`
- [ ] Adapter Supabase auth (`react-native-url-polyfill/auto` + SecureStore)
- [ ] Maestro 10 flows
- [ ] EAS build + submit iOS + Android (bundle `dev.purama.arogya`)

## P8 — Watch (app santé OUI)
- [ ] watchOS WatchKit + HealthKit (cardiaque, pas, sommeil, respiration)
- [ ] Wear OS Compose + Health Services API
- [ ] Complications cadran AURORA respiration
- [ ] Sync bidirectionnelle montre↔mobile↔cloud
