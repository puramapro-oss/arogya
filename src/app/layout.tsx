import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { CookieBanner } from "@/components/CookieBanner";
import { PosthogProvider } from "@/components/PosthogProvider";
import { ThemeProvider } from "@/components/shared/ThemeProvider";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { ServiceWorkerRegistration } from "@/components/shared/ServiceWorkerRegistration";
import { PageTransition } from "@/components/layout/PageTransition";
import { InstallBanner } from "@/components/layout/InstallBanner";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://arogya.purama.dev";

const SITE_DESCRIPTION =
  "Cercles d'intention collectifs, Oracle du sommeil IA, wallet & parrainage — ton espace de bien-être au quotidien.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "AROGYA — Cercles d'intention, Oracle du sommeil & bien-être",
    template: "%s · AROGYA",
  },
  description: SITE_DESCRIPTION,
  applicationName: "AROGYA",
  authors: [{ name: "SASU PURAMA" }],
  alternates: { canonical: "/" },
  openGraph: {
    title: "AROGYA — Cercles d'intention, Oracle du sommeil & bien-être",
    description: SITE_DESCRIPTION,
    type: "website",
    locale: "fr_FR",
    siteName: "AROGYA",
    url: SITE_URL,
    images: [{ url: "/api/og", width: 1200, height: 630, alt: "AROGYA" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "AROGYA",
    description: SITE_DESCRIPTION,
    images: ["/api/og"],
  },
  robots: { index: true, follow: true },
  formatDetection: { email: false, telephone: false, address: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0A0A0F" },
    { media: "(prefers-color-scheme: light)", color: "#FAFAF8" },
  ],
  colorScheme: "dark light",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      className={`${inter.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ThemeProvider>
          <ErrorBoundary>
            <PosthogProvider>
              <PageTransition>{children}</PageTransition>
            </PosthogProvider>
            <CookieBanner />
            <InstallBanner />
            <ServiceWorkerRegistration />
          </ErrorBoundary>
        </ThemeProvider>
      </body>
    </html>
  );
}
