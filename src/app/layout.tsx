import { jsonLdHtml } from '@/lib/json-ld'
import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import "./dark.css";
import { Analytics } from '@vercel/analytics/next';
import CookieConsentBar from '@/components/CookieConsentBar';
import GoogleAnalytics from '@/components/GoogleAnalytics';
import UtmAttributionCapture from '@/components/UtmAttributionCapture';
import { THEME_BOOTSTRAP_SCRIPT } from '@/lib/theme';

function getSiteUrl(): string {
  if (typeof process !== 'undefined') {
    if (process.env.NEXT_PUBLIC_SITE_URL) {
      return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '')
    }
    if (process.env.VERCEL_URL) {
      return `https://${process.env.VERCEL_URL}`.replace(/\/+$/, '')
    }
  }
  return 'https://fibi.world'
}

const siteUrl = getSiteUrl()
const defaultTitle = 'FIBI — Less scrolling. More living.'
const defaultDescription =
  'Find days out, weekends and trips worth doing in the UK. Save what inspires you, plan the visit, and see what it may cost. Free to start.'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: defaultTitle,
    template: '%s | FIBI',
  },
  description: defaultDescription,
  applicationName: 'FIBI',
  keywords: [
    'FIBI',
    'Feebee',
    'UK days out',
    'weekend breaks',
    'travel planning',
    'save Instagram travel',
    'free travel app',
  ],
  openGraph: {
    title: defaultTitle,
    description: defaultDescription,
    type: 'website',
    locale: 'en_GB',
    siteName: 'FIBI',
    url: '/',
    images: [
      {
        url: '/hero-image.png',
        width: 1200,
        height: 630,
        alt: defaultTitle,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: defaultTitle,
    description: defaultDescription,
    images: ['/hero-image.png'],
  },
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'FIBI',
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0A0A1C",
};

const structuredData = [
  {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'FIBI',
    alternateName: 'Feebee',
    url: siteUrl,
    logo: `${siteUrl}/fibi-mark.png`,
    description: defaultDescription,
    areaServed: {
      '@type': 'Country',
      name: 'United Kingdom',
    },
  },
  {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'FIBI',
    alternateName: 'Feebee',
    applicationCategory: 'https://schema.org/TravelApplication',
    operatingSystem: 'Web',
    description: defaultDescription,
    url: siteUrl,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'GBP',
      description: 'Free to start',
    },
  },
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'FIBI',
    url: siteUrl,
    description: defaultDescription,
  },
]

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-GB" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} />
        <link rel="manifest" href="/api/manifest" />
        <link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192" />
        <link rel="icon" href="/icon-512.png" type="image/png" sizes="512x512" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="black-translucent"
        />
        <meta name="apple-mobile-web-app-title" content="FIBI" />
        <meta property="fb:app_id" content="25519623950997349" />
      </head>
      <body className={`${GeistSans.variable} ${GeistMono.variable} ${GeistSans.className}`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={jsonLdHtml(structuredData)}
        />
        {children}
        <CookieConsentBar />
        <GoogleAnalytics />
        <Analytics />
        <Suspense fallback={null}>
          <UtmAttributionCapture />
        </Suspense>
      </body>
    </html>
  );
}

