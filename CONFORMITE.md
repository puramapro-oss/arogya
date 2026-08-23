# CONFORMITÉ NIYAMA — AROGYA

Date de l'audit : 2026-08-23
Périmètre : `/Users/matissdornier/purama/arogya` (web Next.js + `mobile/` Expo), lecture seule.
Référence : `~/purama/NIYAMA-BRIEF.md` §7 (checklist).

## VERDICT : ORANGE — 3 gaps réels (aucun bloquant sécurité/RGPD, tous corrigibles en < 1h)

---

## Contexte — app d'origine du socle NIYAMA

AROGYA est **l'app source** du package partagé `packages/legal/` (confirmé `ERRORS.md` ligne du
2026-08-23 : *"account/delete, cron/account-deletion, cron-auth.ts déjà identiques à la source du
socle (AROGYA en est l'app d'origine) — 0 changement"*). Vérification indépendante faite ci-dessous :
**pas de duplication** — un seul flux de suppression, une seule table, référencée de façon identique
par web + mobile + cron.

- `src/app/api/account/delete/route.ts` (POST programme suppression J+30, DELETE annule) — logique unique.
- `src/app/api/cron/account-deletion/route.ts` — cron quotidien, lit `account_deletion_requests`, appelle `auth.admin.deleteUser()`.
- `mobile/src/app/(tabs)/parametres/index.tsx:88-109` — lit la **même table** `account_deletion_requests` (pas de logique mobile parallèle).
- `src/app/(dashboard)/parametres/supprimer/page.tsx` (page dédiée, pré-existante) et `src/lib/legal/components/MaMemoirePage.tsx` → `AccountDeletionButton` (nouveau, socle) pointent tous les deux vers **le même** `/api/account/delete` — deux points d'entrée UI, un seul backend. Pas de doublon de logique.
- Table créée une seule fois : `supabase/migrations/001_template_init.sql` (grep sur toutes les migrations 001-012 : aucune redéfinition).

**Conclusion périmètre spécial** : intact, cohérent, non dupliqué. ✅

---

## 1. Pages légales

| Page | Fichier | Statut |
|---|---|---|
| Mentions légales | `src/app/legal/mentions-legales/page.tsx` (57 lignes) | ✅ présente, éditeur/RCS/hébergeur/adresse corrigée le jour même (`ERRORS.md` 2026-08-23 : adresse Vercel obsolète → `440 N Barranca Avenue #4133, Covina, CA 91723, USA`) |
| CGU | `src/app/legal/cgu/page.tsx` (48 lignes) | ✅ présente, 6 sections (acceptation, compte, comportements prohibés, contenu, mineurs 16+, disponibilité) |
| Politique de confidentialité | `src/app/legal/confidentialite/page.tsx` (99 lignes) | ✅ présente, responsable de traitement, données collectées, bases légales, durées de conservation, droits RGPD art.15/16/17/20/7/21/18, sous-traitants listés (Vercel/Hostinger/Anthropic/Resend/Stripe/Sentry/PostHog) |
| CGV | `src/app/legal/cgv/page.tsx` (64 lignes) | ⚠️ présente et **justifiée** (paiement Stripe réel confirmé, cf §7) mais **chiffres incohérents avec le produit réel** — voir gap #1 |

Liens vérifiés dans le code (pas de lien mort) :
- `src/app/page.tsx:56,60` → `/legal/mentions-legales`, `/legal/confidentialite`
- `src/app/pricing/page.tsx:107,111,115` → `/legal/cgv`, `/legal/cgu`, `/legal/confidentialite`
- `src/app/(auth)/signup/SignupForm.tsx:168-170` (`LegalAcceptanceNotice`) → `/legal/cgu`, `/legal/cgv`, `/legal/confidentialite`
- `src/components/CookieBanner.tsx:55` → `/legal/confidentialite`

---

## 2. Bandeau consentement cookies

`src/components/CookieBanner.tsx` — **fonctionnel, réel** :
- Ligne 13-18 : détecte l'absence de choix (`arogya_cookie_choice` cookie) et s'affiche.
- Ligne 20-29 : "Tout accepter" / "Essentiels uniquement" écrit 2 cookies réels (`arogya_cookie_choice`, `analytics_ok`), 1 an, `SameSite=Lax`.
- Monté dans `src/app/layout.tsx` (root layout, présent sur toute page).
- Lien vers politique de confidentialité (ligne 55) et `/parametres` (ligne 54).

