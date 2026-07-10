import type { MetadataRoute } from "next";
import { ROUTES } from "@/lib/routes";

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://arogya.purama.dev";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          ROUTES.dashboard,
          "/api/",
          ROUTES.callback,
          "/parametres",
          ROUTES.onboarding,
          "/admin",
          "/cercles",
          "/oracle-sommeil",
        ],
      },
    ],
    sitemap: `${BASE}/sitemap.xml`,
    host: BASE,
  };
}
