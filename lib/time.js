// "3:45:12", "45:12" or "1:02:03" to seconds; null when it is not a time.
export function parseTime(s) {
  const m = /^\s*(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d)\s*$/.exec(s || '');
  if (!m) return null;
  const t = Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  return t > 0 ? t : null;
}
export const showTime = (t) => (t >= 3600 ? `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}` : `${Math.floor(t / 60)}`) + `:${String(t % 60).padStart(2, '0')}`;
// Race labels round the two classic distances; pace uses the real ones.
export const exactKm = (k) => (k === 42.2 ? 42.195 : k === 21.1 ? 21.0975 : k);