Décision documentée (`ERRORS.md` 2026-08-23) : ce bandeau **existant et fonctionnel n'a pas été
remplacé** par le `CookieConsentBanner` du socle NIYAMA (règle explicite du README `packages/legal` :
ne jamais remplacer un bandeau déjà fonctionnel). La route `/api/legal/cookie-consent/route.ts`
existe (sync serveur pour user authentifié, upsert réel dans `cookie_consents`) mais reste
volontairement **non appelée** par ce bandeau — commenté explicitement dans le fichier (lignes 3-6) :
"pas encore branchée ici tant que le bandeau existant reste la seule UI cookies de l'app". Le choix
cookie fonctionne (bloque/débloque analytics) mais n'est pas persisté en base pour un user connecté —
acceptable au regard de NIYAMA (le point exige un bandeau "réellement fonctionnel", ce qui est le cas),
noté ici pour info, pas compté comme gap.

---

## 3. Preuve d'acceptation CGU horodatée

`src/app/api/legal/accept/route.ts` — écriture réelle en base, pas simulée :
- Ligne 38-44 : `INSERT INTO legal_acceptances (user_id, doc_type, version, ip, user_agent)`.
- Ligne 41 : version **toujours calculée côté serveur** (`CURRENT_LEGAL_VERSIONS[docType]`), jamais envoyée par le client (anti-piège documenté ligne 7-8 du fichier, PIEGES.md §16).
- IP (`x-forwarded-for`) + `user_agent` capturés → identifie qui/quand/quelle version.

Double point d'entrée pour garantir l'écriture réelle malgré les deux parcours signup possibles :
- **Autoconfirm** (session immédiate) : `src/app/(auth)/signup/SignupForm.tsx:16-26,89` → appel `fetch` best-effort juste après `signUp()`.
- **Confirmation email requise** (pas de session immédiate) : `src/app/(auth)/callback/route.ts:23-41,97-98` → `recordLegalAcceptanceIfFirstTime()` au premier passage `/callback`, gardé par un `COUNT` sur `legal_acceptances` (ligne 27-31) pour ne jamais dupliquer les lignes à chaque login suivant.

Table créée dans `supabase/migrations/001_template_init.sql`. Migration exécutée en base
(cf §8) — pas une hypothèse, une preuve d'exécution existe dans `ERRORS.md`.

Page "Ma mémoire" lit et affiche ces lignes réelles : `src/app/(dashboard)/parametres/ma-memoire/page.tsx:24-29` (`SELECT doc_type, version, accepted_at FROM legal_acceptances WHERE user_id=...`).

**Gap #2** : `src/lib/legal/components/LegalReacceptanceGate.tsx` — composant destiné à bloquer l'app
tant qu'une nouvelle version de CGU/CGV/confidentialité n'est pas ré-acceptée — est **exporté
(`src/lib/legal/index.ts:15`) mais jamais monté nulle part dans `src/app/`** (grep sur
`docsEnAttente`/`ReacceptanceGate` dans `src/app` : 0 résultat en dehors de la route API elle-même).
Aujourd'hui sans conséquence (CGU/CGV n'ont jamais changé de version depuis leur publication du
3 mai 2026), mais le mécanisme de ré-acceptation en cas de changement futur de CGU/CGV n'est **pas
opérationnel** malgré le commentaire du composant qui l'affirme. À corriger avant toute prochaine
mise à jour de CGU/CGV : monter le gate dans le layout `(dashboard)` avec `docsEnAttente` calculé
serveur, **et** corriger le lien interne du composant (ligne 56) qui pointe vers
`/${current}`/`/politique-confidentialite` (routes plates) au lieu des vraies routes AROGYA
`/legal/cgu`, `/legal/cgv`, `/legal/confidentialite` — lien mort si jamais utilisé tel quel.

---

## 4. Page "Ma mémoire"

`src/app/(dashboard)/parametres/ma-memoire/page.tsx` + `src/lib/legal/components/MaMemoirePage.tsx` :

