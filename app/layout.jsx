import './globals.css';
import { Instrument_Serif, Inter_Tight } from 'next/font/google';
import { AppProvider } from '@/components/AppState';
import Header from '@/components/Header';
import { SITE_NAME, SITE_URL } from '@/lib/site';

const serif = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
  variable: '--font-serif',
  display: 'swap',
});

const sans = Inter_Tight({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const defaultTitle = 'RunCal — every race, and who is going';
const defaultDescription =
  'A calendar of Indian races with the people layer: see who is going, who is in your city, add the race to your calendar, and join a shakeout before the start.';

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: defaultTitle,
    template: `%s · ${SITE_NAME}`,
  },
  description: defaultDescription,
  applicationName: SITE_NAME,
  alternates: { canonical: '/' },
  openGraph: {
    title: defaultTitle,
    description:
      'Real Indian races, the people in your city running them, and a shakeout before the start line.',
    url: '/',
    siteName: SITE_NAME,
    type: 'website',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'RunCal — every race, and who is going' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: defaultTitle,
    description:
      'Real Indian races, the people in your city running them, and a shakeout before the start line.',
    images: ['/og.png'],
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <body>
        <AppProvider>
          <Header />
          {children}
        </AppProvider>
      </body>
    </html>
  );
}
