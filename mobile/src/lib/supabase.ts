/**
 * AROGYA mobile — Supabase client.
 *
 * - `react-native-url-polyfill/auto` DOIT être importé avant `@supabase/supabase-js`,
 *   sinon crash au boot (cf ~/purama/SKILLS/NATIVE.md).
 * - Pas de cookies HttpOnly côté natif → session stockée via expo-secure-store
 *   (chiffré, jamais AsyncStorage en clair) sur iOS/Android.
 * - `expo-secure-store` n'implémente PAS son API sur le target web (`getValueWithKeyAsync
 *   is not a function`, crash immédiat au boot) — la cible web n'est pas une surface
 *   livrée (le PWA AROGYA est l'app Next.js séparée), seulement utile en dev/preview
 *   local ici, donc fallback `localStorage` sur web plutôt que planter.
 * - Schéma `arogya` explicite (même contrainte que le client web, cf
 *   src/lib/supabase.ts côté Next.js) — sans ça PostgREST cherche
 *   `public.profiles` et échoue.
 */
import "react-native-url-polyfill/auto";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const SUPABASE_SCHEMA = process.env.EXPO_PUBLIC_SUPABASE_DB_SCHEMA ?? "arogya";

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error(
    "Supabase env vars manquantes : EXPO_PUBLIC_SUPABASE_URL et EXPO_PUBLIC_SUPABASE_ANON_KEY sont requises."
  );
}

const webStorageAdapter = {
  getItem: async (key: string) => globalThis.localStorage?.getItem(key) ?? null,
  setItem: async (key: string, value: string) => globalThis.localStorage?.setItem(key, value),
  removeItem: async (key: string) => globalThis.localStorage?.removeItem(key),
};

const secureStoreAdapter =
  Platform.OS === "web"
    ? webStorageAdapter
    : {
        getItem: SecureStore.getItemAsync,
        setItem: SecureStore.setItemAsync,
        removeItem: SecureStore.deleteItemAsync,
      };

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  db: { schema: SUPABASE_SCHEMA },
  auth: {
    storage: secureStoreAdapter,
    flowType: "pkce",
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