- **Export RGPD réel** : bouton "Exporter mes données (JSON)" (`MaMemoirePage.tsx:81-88`) → `GET /api/legal/my-data` (`src/app/api/legal/my-data/route.ts`), qui interroge réellement `profiles`, `legal_acceptances`, `cookie_consents`, `consents`, `payments`, `wallets` (lignes 27-41) et retourne un fichier téléchargeable (`Content-Disposition: attachment`). Le fichier documente explicitement (lignes 5-7) qu'il étend l'export legacy `/api/rgpd/export` "pour rester la seule source d'export complet" — vérifié non dupliqué en contenu (même tables + extension acceptations légales/cookies).
- **Suppression de compte réelle** : section dédiée (`MaMemoirePage.tsx:108-119`) → `AccountDeletionButton` → `POST /api/account/delete` (même backend que §Contexte ci-dessus, pas une nouvelle implémentation).
- Accessible depuis `/parametres` (`src/app/(dashboard)/parametres/page.tsx:89-101`, lien `data-testid="ma-memoire-link"`).

**Gap #3 (mineur, cosmétique)** : `src/app/(dashboard)/parametres/page.tsx:110-118` — le bouton RGPD
historique de la page `/parametres` (`RgpdActions`, `data-testid="rgpd-export"`) affiche le texte
*"Demander l'export complet de mes données **(ZIP)**"*, alors que l'endpoint appelé
(`POST /api/rgpd/export`) renvoie du **JSON** (`NextResponse.json(...)`, `src/app/api/rgpd/export/route.ts:67`,
`filename="...json"`). Le contenu est réel et complet, seule l'étiquette du bouton ment sur le
format. Correction triviale : remplacer "(ZIP)" par "(JSON)".

---

## 5. Déclaration IA sur chaque UI de chat IA réelle

Deux UI de chat IA réelles trouvées dans l'app (confirmé par grep sur `src/app/api/ai/*` — 2 routes
IA : `chat`, `oracle-sommeil` — et leurs UI associées) :

1. **SAV chatbot** — `src/app/aide/SavChatWidget.tsx:73` : `<AIDisclosure appName="AROGYA" className="text-xs text-[var(--muted)]" />` monté en haut du widget, avant l'historique de messages.
2. **Oracle Sommeil** — `src/app/(dashboard)/oracle-sommeil/OracleChat.tsx:69-73` : `<AIDisclosure ... />` également monté.

`src/lib/legal/components/AIDisclosure.tsx` : composant partagé, texte visible imposé "visiblement en
haut de toute interface de chat/assistant IA" (commentaire du fichier). Les deux occurrences
correspondent aux 2 seules routes API IA réelles du repo (`api/ai/chat`, `api/ai/oracle-sommeil`) —
aucune UI de chat IA n'est restée sans disclosure. ✅

