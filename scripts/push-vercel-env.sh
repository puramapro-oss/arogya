#!/usr/bin/env bash
# Push toutes les vars du .env.local vers Vercel (production + preview).
# Usage: bash scripts/push-vercel-env.sh
# Skip variables EXPO_* (mobile-only) et APP_ENV (override = production).

set -euo pipefail

if [[ ! -f .env.local ]]; then
  echo "❌ .env.local introuvable" >&2; exit 1
fi
: "${VERCEL_TOKEN:?VERCEL_TOKEN manquant}"

VC="npx vercel --token=$VERCEL_TOKEN --scope=puramapro-oss-projects"
COUNT_OK=0; COUNT_SKIP=0; COUNT_FAIL=0

# Lit le .env en respectant les valeurs vides (ne pas pousser celles-là).
while IFS= read -r line || [[ -n "$line" ]]; do
  # Skip commentaires et lignes vides
  [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
  # Format KEY=VALUE
  if [[ "$line" =~ ^([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]]; then
    KEY="${BASH_REMATCH[1]}"
    VAL="${BASH_REMATCH[2]}"
  else
    continue
  fi

  # Skip mobile-only et valeurs vides
  if [[ "$KEY" == EXPO_* || -z "$VAL" ]]; then
    COUNT_SKIP=$((COUNT_SKIP+1)); continue
  fi

  # Override APP_ENV → production sur Vercel
  if [[ "$KEY" == "APP_ENV" ]]; then
    VAL="production"
  fi

  # Remove existing (silencieux si absent)
  for ENV in production preview; do
    echo "y" | $VC env rm "$KEY" "$ENV" --yes >/dev/null 2>&1 || true
    if echo "$VAL" | $VC env add "$KEY" "$ENV" >/dev/null 2>&1; then
      :
    else
      echo "  ⚠️ $KEY ($ENV) failed"
      COUNT_FAIL=$((COUNT_FAIL+1))
    fi
  done
  echo "  ✓ $KEY"
  COUNT_OK=$((COUNT_OK+1))
done < .env.local

echo ""
echo "──────────────────"
echo "  OK:   $COUNT_OK"
echo "  Skip: $COUNT_SKIP"
echo "  Fail: $COUNT_FAIL"
