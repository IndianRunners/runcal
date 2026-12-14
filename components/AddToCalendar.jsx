'use client';

import { downloadIcs, raceIcs } from '@/lib/format';

export default function AddToCalendar({ race }) {
  return (
    <button
      type="button"
      className="btn btn-ghost"
      onClick={() => downloadIcs(`${race.slug}.ics`, raceIcs(race))}
    >
      <svg width="17" height="17" viewBox="0 0 17 17" fill="none" aria-hidden="true">
        <rect x="2.2" y="3.6" width="12.6" height="11.2" rx="2.2" stroke="currentColor" strokeWidth="1.4" />
        <path d="M2.2 7.2h12.6M5.8 2v2.6M11.2 2v2.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      Add to calendar
    </button>
  );
}
