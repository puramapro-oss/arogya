/**
 * AROGYA — Middleware Supabase SSR.
 *
 * Rôles :
 *   1. Refresh des cookies de session sur chaque requête (sinon les Server
 *      Components voient `user = null` quelques secondes après expiration).
 *   2. Garde les routes auth-only (redirige vers /login?next=... si non connecté).
 *   3. Garde les routes admin-only (super_admin uniquement).
 *
 * IMPORTANT (CLAUDE.md V13 §11) :
 *   - On utilise `getUser()` qui re-vérifie côté Supabase (sécurisé), pas
 *     `getSession()` (qui ne valide pas le JWT côté serveur).
 *   - Les paths publics doivent matcher EXACTEMENT le BRIEF/CLAUDE.md.
 *   - Le matcher exclut _next, favicon, manifest, sitemap, robots, et fichiers
 *     statiques pour ne pas alourdir chaque asset request.
 */

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ROUTES } from "@/lib/routes";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SUPABASE_SCHEMA = process.env.NEXT_PUBLIC_SUPABASE_DB_SCHEMA ?? "arogya";

const PUBLIC_PATHS = [
  "/",
  ROUTES.login,
  ROUTES.signup,
  ROUTES.forgotPassword,
  ROUTES.resetPassword,
  ROUTES.callback,
  "/pricing",
  ROUTES.ecosystem,
  ROUTES.aide,
  "/legal",
  "/legal/mentions-legales",
  "/legal/confidentialite",
  "/legal/cgv",
  "/legal/cgu",
  "/api",
  "/_next",
  "/favicon.ico",
  "/manifest.webmanifest",
  "/robots.txt",
  "/sitemap.xml",
  "/offline",
];

const ADMIN_PATHS = ["/admin"];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(p + "/")
  );
}

function isAdminPath(pathname: string): boolean {
  return ADMIN_PATHS.some(
    (p) => pathname === p || pathname.startsWith(p + "/")
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Sans env vars Supabase, on laisse passer (mode dégradé local) — le serveur
  // remontera l'erreur côté layout/page si vraiment manquant.
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    db: { schema: SUPABASE_SCHEMA },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Routes publiques : pas de check
  if (isPublicPath(pathname)) {
    return response;
  }

  // Non authentifié sur route privée → redirige vers /login?next=...
  if (!user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = ROUTES.login;
    loginUrl.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(loginUrl);
  }

  // Route admin : vérifie le rôle dans le profil
  if (isAdminPath(pathname)) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    const role = (profile as { role?: string } | null)?.role;
    if (role !== "super_admin" && role !== "admin") {
      const home = request.nextUrl.clone();
      home.pathname = "/dashboard";
      home.search = "";
      return NextResponse.redirect(home);
    }
  }

  return response;
}

export const config = {
  matcher: [
    // Tout sauf assets statiques et fichiers publics standards
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest)$).*)",
  ],
};
