export const metadata = {
  title: 'Privacy',
  description: 'What RunCal stores, why, and how to delete it.',
  alternates: { canonical: '/privacy/' },
};

const CONTACT = 'hello@aakashkamdi.com';

export default function Privacy() {
  return (
    <main className="page page-narrow">
      <header className="page-head">
        <h1>Privacy</h1>
        <p>What RunCal keeps, why, and how to get rid of it. Last updated 22 December 2026.</p>
      </header>

      <section className="card card-pad prose">
        <p>
          RunCal is a race calendar for runners in India, at runcal.link. It is run by Aakash Kamdi, one
          person, not a company. This page says exactly what RunCal keeps, why, who else sees it, and how to
          get rid of it. If anything here is unclear, write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a> and
          you will get a straight answer.
        </p>

        <h2>The short version</h2>
        <ul>
          <li>RunCal does not sell your data. It never has and it never will.</li>
          <li>No advertising, no ad networks, no tracking pixels, no data brokers, no analytics scripts.</li>
          <li>Your Strava data is used for you and shown only to you. No other runner can see your runs.</li>
          <li>
            You can delete your account and everything in it from your account page, and it is deleted
            straight away.
          </li>
        </ul>

        <h2>If you only browse</h2>
        <p>
          Nothing about you is sent to RunCal. The pages are plain files served from a content delivery
          network, so there is no account, no cookie and no script watching what you read.
        </p>
        <p>These stay in your own browser, and only there:</p>
        <ul>
          <li>the city you last picked</li>
          <li>your pace setting on a race page</li>
          <li>a draft of a run you started typing</li>
          <li>the activity list from a Strava export you dropped on the Wrap page, until you remove it there</li>
          <li>which tiles and cards your dashboard shows, and whether you closed its New on RunCal note</li>
          <li>what the pets last had and last said to you, and how you told them you feel, which is only used that day</li>
        </ul>
        <p>Clear your browser storage and they are gone. RunCal does not read them back on a server.</p>
        <p>Two other requests leave your browser while you browse:</p>
        <ul>
          <li>
            A race page and the tools page ask Open-Meteo, a free weather service, for the forecast at
            the city shown. It receives the city&rsquo;s coordinates, not yours.
          </li>
          <li>Fonts are served from RunCal&rsquo;s own files, so no font service sees your visit.</li>
        </ul>
        <p>
          Like every website, the host that serves the pages keeps standard request logs for a short time.
          Those logs contain the sort of thing any web server records, such as the page requested and the
          network address it came from. RunCal does not use them to build a profile of anyone.
        </p>

        <h2>If you sign in</h2>
        <p>
          You sign in with Strava. RunCal keeps:
        </p>
        <ul>
          <li>
            <b>Your email address</b>, only for accounts made before sign-in moved to Strava. It is how reminders reach you. Strava gives RunCal no email address.
          </li>
          <li>
            <b>Your name and city.</b> Taken from Strava, or typed by you.
            You can change them, or leave them empty.
          </li>
          <li>
            <b>Races you follow.</b> Visible only to you. RunCal emails you before their entries open and
            close.
          </li>
          <li>
            <b>Races you are going to.</b> RunCal adds your city to a public count, so other runners can see
            how many people are going and from where. Nobody sees who you are unless you tick “Show me to others
            going” in your account. Then other people going to the same race or run, and only they, see your
            name, city, distance, a link to your Strava profile and your Instagram if you added it.
          </li>
          <li>
            <b>Run buddies.</b> Off until you tick “Find me a run buddy” on the Runs page. Then other runners
            in your city who ticked it too, and only they, see your name, your usual pace and weekly distance
            from your last four weeks of runs, whether you usually run mornings, daytime or evenings, a race
            you are both going to, and your Instagram and Strava link. Untick it to leave the list.
          </li>
          <li>
            <b>Finish cards.</b> The card is drawn in your browser. Your photo, a GPX file you add and the time
            you type never leave your device; the route from your own run is read from your account. If you
            paste a link to your result on MyRace India or Alpha Racing Solution, your browser reads that one
            result from their site, and RunCal keeps none of it.
            For MySamay and Time Keeper, RunCal&rsquo;s server asks for that one bib and passes the answer on
            without storing it.
          </li>
          <li>
            <b>Runs you join or host.</b> The host sees your first name and whether you run or help. Your
            full name, Strava and Instagram reach the host and the others who joined only if you tick “Show me
            to others going”. A host is always shown. After a run, the same choice lets
            people the host ticked at that run find you under “People you’ve run with”. If you tick “I’m coming alone”, it
            shows beside your name on that run. Hosting an open run needs Strava connected and an
            Instagram name.
          </li>
          <li>
            <b>Your birthday.</b> Only if you add it, and only you can read it. It is used to count down to your
            birthday goal on your dashboard. Delete it any time by clearing the date.
          </li>
          <li>
            <b>Runs you host.</b> Public if you make them public, private if you keep them private. If you
            make one public, other runners see the title, time, place and notes you wrote.
          </li>
          <li>
            <b>Runs you joined.</b> Recorded so the host can see who is coming.
          </li>
          <li>
            <b>Races you submit or claim.</b> Seen by you and by the person who reviews it.
          </li>
          <li>
            <b>A calendar token.</b> If you use the private calendar feed, this token is the secret in its
            address. Anyone with the link can read your feed, so keep it to yourself.
          </li>
          <li>
            <b>A record of reminders sent to you.</b> So you are not emailed twice for the same race.
          </li>
        </ul>
        <p>
          Your profile is private unless you choose to publish it. If you choose a page name, anyone with the
          link sees the page: your name, your city, the races you are going to and the public runs you host.
          Remove the page name and the page stops existing.
        </p>

        <h2>Strava</h2>
        <p>
          Connecting Strava is optional. If you connect it, RunCal asks Strava for three permissions:
        </p>
        <ul>
          <li>
            <b>read</b>, to know who you are
          </li>
          <li>
            <b>activity:read_all</b>, to read your activities, including private ones
          </li>
          <li>
            <b>activity:write</b>, to add a few lines to your own activities
          </li>
        </ul>
        <p>
          <b>What RunCal reads.</b> Your Strava name and city, and your runs: name, date, distance, moving
          time, splits (with heart rate when your watch gave it) and the route line. These are stored in your own rows in the database. The database
          enforces that only you can read them. Runners going to the same race or run see a link to your
          Strava profile, unless you hide yourself; nothing else from Strava is shown to anyone. RunCal shows you your own recent runs and a road to this race view built from them.
          Older activities are read once, a page at a time, so a first half marathon or a first 100K ride can
          be told truly; for those only the name, date, sport, distance, time and climbing are kept, no
          route and no splits. The laps your watch recorded are read to describe a speed session, and are not kept. Runs, rides, walks and swims get lines; strength and other workouts are kept only for your recaps. For a new
          activity RunCal also keeps the link to its main photo, shown only to you.
        </p>
        <p>
          <b>Only if you turn them on.</b> Shoes and bikes: RunCal asks Strava for one more permission,
          <b> profile:read_all</b>, and keeps each item&rsquo;s name and kilometres as Strava counts them.
          intervals.icu: you paste your athlete ID and API key; the key is kept on the server, used only to
          read your fitness and fatigue, never shown back to a browser, and deleted when you unlink.
        </p>
        <p>
          <b>What RunCal writes.</b> Only on your own activities, and only these three things:
        </p>
        <ul>
          <li>
            A block appended to the end of a new run&rsquo;s description: a running quote, a line of your own
            numbers, and &ldquo;RunCal.link&rdquo;. Your own text is never changed or reordered.
            An activity is never given a second copy. On a race you said you are going to, the block tells of
            that race and your runs before it instead. If you turn it on, an outdoor run or ride can include the
            temperature, humidity and air quality at its start: to get them, the start point, rounded to
            about a kilometre, and the hour are sent to Open-Meteo, a free weather service. Nothing else
            about you goes with it.
          </li>
          <li>
            On the date of a race you have said you are going to, the activity may be named after the race,
            for example &ldquo;Tata Mumbai Marathon &middot; 42.2K&rdquo;, and marked a race. This
            happens once. If you rename the activity afterwards, RunCal treats the name as yours and never
            changes it again. In the same way, a run or ride that still has Strava&rsquo;s own name, such as
            &ldquo;Morning Run&rdquo;, may be named after a moment, such as &ldquo;First half marathon&rdquo;,
            or, if you turn it on, after what it was, such as &ldquo;Negative split 10K&rdquo;. A name you wrote
            yourself is never replaced.
          </li>
          <li>
            Strava&rsquo;s race type, only on the runs and rides where you tick Competition yourself. For a
            cause is kept on RunCal and never sent to Strava. RunCal does not guess either from what a run looks like.
          </li>
        </ul>
        <p>
          Both the description block and the race day name have a switch on your account page. Nothing is
          written to your Strava until you turn the description block on; an example of it is shown to you
          before you connect. The race day name then follows its own switch, which starts on. Turning one off
          stops all future writes of that kind. Turning a switch off never removes what is already written.
        </p>
        <p>
          Disconnecting Strava deletes the stored Strava tokens, the cached runs and the connection from
          RunCal, and tells Strava to revoke RunCal&rsquo;s access. Deleting your RunCal account does the same
          before it deletes the account.
        </p>
        <p>
          RunCal does not post to Strava on your behalf, does not follow anyone, does not give kudos, does not
          upload media, and does not read your Strava messages or profile beyond name and city.
        </p>

        <h2>What RunCal never does</h2>
        <ul>
          <li>
            It does not sell your data, and it does not share it with advertisers, ad networks, data brokers,
            insurers, employers or anyone else who wants to buy it.
          </li>
          <li>It does not run advertising or ad retargeting.</li>
          <li>It does not use analytics or tracking scripts, its own or anyone else&rsquo;s.</li>
          <li>It does not build advertising profiles, and it does not track you across other websites.</li>
          <li>It does not show one runner&rsquo;s Strava data to another runner, or on any public page.</li>
          <li>It does not put your name next to a race you are going to.</li>
        </ul>

        <h2>Who else processes your data</h2>
        <p>RunCal runs on a small number of services. Each sees only what it needs to do its job.</p>
        <ul>
          <li>
            <b>Vercel</b> serves the website. It sees the request, as any web host does.
          </li>
          <li>
            <b>Supabase</b> hosts the database, the sign-in system and the small server functions. The
            database is in Mumbai, India (AWS ap-south-1). It holds everything described above.
          </li>
          <li>
            <b>Resend</b> delivers the reminder emails. It sees the address the email goes to and what the
            email says.
          </li>
          <li>
            <b>Strava</b> is involved only if you connect it, under the permissions above.
          </li>
          <li>
            <b>Open-Meteo</b> receives the coordinates of the city shown when a page asks for the weather. It
            never receives anything about you.
          </li>
          <li>
            <b>Bing and Yandex</b>, through IndexNow, are told the addresses of public pages when the site is
            rebuilt, so new races get indexed. They receive page addresses only, never anything about a
            person.
          </li>
          <li>
            <b>Cloudflare</b> holds the domain records for runcal.link. It does not see your use of the site.
          </li>
        </ul>
        <p>No other company receives your data. There are no other integrations, plugins or scripts.</p>

        <p><b>Connect.</b> The name, handles and number you type for your contact code are kept on your own device and never sent to RunCal. Whoever scans your code, or taps a tag you wrote, gets what you switched on. The camera opens only when you tap Scan; what it sees is read on your device and not kept, and the people you scan stay on that device too.</p>

        <h2>How long things are kept</h2>
        <ul>
          <li>
            <b>Your account and what you add</b>: until you delete your account.
          </li>
          <li>
            <b>Your Strava data</b>: until you disconnect Strava or delete your account.
          </li>
          <li>
            <b>The Strava event log</b>: RunCal keeps a record of the events Strava sends, to explain what
            happened to a write, for 30 days. It is then deleted automatically.
          </li>
          <li>
            <b>Reminder records</b>: kept so you are not emailed twice, until you delete your account.
          </li>
          <li>
            <b>Server and database logs</b>: kept briefly by Vercel and Supabase under their own policies, then
            discarded.
          </li>
        </ul>

        <h2>Your choices and your rights</h2>
        <ul>
          <li>
            <b>See what is stored.</b> Your account page shows your profile, the races you follow, the races
            you are going to and your Strava connection.
          </li>
          <li>
            <b>Correct it.</b> Change your name, city, page name and race choices yourself at any time.
          </li>
          <li>
            <b>Export it.</b> Your private calendar feed puts every run you host or have joined into any
            calendar app, and the races you follow and the races you are going to are all on your account
            page. RunCal does not yet have a one-click export of everything. If you want a copy of all your
            data, write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a> and it will be sent to you.
          </li>
          <li>
            <b>Delete it.</b> Delete account on your account page revokes RunCal&rsquo;s Strava access and
            deletes your profile, your follows, your race choices, your hosted runs, your submissions, your
            calendar token, your reminders, your Strava connection, your stored tokens and your cached Strava
            activities. It happens immediately, not after thirty days.
          </li>
          <li>
            <b>Unsubscribe from email.</b> Every reminder email has a one-click unsubscribe link, and
            unfollowing a race stops its reminders. You do not have to delete anything to stop the emails.
          </li>
          <li>
            <b>Ask a question.</b> Write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. You will get a reply
            from the person who runs the site.
          </li>
        </ul>

        <h2>Security, in plain terms</h2>
        <ul>
          <li>
            The site is served over HTTPS, so what passes between your browser and RunCal is encrypted.
          </li>
          <li>RunCal has no passwords to lose. You sign in with Strava.</li>
          <li>
            The database enforces who can read what, row by row. Your Strava data can only be read by your own
            signed-in account.
          </li>
          <li>Strava access tokens and your intervals.icu key are stored on the server and are never sent to a browser.</li>
          <li>Access to the database and the servers is limited to the one person who runs RunCal.</li>
        </ul>
        <p>
          No system is perfect. If RunCal ever has a breach that affects your data, you will be told what
          happened and what was affected, by email, as soon as it is known.
        </p>

        <h2>Children</h2>
        <p>
          RunCal is built for adults who run. It is not aimed at children and it does not knowingly keep
          accounts for anyone under 13. If a child has signed up, write to{' '}
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a> and the account will be deleted.
        </p>

        <h2>Changes to this page</h2>
        <p>
          If this policy changes, the date at the top changes with it. If a change affects what is done with
          data already stored, everyone with an account will be emailed about it before it takes effect.
        </p>

        <h2>Contact</h2>
        <p>
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
          <br />
          RunCal is run by Aakash Kamdi, Pune, India.
        </p>
      </section>
    </main>
  );
}
