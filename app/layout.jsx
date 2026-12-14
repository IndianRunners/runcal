import './globals.css';
import { Instrument_Serif, Inter_Tight } from 'next/font/google';
import { AppProvider } from '@/components/AppState';
import Header from '@/components/Header';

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

export const metadata = {
  title: 'RunCal — every race, and who is going',
  description:
    'A calendar of Indian races with the people layer: see who is going, who is in your city, add the race to your calendar, and join a shakeout before the start.',
  openGraph: {
    title: 'RunCal — every race, and who is going',
    description:
      'Real Indian races, the people in your city running them, and a shakeout before the start line.',
    type: 'website',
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
