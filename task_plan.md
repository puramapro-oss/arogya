# task_plan — AROGYA

## P0 — Setup (fait par le template)
- [x] Structure Next.js 14 + Supabase + Stripe + KARMA
- [x] Auth (login, signup, callback, forgot-password)
- [x] Layout dark mode + glass cards
- [x] Pages legal (mentions, confidentialité, CGV, CGU)
- [x] Webhook Stripe + KARMA split 50/10/40
- [x] Sub-agents qa + security pré-configurés

## P1 — DB + Auth provisionning
- [ ] `cp .env.local.example .env.local` et remplir les clés
- [ ] Créer le schéma Supabase `arogya` sur le VPS (cf supabase/migrations/001_template_init.sql)
- [ ] Activer Email + Google OAuth dans GoTrue config + restart
- [ ] Créer 2 prix Stripe (Standard 9.99, Premium 19.99) → renseigner STRIPE_PRICE_*
- [ ] Tester signup email + Google OAuth en réel
- [ ] Tester checkout Stripe (mode test puis live)

## P2 — Features core (BRIEF)
- [ ] Lister les features must-have du BRIEF
- [ ] Implémenter feature par feature avec test après chaque

## P3 — Universels Purama
- [ ] Parrainage actif (déjà câblé via webhook)
- [ ] Wallet : page /wallet (placeholder créé, à enrichir)
- [ ] Points : table déjà prête, créer la boutique
- [ ] /financer : aides françaises (si pertinent)

## P4 — SAV + Aide
- [ ] FAQ statique
- [ ] Chatbot IA via /api/ai/chat (à créer)
- [ ] Page /aide

## P5 — Design polish
- [ ] Personnaliser globals.css selon BRIEF
- [ ] Animations Framer Motion sur pages clés
- [ ] i18n (next-intl déjà installé) — 16 langues

## P6 — QA + Security
- [ ] Lancer sub-agent qa-agent.md (21 SIM)
- [ ] Lancer sub-agent security-agent.md
- [ ] Lighthouse > 90 sur toutes les pages
- [ ] Tester en navigation privée (signup → dashboard → parrainage)

## P7 — Mobile Expo
- [ ] `mkdir mobile && cd mobile && npx create-expo-app@latest .`
- [ ] Migrer auth → `react-native-url-polyfill/auto` + SecureStore
- [ ] Maestro flows (10 minimum)
- [ ] EAS build + submit iOS + Android

## P8 — Watch (si santé)
- [ ] À évaluer selon BRIEF
