import type { NextConfig } from "next";
import path from "node:path";

// CSP scopée aux services réellement appelés côté client (audit security-agent
// 2026-07-10) : Supabase (auth.purama.dev, fetch + websocket Realtime),
// PostHog EU, Sentry (domaine d'ingestion variable selon la région du projet —
// wildcard des 3 régions SaaS possibles). Stripe Checkout redirige en
// `window.location.href` (AbonnementActions.tsx) — navigation top-level, pas
// une iframe/form-action, donc rien à ajouter au CSP pour Stripe.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://auth.purama.dev wss://auth.purama.dev https://eu.i.posthog.com https://*.ingest.sentry.io https://*.ingest.de.sentry.io https://*.ingest.us.sentry.io",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  // Package workspace `@purama/smarana` livré en source TS (pas de build step, cf packages/ui) —
  // Next.js n'applique SWC qu'aux packages listés ici, sinon node_modules est ignoré par défaut.
  transpilePackages: ['@purama/smarana'],
  // `@purama/smarana` vit hors de `arogya/` (lié par symlink npm `file:../packages/smarana`) —
  // sans ce flag, Next refuse de bundler un module résolu en dehors du dossier racine du projet.
  experimental: {
    externalDir: true,
    optimizePackageImports: ["lucide-react", "framer-motion", "recharts"],
  },
  outputFileTracingRoot: path.join(__dirname, '..'),
  turbopack: {
    root: path.join(__dirname, '..'),
    resolveAlias: {
      '@purama/smarana': '../packages/smarana/src/index.ts',
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    const headers = [{ source: "/:path*", headers: SECURITY_HEADERS }];
    // Dev only : l'app mobile Expo tourne en aperçu web sur un port distinct
    // (localhost:8081) pendant le dev local — le navigateur bloque le fetch
    // cross-origin vers l'API sans CORS. Auth mobile = Bearer (pas de cookie),
    // donc pas de credentials à protéger ici ; en prod, la vraie app native
    // n'a pas cette contrainte (fetch natif, pas de CORS) donc rien à ouvrir.
    if (process.env.NODE_ENV !== "production") {
      headers.push({
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "http://localhost:8081" },
          { key: "Access-Control-Allow-Methods", value: "GET, POST, PATCH, DELETE, OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Content-Type, Authorization" },
        ],
      });
    }
    return headers;
  },
};

export default nextConfig;
