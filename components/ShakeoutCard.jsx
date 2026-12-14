import Link from 'next/link';
import { avatarClass, clockLabel, initials, longDate } from '@/lib/format';

export default function ShakeoutCard({ shakeout, raceName }) {
  return (
    <Link href={`/shakeout/${shakeout.slug}/`} className="shake">
      <div className="shake-top">
        <h3>{shakeout.title}</h3>
        <span className="near">{shakeout.people.length} going</span>
      </div>
      <div className="when">
        {longDate(shakeout.date)} · {clockLabel(shakeout.time)} · {shakeout.city}
      </div>
      <div className="where">{shakeout.place}</div>
      <div className="host">
        <span className={avatarClass(shakeout.host)} aria-hidden="true">
          {initials(shakeout.host)}
        </span>
        Hosted by {shakeout.host}
        {raceName ? <span>· before {raceName}</span> : null}
      </div>
    </Link>
  );
}
