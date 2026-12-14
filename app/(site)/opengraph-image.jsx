import { ImageResponse } from 'next/og';
import { upcoming } from '@/lib/catalog';

export const dynamic = 'force-static';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'RunCal: Indian race calendar';

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, background: '#f6f5f1', color: '#121417', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 34, fontWeight: 800 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: '#df4f25', display: 'flex' }} />RunCal
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', fontSize: 84, fontWeight: 800, letterSpacing: -3, lineHeight: 1.02 }}>
          <span>Every Indian race,</span><span style={{ color: '#df4f25' }}>and the day entries close.</span>
        </div>
        <div style={{ fontSize: 32, color: '#444a52', display: 'flex' }}>{`${upcoming.length} upcoming races · follow one, get an email before registration closes`}</div>
      </div>
    ),
    size,
  );
}
