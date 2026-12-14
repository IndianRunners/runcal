'use client';
// "Remind me": follow a race and get an email before registration closes.
import { useState } from 'react';
import { useSession } from '@/components/account/Session';
import { EmailForm, Sheet } from '@/components/account/SignIn';
import Icon from '@/components/ui/Icon';
import { buzz } from '@/lib/fx';

export default function FollowButton({ raceId, name, compact = false, closes }) {
  const { user, follows, toggleFollow, enabled } = useSession();
  const [open, setOpen] = useState(false);
  const on = !!raceId && follows.has(raceId);
  const label = on ? 'Following' : 'Remind me';
  const title = on ? `Stop deadline emails for ${name}` : `Email me before ${name} entries close`;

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
          intro={closes
            ? 'We email you 7 days, 3 days and 1 day before entries close, and the day they open. Nothing else.'
            : 'The organiser has not announced a closing date yet. We email you when registration opens and before it closes. Nothing else.'}
          pendingFollow={{ raceId, name }}
          cta="Email me a link to confirm"
        />
      </Sheet>
    </>
  );
}
