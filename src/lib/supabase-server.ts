/**
 * AROGYA — Supabase server client.
 *
 * À utiliser dans :
 *   - Route Handlers (`src/app/api/**`)
 *   - Server Components (lecture only)
 *   - Server Actions
 *
 * Le service_role client (`getSupabaseService`) est réservé au backend
 * et bypass RLS — JAMAIS l'exporter dans un client component.
 */

import { createServerClient } from "@supabase/ssr";
import { createClient as createPgClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SUPABASE_SCHEMA = process.env.NEXT_PUBLIC_SUPABASE_DB_SCHEMA ?? "arogya";

function assertEnv() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error(
      "Supabase env vars manquantes côté serveur : NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_ANON_KEY requises."
    );
  }
}

/**
 * Client SSR avec session utilisateur (cookies). Respecte RLS.
 * Next 15+ : `cookies()` retourne une Promise — on doit l'awaiter.
 *
 * `req` optionnel : si fourni ET qu'un header `Authorization: Bearer <jwt>` est
 * présent, ce JWT prend le pas sur les cookies (app mobile Expo — pas de
 * cookies HttpOnly côté natif, cf ~/purama/SKILLS/NATIVE.md). Signature
 * rétrocompatible : tous les appels existants `getSupabaseServer()` sans
 * argument continuent de fonctionner à l'identique (cookies uniquement).
 */
export async function getSupabaseServer(req?: NextRequest) {
  assertEnv();

  const bearer = req?.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (bearer) {
    return createServerClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
      db: { schema: SUPABASE_SCHEMA },
      cookies: { getAll: () => [], setAll: () => {} },
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
  }

  const cookieStore = await cookies();

  return createServerClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
    db: { schema: SUPABASE_SCHEMA },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Component context — set cookies n'est pas autorisé. C'est attendu
          // pour les composants en lecture seule, ignorer silencieusement.
        }
      },
    },
  });
}

/**
 * Client service_role (bypass RLS). Réservé aux jobs backend critiques :
 * - webhooks Stripe
 * - jobs CRON
 * - création initiale profile
 *
 * INTERDIT côté client.
 */
let serviceClient: ReturnType<typeof createPgClient> | null = null;

export function getSupabaseService() {
  if (serviceClient) return serviceClient;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY manquant — accès service_role indisponible.");
  }
  // Sans generic Database, le type de `db.schema` est restreint à `"public"`.
  // On crée le client default puis on chaîne `.schema(SUPABASE_SCHEMA)` au
  // moment des queries. Les helpers ci-dessous wrappent ça pour DX.
  serviceClient = createPgClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return serviceClient;
}

/**
 * Helper : service client déjà chaîné sur le schéma `arogya`.
 * Utilise un cast `as never` pour contourner la contrainte typings Supabase
 * qui suppose `schema = "public"` quand aucun generic Database n'est fourni.
 */
export function getSupabaseServiceClient() {
  return getSupabaseService().schema(SUPABASE_SCHEMA as never);
}
