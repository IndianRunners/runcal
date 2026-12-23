'use client';
import { runUrl, inviteText } from '@/lib/runs';
import { useSession } from '@/components/account/Session';
import Icon from '@/components/ui/Icon';

// Invite friends: the message is ready, the runner only picks who gets it.
export default function Invite({ r, at, title = 'Invite friends' }) {
  const { say } = useSession();
  const url = runUrl(r);
  const text = inviteText(r, at, url);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: r.title, text });
      else { await navigator.clipboard.writeText(text); say('Invite copied.'); }
    } catch {}
  };
  return (
    <div className="invite">
      <b>{title}</b>
      <div className="actions-2">
        <a className="btn wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><Icon name="chat" />WhatsApp</a>
        <button type="button" className="btn" onClick={share}><Icon name="share" />Share</button>
      </div>
      <button type="button" className="btn ghost small" onClick={async () => { try { await navigator.clipboard.writeText(url); say('Link copied.'); } catch {} }}><Icon name="copy" />Copy link</button>
    </div>
  );
}
