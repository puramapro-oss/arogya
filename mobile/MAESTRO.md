# Maestro — E2E mobile flows AROGYA

> 10 flows YAML validant parcours critiques iOS + Android. Roule en local et CI avant release mobile.

## Installation

```bash
# Maestro (zero-config E2E mobile)
curl -Ls "https://get.maestro.mobile.dev" | bash
echo 'export PATH="$PATH:$HOME/.maestro/bin"' >> ~/.zshrc
source ~/.zshrc

maestro --version  # → 1.39.x
```

## Démarrage simulateur

```bash
# iOS
xcrun simctl boot "iPhone 16 Pro Max"  # ou autre device
open -a Simulator

# Android
emulator -list-avds
emulator -avd Pixel_8_API_34
```

## Build app pour test

```bash
# iOS — build et lance dans simulator
npx expo prebuild --clean
npx expo run:ios

# Android — build et lance dans emulator
npx expo prebuild --clean
npx expo run:android
```

## Variables d'environnement

Copier `.env.maestro.example` → `.env.maestro` et remplir :

```bash
AROGYA_TEST_EMAIL=e2e+maestro@purama.dev
AROGYA_TEST_PASSWORD=AROGYA-maestro-XXXXXX-XXXX
AROGYA_BASE_URL=https://arogya.purama.dev
```

> Maestro lit `MAESTRO_*` env vars natif. Pour le reste, on les passe via `--env KEY=VALUE`.

## Lancer les flows

```bash
# Tous les flows
maestro test .maestro/

# Un flow spécifique
maestro test .maestro/06-oracle-chat.yaml

# Mode debug (UI Maestro Studio)
maestro studio
```

## Flows disponibles

| # | Flow | Couverture |
|---|---|---|
| [01-auth-signup.yaml](.maestro/01-auth-signup.yaml) | Création compte email, confirmation visible |
| [02-auth-login.yaml](.maestro/02-auth-login.yaml) | Login email/password, persistance session, redirect dashboard |
| [03-auth-logout.yaml](.maestro/03-auth-logout.yaml) | Logout complet → redirect login |
| [04-dashboard-core.yaml](.maestro/04-dashboard-core.yaml) | Dashboard rend cartes plan/wallet/referral |
| [05-circle-create.yaml](.maestro/05-circle-create.yaml) | Créer un cercle (catégorie, durée, capacité) |
| [06-oracle-chat.yaml](.maestro/06-oracle-chat.yaml) | Oracle chat, message send (UI uniquement — known billing issue) |
| [07-wallet-boutique.yaml](.maestro/07-wallet-boutique.yaml) | Wallet balance, navigate Boutique, attempt redeem |
| [08-wallet-withdraw-validation.yaml](.maestro/08-wallet-withdraw-validation.yaml) | Form validation retrait (IBAN invalide rejeté) |
| [09-parametres-aide.yaml](.maestro/09-parametres-aide.yaml) | Paramètres → Aide, expand FAQ entry |
| [10-trial-promenade-state.yaml](.maestro/10-trial-promenade-state.yaml) | Trial-expired promenade overlay (assume user pre-seeded) |

## Stratégie testID

Maestro peut cibler par `text:`, `id:`, `accessibilityText:`. **On préfère `id:`** pour stabilité.

Convention AROGYA : `testID="{feature}-{element}"` côté React Native → `id: {feature}-{element}` côté Maestro.

Exemple : `<Pressable testID="oracle-send">` → `tapOn: { id: "oracle-send" }`.

## Lint flows

Valider syntaxe YAML + cross-check testIDs :

```bash
npm run lint:maestro
```

Exit 0 si tous OK, 1 sinon. Liste testIDs référencés mais absents du code (faux positifs autorisés si pattern externe ou variable).

## Failures & retries

| Symptôme | Action |
|---|---|
| Element not found | Augmenter `timeout: 30s` ou ajouter `waitForAnimationToEnd` |
| Flaky network | Wrap call dans `retry: 3` |
| Différence iOS/Android | Conditionner par `platform: iOS` ou `platform: Android` |
| App crashes | Capturer `maestro studio --debug-output` |

## CI Integration (future)

Quand workflow `.github/workflows/mobile-maestro.yml` ajouté :

```yaml
- name: Run Maestro tests
  env:
    AROGYA_TEST_EMAIL: ${{ secrets.AROGYA_TEST_EMAIL }}
    AROGYA_TEST_PASSWORD: ${{ secrets.AROGYA_TEST_PASSWORD }}
  run: |
    maestro test .maestro/ --format junit --output maestro-report.xml
```

## Smoke test all flows (~5 min)

```bash
maestro test .maestro/ --output maestro-results.json --shard-all=2:1
```

Parallèle 2 shards = ~5 min total. Sequential ~10 min.

## Known limitations

1. **Flow 06 (Oracle)** : ne vérifie PAS réponse IA réelle (known billing issue ERRORS.md L150-161 — Anthropic credits épuisés). Assert uniquement UI input/send/message-user.
2. **Flow 10 (Promenade)** : assume user pré-seeded en `plan=free` + `trial_ends_at < now`. Maestro ne peut pas facilement seed DB — si besoin d'automation complète, ajouter script `scripts/maestro-seed-trial-user.mjs` similaire à `maestro-mint-token.mjs`.
3. **Multi-session (join circle)** : nécessite 2 devices/sessions simultanées — hors périmètre flow 05. Si critique, ajouter flow 11 dédié en CI avec 2 simulateurs parallèles.

## Maintenance

Après chaque ajout/renommage/suppression de testID dans `src/` :
1. Relancer `npm run lint:maestro` (exit 0 requis).
2. Si flow casse en réel, ajuster le flow + tester en local AVANT merge.
3. Garder `.env.maestro` NON-commité (gitignore).
