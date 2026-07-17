/**
 * AROGYA mobile — iOS-App-Store-safe subscribe flow.
 *
 * Per Apple guideline 3.1.1, apps using external payment (Stripe, not Apple IAP)
 * CANNOT show subscription prices or purchase CTAs in native UI. Compliant
 * pattern: neutral-text button opens the web subscribe page in Safari via
 * Linking.openURL (not in-app browser, to avoid Apple rejection for "circumventing
 * IAP"). After Stripe checkout, web redirects back into app via Universal Link.
 *
 * See ~/purama/SKILLS/NATIVE.md for full rationale.
 */
import * as Linking from "expo-linking";
import { Alert } from "react-native";

const WEB_BASE = "https://arogya.purama.dev";
const APP_SCHEME = "arogya://activate";

/**
 * Opens the web subscribe page in Safari. iOS-compliant: no pricing in the
 * native UI, the button that calls this must use NEUTRAL wording like "Continuer"
 * or "Débloquer l'accès", NEVER "S'abonner"/"Upgrade"/"9.99€".
 *
 * Flow: mobile → Safari opens /pricing?return=arogya://activate → user selects
 * plan → Stripe checkout with returnUrl=arogya://activate → after payment, Stripe
 * redirects to returnUrl → app opens via Universal Link → deep link handler refreshes
 * subscription state.
 */
export async function openSubscribeFlow(userId?: string) {
  const params = new URLSearchParams();
  params.set("return", APP_SCHEME);
  if (userId) params.set("user", userId);
  params.set("app", "arogya");

  const url = `${WEB_BASE}/pricing?${params.toString()}`;

  const supported = await Linking.canOpenURL(url);
  if (!supported) {
    Alert.alert("Erreur", "Impossible d'ouvrir le navigateur. Réessaie.");
    return;
  }

  await Linking.openURL(url);
}

/**
 * Checks if a deep link is the subscribe-return flow, returns true if so.
 * Caller should then refresh the subscription state to reflect the new paid status.
 */
export function isSubscribeReturnLink(url: string | null): boolean {
  return url?.startsWith(APP_SCHEME) ?? false;
}
