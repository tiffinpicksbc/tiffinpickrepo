import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Mukta, Rozha_One } from "next/font/google";
import Script from "next/script";
import { site } from "@/lib/site";
import "./globals.css";

// Both from Indian type foundries: Mukta (Ek Type) for text, Rozha One (Indian Type Foundry) for big headings.
const mukta = Mukta({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-mukta" });
const rozha = Rozha_One({ subsets: ["latin"], weight: "400", variable: "--font-rozha" });
// The editorial serif of the new desktop home page (founder, 2026-12-24, from a 21st.dev template; OFL). Not
// preloaded: phones never use it.
const editorial = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name}: Tiffin service and meal plans in Vancouver, Surrey and the Fraser Valley`,
    template: `%s | ${site.name}`,
  },
  description: site.description,
  applicationName: site.name,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: site.name,
    locale: "en_CA",
    url: "/",
    title: `${site.name}: ${site.tagline}`,
    description: site.description,
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  // lets the phone tab bar sit above the iPhone home bar (safe-area insets)
  viewportFit: "cover",
};

const plausibleDomain = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-CA" className={`${mukta.variable} ${rozha.variable} ${editorial.variable}`}>
      <body className="min-h-dvh">
        {children}
        {/* Cookieless analytics. Only loads when NEXT_PUBLIC_PLAUSIBLE_DOMAIN is set. */}
        {plausibleDomain && (
          <Script
            defer
            data-domain={plausibleDomain}
            src="https://plausible.io/js/script.js"
            strategy="afterInteractive"
          />
        )}
      </body>
    </html>
  );
}
