'use client';
// Follow: keep a race on your list. Accounts made before Strava-only sign-in still get deadline emails.
import { useState } from 'react';
import { useSession } from '@/components/account/Session';
import { SignInForm, Sheet } from '@/components/account/SignIn';
import Icon from '@/components/ui/Icon';
import { buzz } from '@/lib/fx';

export default function FollowButton({ raceId, name, compact = false, closes }) {
  const { user, noMail, follows, toggleFollow, enabled } = useSession();
  const [open, setOpen] = useState(false);
  const on = !!raceId && follows.has(raceId);
  // An account made through Strava has no address to email, so for that runner
  // the bell keeps the race on their list and promises nothing more.
  const label = on ? 'Following' : noMail || !user ? 'Follow' : 'Remind me';
  const title = noMail || !user ? (on ? `Stop following ${name}` : `Keep ${name} on my list`)
    : on ? `Stop deadline emails for ${name}` : `Email me before ${name} entries close`;

  if (!enabled || !raceId) {
    return compact ? null : <button className="btn" disabled title="Accounts are not switched on for this build"><Icon name="bell" />Follow</button>;
  }

  return (
    <>
      <button
        className={`btn ${compact ? 'icon' : ''} ${on ? 'on' : compact ? 'ghost' : 'primary'}`}
        aria-pressed={on}
        aria-label={compact ? title : undefined}
        title={title}
        onClick={async (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!user) setOpen(true);
          else { buzz(); await toggleFollow(raceId, name); }
        }}
      >
        <Icon name={on ? 'bellOn' : 'bell'} />
        {!compact && label}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Follow ${name}`}>
        <SignInForm intro="Sign in with Strava to keep this race on your list, with its entry dates." pendingFollow={{ raceId, name }} />
      </Sheet>
    </>
  );
}
