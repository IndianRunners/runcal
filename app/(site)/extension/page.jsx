export const metadata = {
  title: 'Race countdown for Chrome',
  description: 'Days to your race on your browser’s toolbar, and the next races in your city.',
  alternates: { canonical: '/extension/' },
};

export default function ExtensionPage() {
  return (
    <main className="page page-narrow">
      <header className="page-head">
        <h1>Your race, on your toolbar</h1>
        <p>Days to go, always in sight, and the next races in your city one click away. For Chrome, Edge and Brave on a computer.</p>
      </header>
      <section className="card card-pad" style={{ display: 'grid', gap: 12 }}>
        <div><a className="btn primary" href="/runcal-extension.zip" download>Download</a></div>
        <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 8 }}>
          <li>Unzip it and keep the folder.</li>
          <li>Open <code>chrome://extensions</code> and turn on Developer mode, top right.</li>
          <li>Click Load unpacked and pick the <code>runcal-extension</code> folder.</li>
          <li>Pin RunCal from the puzzle icon, click it, and choose your race.</li>
        </ol>
        <p className="muted small">It reads race dates from runcal.link and nothing else. It cannot see your other tabs, Strava included.</p>
      </section>
    </main>
  );
}
