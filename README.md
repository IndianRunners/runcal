# RunCal

A race calendar with a who's-going layer. Find an Indian race, see who is going and how
many of them are in your city, add the race to your calendar, and join a shakeout in your
own city before the start line.

Race sites stop at a list of events. Running clubs stop at their own city. RunCal connects
a national race to the people near you who are running it.

## The three parts

1. **The race.** A calendar of real Indian races with city, date and distance filters.
2. **The people.** Every race carries who is going, split into the ones in your city and
   the ones elsewhere. "I'm going" is one tap.
3. **The shakeout.** A meetup attached to a race, in a city, with a time and a place, that
   other people going to that race can join.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # static export into out/
```

Next.js app router, statically exported (`output: 'export'`). No server, no database, no
paid services: it deploys as static files on any free host.

## What is real

- Every race, its date, its city and its distances, each checked against the organiser or a
  race listing on 14 December 2026. `data/sources.md` has the URL behind every date. Races
  without an announced date are listed as such rather than guessed.
- The "add to calendar" button. It generates a proper `.ics` file, so it works with Google
  Calendar, Apple Calendar and Outlook without any account or API key.

## What is deliberately empty

There is no invented content in this repo. No fake runners, no fake going counts, no fake
shakeouts. The people layer starts empty because it is empty, and the race page says so
instead of filling the space with fixtures.

Your own state (your city, the races you marked as going) is stored in `localStorage` on
the device. Nothing is sent anywhere.

## Not built yet

- Accounts and a database, so a "going" mark is shared with other people instead of staying
  on one device. This is the first thing to build: the empty states are written for it.
- Google Calendar OAuth. The slot is designed: the calendar button downloads an `.ics`
  today, and a connect step drops in next to it.
- Shakeouts: no data, no page, no creation flow. The race page carries the concept and says
  plainly that nobody has started one.
- Search, and notifications before a race.

## Layout

```
app/            routes: feed, race page
components/     client pieces: city picker, going button, people layer, calendar export
lib/data.js     the nine races, plus the two with no announced date
lib/format.js   dates, initials, .ics generation
data/sources.md provenance for every date
```

## Live

https://runcal-five.vercel.app

Repo lives with the other running projects at https://github.com/IndianRunners/runcal
