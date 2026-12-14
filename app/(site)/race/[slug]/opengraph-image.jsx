import { ImageResponse } from 'next/og';
import { races, raceBySlug } from '@/lib/catalog';
import { medDate } from '@/lib/dates';

export const dynamic = 'force-static';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Race details on RunCal';
export function generateStaticParams() { return races.map((r) => ({ slug: r.slug })); }

export default async function Image({ params }) {
  const r = raceBySlug((await params).slug);
  const e = r.next;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, background: '#f6f5f1', color: '#121417', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 34, fontWeight: 800 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: '#df4f25', display: 'flex' }} />RunCal
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ fontSize: 76, fontWeight: 800, letterSpacing: -3, lineHeight: 1.02 }}>{r.name}</div>
          <div style={{ fontSize: 36, color: '#444a52' }}>{`${medDate(e?.date ?? null)} · ${r.city}`}</div>
        </div>
        <div style={{ display: 'flex', gap: 14, fontSize: 30 }}>
          {(e?.distances || []).slice(0, 5).map((d) => <div key={d} style={{ display: 'flex', padding: '8px 20px', background: '#e9e8e2', borderRadius: 12 }}>{d}</div>)}
          {e?.registration_closes && <div style={{ display: 'flex', padding: '8px 20px', background: '#fcebe4', color: '#b23b16', borderRadius: 12 }}>{`Entries close ${medDate(e.registration_closes)}`}</div>}
        </div>
      </div>
    ),
    size,
  );
}
