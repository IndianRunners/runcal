import Trap from '@/components/ui/Trap';

export const metadata = { title: 'Archive', robots: { index: false, follow: false, nocache: true } };

// Reached only by crawlers that ignore robots.txt (it is disallowed there and
// linked invisibly). Logs the user agent and shows nothing useful.
export default function TrapPage() {
  return <main style={{ padding: 40, fontFamily: 'sans-serif', color: '#737981' }}><p>Nothing here.</p><Trap /></main>;
}
