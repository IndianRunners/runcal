'use client';
// "Remind me": follow a race and get an email before registration closes.
import { useState } from 'react';
import { useSession } from '@/components/account/Session';
import { EmailForm, Sheet } from '@/components/account/SignIn';
import Icon from '@/components/ui/Icon';
import { buzz } from '@/lib/fx';
import { todayIST } from '@/lib/dates';

export default function FollowButton({ raceId, name, compact = false, closes }) {
  const { user, noMail, follows, toggleFollow, enabled } = useSession();
  const [open, setOpen] = useState(false);
  const on = !!raceId && follows.has(raceId);
  // An account made through Strava has no address to email, so for that runner
  // the bell keeps the race on their list and promises nothing more.
  const label = on ? 'Following' : noMail ? 'Follow' : 'Remind me';
  const title = noMail ? (on ? `Stop following ${name}` : `Keep ${name} on my list`)
    : on ? `Stop deadline emails for ${name}` : `Email me before ${name} entries close`;

  if (!enabled || !raceId) {
    return compact ? null : <button className="btn" disabled title="Accounts are not switched on for this build"><Icon name="bell" />Remind me</button>;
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
      <Sheet open={open} onClose={() => setOpen(false)} title={`Remind me about ${name}`}>
        <EmailForm
          intro={!closes
            ? 'The organiser has not announced a closing date yet. We email you when registration opens and before it closes. Nothing else.'
            : closes < todayIST()
              ? 'Entries for this edition have closed. We email you the day the next one opens, and 7, 3 and 1 day before it closes. Nothing else.'
              : 'We email you 7 days, 3 days and 1 day before entries close, and the day they open. Nothing else.'}
          pendingFollow={{ raceId, name }}
          cta="Email me a link to confirm"
        />
      </Sheet>
    </>
  );
}
