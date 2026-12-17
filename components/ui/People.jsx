// People going or coming: a soft initial, the name, then their Strava and Instagram when they have them.
const hue = (s) => [...(s || '?')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

export default function People({ list, label }) {
  if (!list?.length) return null;
  return (
    <ul className="people" aria-label={label}>
      {list.map((p, i) => (
        <li key={i} className={p.is_me ? 'me' : undefined}>
          <span className="people-av" aria-hidden="true" style={{ '--h': hue(p.name) }}>{(p.name || '?').trim()[0]?.toUpperCase()}</span>
          <span className="people-who">
            <b>{p.name}{p.is_me ? <small> (you)</small> : null}</b>
            {p.tag ? <small className="muted">{p.tag}</small> : null}
          </span>
          <span className="people-links">
            {p.strava_id ? <a className="strava" href={`https://www.strava.com/athletes/${p.strava_id}`} target="_blank" rel="noopener noreferrer" aria-label={`${p.name} on Strava`}>Strava</a> : null}
            {p.instagram ? <a className="ig" href={`https://instagram.com/${p.instagram}`} target="_blank" rel="noopener noreferrer" aria-label={`${p.name} on Instagram`}>@{p.instagram}</a> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
