'use client';

import { useApp } from '@/components/AppState';

export default function GoingButton({ slug }) {
  const { going, toggleGoing } = useApp();
  const on = going.includes(slug);

  return (
    <button
      type="button"
      className="btn btn-primary"
      data-on={on ? 'true' : 'false'}
      aria-pressed={on}
      onClick={() => toggleGoing(slug)}
    >
      {on ? (
        <>
          <svg width="17" height="17" viewBox="0 0 17 17" fill="none" aria-hidden="true">
            <path d="M3.5 9l3.4 3.4L13.5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          You&rsquo;re going
        </>
      ) : (
        <>
          <svg width="17" height="17" viewBox="0 0 17 17" fill="none" aria-hidden="true">
            <path d="M8.5 3.5v10M3.5 8.5h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          I&rsquo;m going
        </>
      )}
    </button>
  );
}
