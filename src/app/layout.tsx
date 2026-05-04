import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { CookieBanner } from "@/components/CookieBanner";
import { PosthogProvider } from "@/components/PosthogProvider";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://arogya.purama.dev";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "AROGYA — Soin spirituel collectif mondial + sommeil + AURORA + IA Oracle + animaux",
    template: "%s · AROGYA",
  },
  description: "Soin spirituel collectif mondial + sommeil + AURORA + IA Oracle + animaux",
  applicationName: "AROGYA",
  authors: [{ name: "SASU PURAMA" }],
  alternates: { canonical: "/" },
  openGraph: {
    title: "AROGYA — Soin spirituel collectif mondial + sommeil + AURORA + IA Oracle + animaux",
    description: "Soin spirituel collectif mondial + sommeil + AURORA + IA Oracle + animaux",
    type: "website",
    locale: "fr_FR",
    siteName: "AROGYA",
    url: SITE_URL,
    images: [{ url: "/api/og", width: 1200, height: 630, alt: "AROGYA" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "AROGYA",
    description: "Soin spirituel collectif mondial + sommeil + AURORA + IA Oracle + animaux",
    images: ["/api/og"],
  },
  robots: { index: true, follow: true },
  formatDetection: { email: false, telephone: false, address: false },
};

export const viewport: Viewport = {
  themeColor: "#10B981",
  colorScheme: "dark",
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
        <PosthogProvider>{children}</PosthogProvider>
        <CookieBanner />
      </body>
    </html>
  );
}
