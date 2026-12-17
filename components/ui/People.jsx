// People going or coming: name, then their Strava and Instagram when they have them.
export default function People({ list, label }) {
  if (!list?.length) return null;
  return (
    <ul className="people" aria-label={label}>
      {list.map((p, i) => (
        <li key={i}>
          <b>{p.name}{p.is_me ? <small> (you)</small> : null}</b>
          {p.tag ? <small className="muted">{p.tag}</small> : null}
          <span className="people-links">
            {p.strava_id ? <a href={`https://www.strava.com/athletes/${p.strava_id}`} target="_blank" rel="noopener noreferrer">Strava</a> : null}
            {p.instagram ? <a href={`https://instagram.com/${p.instagram}`} target="_blank" rel="noopener noreferrer">@{p.instagram}</a> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
