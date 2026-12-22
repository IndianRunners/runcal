import { ImageResponse } from 'next/og';
import { upcoming, SEASON } from '@/lib/catalog';
import { shortDate } from '@/lib/dates';

export const dynamic = 'force-static';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = `RunCal: India’s marathon and race calendar ${SEASON}`;

// The share preview: the name, the season, and the next flagship races.
export default function Image() {
  const next = upcoming.filter((r) => r.flagship && r.next.date).slice(0, 3);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '52px 64px', background: '#121417', color: '#f7f8f6', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 36, fontWeight: 800 }}>
            <div style={{ width: 44, height: 44, borderRadius: 11, background: '#5fc69b', display: 'flex' }} />RunCal
          </div>
          <div style={{ display: 'flex', fontSize: 26, color: '#bcc0c6' }}>runcal.link</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, color: '#5fc69b', letterSpacing: 2 }}>{`INDIA · ${SEASON}`}</div>
          <div style={{ display: 'flex', flexDirection: 'column', fontSize: 76, fontWeight: 800, letterSpacing: -2, lineHeight: 1.04, marginTop: 6 }}>
            <span>Marathon & Race</span><span>Calendar</span>
          </div>
          <div style={{ display: 'flex', fontSize: 30, color: '#bcc0c6', marginTop: 12 }}>See who’s running. Go together.</div>
        </div>
        <div style={{ display: 'flex', gap: 14 }}>
          {next.map((r) => (
            <div key={r.slug} style={{ display: 'flex', flexDirection: 'column', flex: 1, padding: '16px 20px', borderRadius: 14, background: '#1d2025', border: '1px solid #3a3e45' }}>
              <div style={{ display: 'flex', fontSize: 22, fontWeight: 700, color: '#5fc69b' }}>{shortDate(r.next.date)}</div>
              <div style={{ display: 'flex', fontSize: 24, fontWeight: 700, marginTop: 4, whiteSpace: 'nowrap' }}>{r.name.length > 23 ? `${r.name.slice(0, 22).trim()}…` : r.name}</div>
              <div style={{ display: 'flex', fontSize: 21, color: '#8a9098', marginTop: 2 }}>{r.city}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
