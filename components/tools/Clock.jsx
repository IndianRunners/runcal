'use client';
// Hours, minutes and seconds in boxes a thumb can hit. value and onChange are in seconds.
export default function Clock({ label, value, onChange, hours = true }) {
  const t = Math.round(value);
  const parts = hours ? [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60] : [Math.floor(t / 60), t % 60];
  const names = hours ? ['hours', 'minutes', 'seconds'] : ['minutes', 'seconds'];
  const set = (i, text) => {
    const n = Math.min(Number(text.replace(/\D/g, '').slice(-2)), i ? 59 : hours ? 47 : 59);
    onChange(parts.map((p, k) => (k === i ? n : p)).reduce((sum, p) => sum * 60 + p, 0));
  };
  return (
    <fieldset className="clock" aria-label={label}>
      {parts.map((p, i) => (
        <span key={names[i]}>
          <input inputMode="numeric" value={p} aria-label={`${label}, ${names[i]}`} onFocus={(e) => e.target.select()} onChange={(e) => set(i, e.target.value)} />
          <small>{names[i][0]}</small>
        </span>
      ))}
    </fieldset>
  );
}
