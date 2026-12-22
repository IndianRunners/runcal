import './globals.css';
import localFont from 'next/font/local';
import { SessionProvider } from '@/components/account/Session';
import { SITE } from '@/lib/catalog';
import { siteLd, ld } from '@/lib/seo';

// The same woff2 files Google served for these two faces, kept in the repo so the build
// never reaches fonts.googleapis.com. See fonts/README.md.
const sans = localFont({ src: '../fonts/inter-tight-latin.woff2', weight: '100 900', style: 'normal', variable: '--font-sans', display: 'swap' });
// Display face: Bricolage Grotesque (SIL Open Font License), for headings and numbers.
const display = localFont({ src: '../fonts/bricolage-grotesque-latin.woff2', weight: '200 800', style: 'normal', variable: '--font-display', display: 'swap' });

export const metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'RunCal · India’s Marathon & Race Calendar', template: '%s · RunCal' },
  description: 'India’s flagship marathons and big-city races in one calendar. See how many runners are going, say you’re going, host a run others can join, and share your season as one link.',
  openGraph: { siteName: 'RunCal', type: 'website', locale: 'en_IN' },
  twitter: { card: 'summary_large_image' },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
  alternates: {
    canonical: '/',
    languages: { 'en-IN': '/', 'x-default': '/' },
    types: { 'application/rss+xml': '/feed.xml', 'text/calendar': '/calendar.ics' },
  },
  keywords: ['running races India', 'marathon calendar India', 'half marathon', '10K', 'race registration deadline', 'marathons 2027'],
  category: 'sports',
  icons: { apple: '/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'RunCal', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
  // Search console verification, set in Vercel env when each console is set up.
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION || undefined,
    yandex: process.env.NEXT_PUBLIC_YANDEX_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_VERIFICATION ? { 'msvalidate.01': process.env.NEXT_PUBLIC_BING_VERIFICATION } : undefined,
  },
};

export const viewport = {
  width: 'device-width', initialScale: 1, viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#17191d' },
  ],
};

export default function RootLayout({ children }) {
  return (
    <html lang="en-IN" className={`${sans.variable} ${display.variable}`}>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={ld(siteLd)} />
        <SessionProvider>
          {children}
        </SessionProvider>
      </body>
    </html>
  );
}
