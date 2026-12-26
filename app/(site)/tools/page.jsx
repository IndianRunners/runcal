import Link from 'next/link';

export const metadata = {
  title: 'Running tools: pace calculator, predictor, run-walk timer',
  description: 'Small tools for runners: a pace calculator with a printable pace band, a race time predictor, a run-walk timer, a race morning planner and more.',
  alternates: { canonical: '/tools/' },
};

const TOOLS = [
  ['/pace/', 'Pace calculator', 'Pace, finish time, treadmill speed and a pace band'],
  ['/predict/', 'Race time predictor', 'One race time, and what it suggests for the others'],
  ['/timer/', 'Run-walk timer', 'Beeps when to run and when to walk'],
  ['/race-morning/', 'Race morning', 'When to wake up, eat and leave'],
  ['/compare/', 'Compare races', 'Two or three races side by side'],
  ['/checklist/', 'Race checklist', 'Certified, roads, water, medical'],
  ['/finish/', 'Finish card and receipt', 'Your race to share or print'],
  ['/weekend/', 'This weekend', 'Races this Saturday and Sunday'],
];

export default function ToolsPage() {
  return (
    <main className="page">
      <header className="page-head">
        <h1>Runner tools</h1>
        <p>Nothing to install, no sign-in. Easy to remember too: runcal.link/pace, /timer, /weekend.</p>
      </header>
      <nav className="tool-list" aria-label="Tools">
        {TOOLS.map(([h, name, what]) => <Link key={h} href={h} className="card"><b>{name}</b><small>{what}</small></Link>)}
      </nav>
    </main>
  );
}
