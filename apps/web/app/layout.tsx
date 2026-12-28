import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { LangProvider } from "@/contexts/LangContext";
import { WWW_REDIRECT_SCRIPT } from "@/lib/wwwRedirect";
import { TrackVisit } from "@/components/TrackVisit";
import "./globals.css";

// Self-hosted: next/font/google fetches at build time and failed CI intermittently.
const nunito = localFont({
  src: "../node_modules/@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2",
  weight: "200 1000",
  variable: "--kl-font-body",
  display: "swap"
});

const sora = localFont({
  src: "../node_modules/@fontsource-variable/sora/files/sora-latin-wght-normal.woff2",
  weight: "100 800",
  variable: "--kl-font-heading",
  display: "swap"
});

export const viewport: Viewport = { themeColor: "#071A2C" };

export const metadata: Metadata = {
  metadataBase: new URL("https://kangalearner.com.au"),
  title: {
    default: "KangaLearner | Australian Learner Test Practice",
    template: "%s | KangaLearner"
  },
  description:
    "Free learner licence test practice in English, Portuguese and Spanish. " +
    "Covers all road rule topics: signs, speed limits, give way, alcohol laws and more. " +
    "Used by immigrants across Australia preparing for their state learner test, in all 8 states and territories.",
  keywords: [
    "learner test practice Australia",
    "WA learner test",
    "NSW learner test",
    "VIC learner permit test",
    "QLD road rules test",
    "driving test practice",
    "learner licence Australia",
    "driver knowledge test",
    "prova de habilitação Austrália",
    "examen de manejo Australia",
    "immigrant driving test Australia"
  ],
  authors: [{ name: "KangaLearner" }],
  creator: "KangaLearner",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" }
    ],
    shortcut: "/favicon.svg",
    apple: "/icon-192.png"
  },
  openGraph: {
    title: "KangaLearner | Pass Your Australian Learner Test",
    description:
      "Practice learner test topics in English, Portuguese or Spanish. Free mock test with real questions from your state. Available now for all 8 states and territories.",
    type: "website",
    url: "https://kangalearner.com.au",
    siteName: "KangaLearner",
    locale: "en_AU"
  },
  twitter: {
    card: "summary_large_image",
    title: "KangaLearner | Australian Learner Test Practice",
    description: "Free learner test practice in 3 languages. Pass first time."
  },
  verification: {
    google: "VWJLwG7qyIDqJQqIS5mjS4y2qk_IHETiRbzcsgjpuSc"
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true }
  }
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? "";

  return (
    <html lang="en" className={`${nunito.variable} ${sora.variable}`} suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: WWW_REDIRECT_SCRIPT }} />
        {/* Apply stored theme before first paint to avoid flash */}
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `try{var k='kl-theme',l='kanga-theme';var t=localStorage.getItem(k);if(!t){t=localStorage.getItem(l);if(t){localStorage.setItem(k,t);localStorage.removeItem(l)}}if(t==='dark'||t==='light')document.documentElement.dataset.theme=t;else if(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches)document.documentElement.dataset.theme='dark'}catch(e){}`
          }}
        />
      </head>
      <body suppressHydrationWarning>
        <script
          nonce={nonce}
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: "KangaLearner",
              url: "https://kangalearner.com.au",
              description:
                "Australian learner driving test practice in English, Portuguese and Spanish, " +
                "covering all 8 states and territories.",
              applicationCategory: "EducationApplication",
              operatingSystem: "Web",
              offers: {
                "@type": "Offer",
                price: "0",
                priceCurrency: "AUD",
                availability: "https://schema.org/InStock"
              },
              inLanguage: ["en", "pt", "es"],
              areaServed: {
                "@type": "Country",
                name: "Australia"
              },
              audience: {
                "@type": "Audience",
                audienceType: "Immigrants and new residents in Australia"
              }
            })
          }}
        />
        <TrackVisit />
        <LangProvider>{children}</LangProvider>
      </body>
    </html>
  );
}
