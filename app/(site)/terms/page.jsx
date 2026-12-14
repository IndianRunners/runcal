export const metadata = {
  title: 'Terms',
  description: 'The terms for using RunCal.',
  alternates: { canonical: '/terms/' },
};

export default function Terms() {
  return (
    <main className="page page-narrow">
      <header className="page-head"><h1>Terms</h1><p>Plain terms for a plain calendar.</p></header>
      <section className="card card-pad prose">
        <h2>The dates</h2>
        <p>Every date, fee and deadline is read from the organiser or a named listing, and each race page says which and when. Races move, sell out and cancel: the organiser&rsquo;s page is the authority.</p>
        <h2>Reminders</h2>
        <p>Reminders are a convenience. Register early; do not rely on an email arriving.</p>
        <h2>Your account</h2>
        <p>Use RunCal for running. Do not post spam, impersonate an organiser, or harass anyone. Accounts that do are removed.</p>
        <h2>Organisers</h2>
        <p>Listing and claiming a race is free. Submit only races you have the right to describe, with details you can point to.</p>
        <h2>No warranty</h2>
        <p>RunCal is free and provided as it is. It is not affiliated with any organiser.</p>
      </section>
    </main>
  );
}
