import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import "../globals.css";
import { ReactQueryProvider } from "@/lib/react-query";
import { Toaster } from "react-hot-toast";
import { getSiteUrl } from "@/lib/url";
import { SITE_NAME } from "@/lib/seo";
import { PublicI18nProvider } from "@/lib/i18n/PublicI18nProvider";
import { getLocaleConfig, isPublicLocale, normalizePublicLocale } from "@/lib/i18n/config";
import { getPublicMessageOverrides, translatePublicMessage } from "@/lib/i18n/messages";
import { buildPublicRobots, type LocaleRouteParams } from "@/lib/i18n/server";
import TrackingCode, { type PublicTrackingConfig } from "@/components/analytics/TrackingCode";
import StorefrontTracker from "@/components/analytics/StorefrontTracker";
import AnnouncementBar from "@/components/store/promo/AnnouncementBar";
import PromoPopup from "@/components/store/promo/PromoPopup";
import { getMerchandising } from "@/services/storefront.server";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const displayFont = Bricolage_Grotesque({
  variable: "--font-kv-display",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

// Monospace is only used for SKU / tracking numbers; don't let its preload
// compete with the main font and the LCP image.
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});

const SITE_DESCRIPTION =
  "Kavten sells working model engines, Stirling and steam engines, RC vehicles, 3D metal kits and spare parts, shipped worldwide.";

// Nothing is prerendered at build time (the Docker build has no backend);
// pages render on first request and are then served from the ISR cache.
export async function generateStaticParams() {
  return [];
}

async function getTrackingConfig(): Promise<PublicTrackingConfig | null> {
  try {
    const backend = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '');
    const response = await fetch(`${backend}/api/v1/public/analytics/config`, {
      next: { revalidate: 300, tags: ['analytics-config'] },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    const payload = await response.json() as { success?: boolean; data?: PublicTrackingConfig };
    return payload.success && payload.data ? payload.data : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: LocaleRouteParams }): Promise<Metadata> {
  const siteUrl = getSiteUrl();
  const locale = normalizePublicLocale((await params).locale);
  const localizedTitle = translatePublicMessage(locale, 'products.title');
  const localizedDescription = locale === 'en'
    ? SITE_DESCRIPTION
    : translatePublicMessage(locale, 'products.description');
  // Canonical/alternates are declared per page; private route groups opt out
  // of indexing in their own layouts.
  return {
    metadataBase: new URL(siteUrl),
    applicationName: SITE_NAME,
    title: {
      default: `${localizedTitle} | ${SITE_NAME}`,
      template: `%s | ${SITE_NAME}`,
    },
    description: localizedDescription,
    keywords: [
      "model engines",
      "working model engine",
      "Stirling engine",
      "steam engine model",
      "nitro RC car",
      "RC helicopter",
      "3D metal model kit",
      "V8 engine model",
      "engine model kit",
      "Kavten",
    ].join(", "),
    publisher: SITE_NAME,
    // Default for every locale route: only indexable languages are advertised;
    // pages that really publish a translation override this with their own
    // translation-aware robots value.
    robots: buildPublicRobots(locale),
    openGraph: {
      type: "website",
      locale: getLocaleConfig(locale).hreflang.replace('-', '_'),
      siteName: SITE_NAME,
      title: `${localizedTitle} | ${SITE_NAME}`,
      description: localizedDescription,
      images: [
        {
          url: "/images/og-image.jpg",
          width: 1200,
          height: 630,
          alt: "Kavten - Model Engines & RC",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${localizedTitle} | ${SITE_NAME}`,
      description: localizedDescription,
      images: ["/images/og-image.jpg"],
    },
    verification: {
      google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    },
  };
}

export default async function RootLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: LocaleRouteParams;
}>) {
  const { locale: rawLocale } = await params;
  if (!isPublicLocale(rawLocale)) notFound();
  const locale = normalizePublicLocale(rawLocale);
  const localeConfig = getLocaleConfig(locale);
  const [trackingConfig, merchandising] = await Promise.all([getTrackingConfig(), getMerchandising()]);

  return (
    <html lang={localeConfig.hreflang} dir={localeConfig.dir} className={`scroll-smooth ${geistSans.variable} ${geistMono.variable} ${displayFont.variable}`} suppressHydrationWarning>
      <head>
        <TrackingCode config={trackingConfig} />
        <link rel="icon" href="/favicon.ico?v=20261206" sizes="any" />
        <link rel="icon" href="/favicon-48x48.png?v=20261206" sizes="48x48" type="image/png" />
        <link rel="icon" href="/favicon-96x96.png?v=20261206" sizes="96x96" type="image/png" />
        <link rel="icon" href="/android-chrome-192x192.png?v=20261206" sizes="192x192" type="image/png" />
        <link rel="icon" href="/favicon-32x32.png?v=20261206" sizes="32x32" type="image/png" />
        <link rel="icon" href="/favicon-16x16.png?v=20261206" sizes="16x16" type="image/png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=20261206" sizes="180x180" />
        <link rel="manifest" href="/site.webmanifest" />
        <meta name="theme-color" content="#d7192a" />
      </head>
      <body className="antialiased font-sans">
        <StorefrontTracker />
        <ReactQueryProvider>
          <PublicI18nProvider initialLocale={locale} messageOverrides={getPublicMessageOverrides(locale)}>
            {merchandising?.announcement ? <AnnouncementBar announcement={merchandising.announcement} /> : null}
            {children}
            {merchandising?.popup ? <PromoPopup popup={merchandising.popup} /> : null}
            <Toaster
              position="top-right"
              toastOptions={{
                duration: 4000,
                style: {
                  background: '#363636',
                  color: '#fff',
                },
                success: {
                  duration: 3000,
                  iconTheme: {
                    primary: '#10B981',
                    secondary: '#fff',
                  },
                },
                error: {
                  duration: 5000,
                  iconTheme: {
                    primary: '#EF4444',
                    secondary: '#fff',
                  },
                },
              }}
            />
          </PublicI18nProvider>
        </ReactQueryProvider>
      </body>
    </html>
  );
}