En complément, `src/components/shared/HealthDisclaimerBanner.tsx` (bannière "ne diagnostique/ne
traite jamais") est montée sur `src/app/aide/page.tsx`, `src/app/(dashboard)/cercles/page.tsx`,
`src/app/(dashboard)/oracle-sommeil/page.tsx` — cohérent avec le positionnement bien-être imposé par
`AROGYA-BRIEF.md` ("Aucune IA ne diagnostique ni ne garantit une guérison").

---

## 6. Lexique interdit

Recherche sur tout `src/` (hors tests) des termes santé réglementés interdits sans statut
professionnel (`soigne`, `guérit/guérir/guérison`, `traite/traitement médical`, `diagnostic`,
`prescri*`, `médicament`, `thérapeutique`) :

**0 occurrence utilisateur.** Les seuls résultats sont des commentaires de code / system prompt IA
qui **interdisent** explicitement ces mots à l'IA :
- `src/lib/oracle-sommeil.ts:18` : *"Tu ne promets JAMAIS de guérir, soigner ou traiter quoi que ce soit"* (garde-fou du prompt système, pas un texte affiché).
- `src/components/shared/HealthDisclaimerBanner.tsx:7`, `src/lib/consents.ts:9` : commentaires de garde-fou, pas de contenu affiché fautif.

Recherche complémentaire "faux avis / chiffres inventés" (`utilisateurs`, `avis`, `étoiles`, `clients`,
`témoignages` suivis d'un nombre) sur `src/app/page.tsx` et `src/components/landing` :
**0 occurrence** — pas de composant `Testimonial`/`Avis` dans le repo. Recherche "miracle / sans
risque / 100% efficace / résultats garantis / guéri" sur `src/app` : **0 occurrence**.

**Lexique interdit : 0 occurrence.** ✅

---

## 7. Chiffres affichés — cohérence

`FACTS.md` verrouille : Split KARMA 50/10/40, WALLET_MIN=5€ (autres chiffres = pricing générique
CLAUDE-2.md non repris ici, hors périmètre AROGYA qui a son propre modèle de prix mono-plan).

| Chiffre | Code | FACTS.md / cohérence |
|---|---|---|
| Split KARMA | `src/lib/karma.ts:37-38` : `usersCents = amount*0.5`, `assoCents = amount*0.1` (reste 0.4 SASU implicite) | ✅ 50/10/40 conforme |
| Seuil retrait wallet | `src/lib/constants.ts:6` : `WALLET_MIN_WITHDRAW_CENTS = 500` | ✅ 5€ conforme |
| Rétractation | `src/app/legal/cgv/page.tsx:34-40`, art. L221-28 3°, waiver implicite par clic, 0 checkbox | ✅ conforme CLAUDE.md §9.5 |
| Prix produit réel (Stripe) | `src/lib/stripe.ts:33-53` : **1 seul plan**, 2 périodes — Mensuel 9,99€/mois (promo -10% 1er mois → 8,99€), Annuel 79,99€/an (-33%), essai 14 jours | référence produit réelle |
| Prix affiché `/pricing` | `src/app/pricing/page.tsx:10` : "Un seul plan AROGYA. 9.99€/mois (-10% le premier mois) ou 79.99€/an (-33%). 14 jours d'essai." | ✅ cohérent avec `stripe.ts` |

**Gap #1 (le plus important)** : `src/app/legal/cgv/page.tsx:16-25` (Article 2 — Plans tarifaires)
affiche :
> "**Standard** : 9,99 €/mois. **Premium** : 19,99 €/mois."

Ceci **ne correspond à aucun plan réel**. Le produit Stripe réel (`stripe.ts`) n'a qu'**un seul plan**
avec deux périodes de facturation (Mensuel 9,99€/mois, Annuel 79,99€/an) — il n'existe ni "Standard",
ni "Premium à 19,99€/mois" dans `PLANS` (`src/lib/stripe.ts:33-53`), ni dans les variables d'env
Stripe consommées (`STRIPE_PRICE_MONTHLY`/`STRIPE_PRICE_ANNUAL`). La page `/pricing` elle-même
(`src/app/pricing/page.tsx:10`) affiche le bon chiffre (9,99€/mois ou 79,99€/an). C'est donc un
**document contractuel (CGV) qui décrit un produit différent du produit réellement vendu** —
non-conformité directe au principe NIYAMA §0.3 ("aucun texte réglementé n'est improvisé") et risque
DGCCRF (pratique commerciale trompeuse potentielle, prix affiché ≠ prix contractuel). Correction :
remplacer l'Article 2 par "Mensuel : 9,99€/mois (-10% le 1er mois) · Annuel : 79,99€/an (-33%)",
identique à `/pricing`.

---

## 8. Migration SQL légale

Tables `legal_acceptances`, `cookie_consents`, `account_deletion_requests` créées dans
`supabase/migrations/001_template_init.sql` (confirmé par grep : aucune autre migration 002-012 ne
les redéfinit — pas de doublon de schéma).

**Pas un blocage** : `ERRORS.md`, entrée du **2026-08-23** (dernière ligne du fichier), documente le
déploiement réel du socle NIYAMA sur cette app :
> "Migration `legal_acceptances`+`cookie_consents` exécutée sur le schéma dédié `arogya` (GRANT
> anon/authenticated/service_role ajouté manuellement, absent des `ALTER DEFAULT PRIVILEGES`
> existants — piège PIEGES.md §3). `tsc`+`build`+`eslint` : 0 erreur."

Ceci constitue une preuve documentée d'exécution en base (pas seulement de rédaction de migration),
avec un correctif GRANT appliqué au passage. Pas de "reste à vérifier en base" à consigner ici — la
preuve figure dans `ERRORS.md` comme demandé par le protocole en cas d'action DB réelle.

---

## Récapitulatif des gaps

| # | Gravité | Sujet | Fichier:ligne | Fix |
|---|---|---|---|---|
| 1 | **Majeur** | CGV affiche "Standard 9,99€/Premium 19,99€" — produit fictif, ne correspond pas au Stripe réel (1 plan, 9,99€/mois ou 79,99€/an) | `src/app/legal/cgv/page.tsx:16-25` | Remplacer par les 2 vrais tarifs, identiques à `/pricing` |
| 2 | Mineur | `LegalReacceptanceGate` jamais monté dans l'app (mécanisme de ré-acceptation CGU/CGV inopérant) + lien interne cassé vers routes plates au lieu de `/legal/*` | `src/lib/legal/components/LegalReacceptanceGate.tsx:56`, non importé dans `src/app/` | Monter le gate dans le layout dashboard + corriger le `href` |
| 3 | Cosmétique | Bouton RGPD legacy annonce "(ZIP)" pour un export qui renvoie du JSON | `src/app/(dashboard)/parametres/page.tsx:116` | Changer le libellé en "(JSON)" |

Aucun gap sur : pages légales (présentes, liées), bandeau cookies (fonctionnel), preuve d'acceptation
horodatée (écriture DB réelle, anti-duplication garantie), export RGPD + suppression de compte
(réels, non dupliqués web/mobile/cron), déclaration IA (2/2 UI de chat couvertes), lexique interdit
(0 occurrence), migration (déployée, tracée dans ERRORS.md).

---

## Remédiation — 2026-08-23

**CORRIGÉ le 2026-08-23 : Gap #1** (Majeur) — `src/app/legal/cgv/page.tsx` Article 2 remplacé :
"Standard 9,99€/Premium 19,99€" (fictif) → "Mensuel 9,99€/mois (-10% le 1er mois) · Annuel
79,99€/an (-33%)", identique aux tarifs réels `stripe.ts`/`pricing/page.tsx`.

**CORRIGÉ le 2026-08-23 : Gap #2** (Mineur) — `LegalReacceptanceGate` monté et lien interne
corrigé :
- `src/lib/legal/components/LegalReacceptanceGate.tsx` : ajout d'une map `DOC_HREFS` vers les
  vraies routes AROGYA (`/legal/mentions-legales`, `/legal/cgu`, `/legal/cgv`,
  `/legal/confidentialite`) remplaçant le lien cassé `/${current}`/`/politique-confidentialite`.
- Nouveau `src/app/(dashboard)/layout.tsx` (n'existait pas — layout de groupe, aucune URL
  ajoutée, s'applique à toutes les pages privées) : lit `legal_acceptances` pour l'utilisateur
  connecté, calcule `docsEnAttente` via `computeDocsEnAttente` (socle `src/lib/legal/versions.ts`),
  et rend le gate si non-vide.
- Nouveau `src/components/legal/LegalReacceptanceGateWrapper.tsx` : pont client (le layout est
  un Server Component, il ne peut pas passer `onAccept` en fonction à un Client Component) —
  fournit `onAccept` en appelant `POST /api/legal/accept` (route existante, inchangée).
- **Correctif de sécurité fonctionnelle découvert pendant l'implémentation** : `doc_type
  "mentions"` fait partie de `CURRENT_LEGAL_VERSIONS` mais n'est **jamais** écrit dans
  `legal_acceptances` par aucun code du repo (`recordLegalAcceptance()` dans `SignupForm.tsx`
  ne couvre que `cgu`/`cgv`/`confidentialite`, grep sur `docType: "mentions"` = 0 résultat
  ailleurs). Monter le gate sans filtrer aurait affiché un blocage **impossible à lever** pour
  100% des utilisateurs (mentions légales jamais "acceptées" = toujours en attente). Le layout
  exclut donc explicitement `mentions` du périmètre de ré-acceptation, cohérent avec
  `LegalAcceptanceNotice` qui ne propose déjà que 3 documents à l'inscription.
- Effet observable : tout utilisateur déjà connecté verra le gate une fois au prochain accès
  au dashboard (CGU/CGV/confidentialité 1.0 créées le 2026-08-23, aucune acceptation
  antérieure enregistrée) — comportement attendu, pas une régression : c'est le mécanisme qui
  devient enfin opérationnel.

**CORRIGÉ le 2026-08-23 : Gap #3** (Cosmétique) — `src/app/(dashboard)/parametres/page.tsx:116` :
libellé bouton RGPD legacy "(ZIP)" → "(JSON)", conforme à `api/rgpd/export/route.ts` qui renvoie
bien du JSON.

Vérifications : `npx tsc --noEmit` → 0 erreur. `npm run build` → succès (0 erreur/fail).
Pas de `.claude/hooks/gate.sh` dans cette app (non applicable).

VERDICT:arogya:ORANGE:3 → **3/3 gaps corrigés**
