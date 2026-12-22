import Connect from '@/components/connect/Connect';
import { races } from '@/lib/catalog';

export const metadata = {
  title: 'Connect with runners you meet, even with no signal',
  description: 'A QR code with your Strava, Instagram or number in it. Any phone’s camera saves it as a contact, with no app and no network, so the friend you made at the finish line is not lost.',
  alternates: { canonical: '/connect/' },
  robots: { index: false }, // shared by link only: nothing on the site points here
};

const list = races.filter((r) => r.next?.date).map((r) => ({ name: r.name, city: r.city, date: r.next.date }));

export default function ConnectPage() {
  return (
    <main className="page page-narrow">
      <header className="page-head">
        <h1>Connect</h1>
        <p className="muted">Met someone on the run? They point their camera at your code and you are in their contacts. No app, no signal needed.</p>
      </header>
      <Connect races={list} />
    </main>
  );
}
