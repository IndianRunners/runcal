// Race goals: a distance, then a target time or just for fun. Stored as
// "hm:120" (a sub-2 half) or "10k:fun"; the database checks the shape.
export const DISTS = [
  { d: '5k', name: '5K', km: 5, bucket: '5k', times: [20, 25, 30, 35] },
  { d: '10k', name: '10K', km: 10, bucket: '10k', times: [45, 50, 60, 70] },
  { d: 'hm', name: 'Half', km: 21.0975, bucket: 'half-marathon', times: [105, 120, 150] },
  { d: 'm', name: 'Marathon', km: 42.195, bucket: 'marathon', times: [210, 240, 270, 300] },
  { d: 'tri', name: 'Triathlon', bucket: 'triathlon', times: [], multi: true },
  { d: 'du', name: 'Duathlon', bucket: 'duathlon', times: [], multi: true },
];
// 25 for a 5K, 1:45 or 2 for a half: how runners say it.
export const target = (min, km) => (km <= 10 ? `${min}` : `${Math.floor(min / 60)}${min % 60 ? `:${String(min % 60).padStart(2, '0')}` : ''}`);
export function goalOf(v) {
  const [d, t] = String(v || '').split(':');
  const x = DISTS.find((y) => y.d === d);
  const min = Number(t);
  if (!x || (t !== 'fun' && !(min > 0))) return null;
  const fun = t === 'fun';
  return { v, d, km: x.km, bucket: x.bucket, multi: !!x.multi, s: fun ? null : min * 60,
    label: fun ? (x.multi ? `${x.name} to finish` : `${x.name} for fun`) : `Sub-${target(min, x.km)} ${x.name}` };
}
// The slowest whole-second pace that still finishes under the time.
export const neededPace = (g) => (g.s ? Math.ceil(g.s / g.km) - 1 : null);
