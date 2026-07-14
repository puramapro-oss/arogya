import type { MetadataRoute } from "next";

/**
 * PWA manifest générique. Couleurs/icônes overridables via env.
 * Personnalise `categories` et `shortcuts` après bootstrap selon le domaine de l'app.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AROGYA — Cercles d'intention, Oracle du sommeil & bien-être",
    short_name: "AROGYA",
    description:
      "Cercles d'intention collectifs, Oracle du sommeil IA, wallet & parrainage — ton espace de bien-être au quotidien.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: process.env.NEXT_PUBLIC_BG_COLOR ?? "#0A0A0F",
    theme_color: process.env.NEXT_PUBLIC_THEME_COLOR ?? "#10B981",
    lang: "fr",
    scope: "/",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    categories: ["productivity", "lifestyle", "health"],
    shortcuts: [
      { name: "Cercles d'intention", url: "/cercles" },
      { name: "Oracle du sommeil", url: "/oracle-sommeil" },
      { name: "Wallet", url: "/wallet" },
    ],
  };
}
