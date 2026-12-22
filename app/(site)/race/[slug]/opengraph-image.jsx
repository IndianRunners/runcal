import { ImageResponse } from 'next/og';
import { races, raceBySlug } from '@/lib/catalog';
import { longDate } from '@/lib/dates';

// The card WhatsApp and others show when a race link is shared.
export const dynamic = 'force-static';
export const dynamicParams = false;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Race on RunCal';
export const generateStaticParams = () => races.map((r) => ({ slug: r.slug }));

export default async function Image({ params }) {
  const r = raceBySlug((await params).slug);
  const e = r.next;
  const dists = (e || r.last)?.distances || [];
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, background: '#f7f8f6', color: '#121417', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 34, fontWeight: 800 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: '#17694c', display: 'flex' }} />RunCal
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', fontSize: r.name.length > 34 ? 62 : 80, fontWeight: 800, letterSpacing: -2.5, lineHeight: 1.04 }}>{r.name}</div>
          <div style={{ display: 'flex', fontSize: 40, color: '#17694c', fontWeight: 700 }}>{e?.date ? longDate(e.date) : 'Date to be announced'}</div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 32, color: '#444a52' }}>
          <span>{`${r.city}, ${r.state}`}</span>
          <span>{dists.slice(0, 4).join(' · ')}</span>
        </div>
      </div>
    ),
    size,
  );
}
