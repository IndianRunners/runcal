export const metadata = {
  title: 'Privacy',
  description: 'What RunCal stores, why, and how to delete it.',
  alternates: { canonical: '/privacy/' },
};

export default function Privacy() {
  return (
    <main className="page page-narrow">
      <header className="page-head"><h1>Privacy</h1><p>RunCal asks for as little as it can and keeps it in one place.</p></header>
      <section className="card card-pad prose">
        <h2>If you only browse</h2>
        <p>Nothing about you reaches our server. The city you pick stays in this browser. A race page asks Open-Meteo for the weather at the race city; that request carries the city’s coordinates, not yours.</p>
        <h2>If you sign in</h2>
        <p>Your email address, and the name and picture Google shares if you sign in with Google, are held by our authentication provider (Supabase, in Mumbai) to keep you signed in and to send the reminders you ask for.</p>
        <h2>What you add</h2>
        <ul>
          <li><b>Races you follow.</b> Visible only to you. We email you about them and nothing else.</li>
          <li><b>Races you are going to.</b> Your city is added to a public count. Your name is never shown next to a race.</li>
          <li><b>Your profile.</b> Private unless you make it public on your account page.</li>
          <li><b>Your page.</b> If you choose a page name, anyone with the link sees your name, city, the races you are going to and your open runs. Clear the name and the page is gone.</li>
          <li><b>Races you submit or claim.</b> Seen by you and the person who reviews them.</li>
        </ul>
        <h2>What we do not do</h2>
        <p>No advertising, no tracking pixels, no selling or sharing data beyond the services that run the site (Vercel, Supabase) and send email (Resend).</p>
        <h2>Deleting it</h2>
        <p>Every reminder has a one-click unsubscribe link. Delete account on your account page removes your profile, follows, RSVPs and submissions straight away.</p>
      </section>
    </main>
  );
}
