# Contributing

## Fix or add a race

The quickest way is the form at [runcal.link/submit](https://runcal.link/submit/). To do it in
code, edit `data/races.json` and run `npm run seed:sql`.

One rule: every value needs a source. Put the URL and the line you read in the race's `sources`.
If the organiser has not published something, leave it `null`. Nothing is estimated.

## Change the site

```bash
npm install
npm run dev
```

- Pages are in `app/`, components in `components/` grouped by area, shared logic in `lib/`.
- Styles are one file, `app/globals.css`. Colours are variables; use them so dark mode keeps working.
- Check your change at phone width and in dark mode before opening a pull request.

## Change the database

Add a new file to `supabase/migrations/`, never edit an applied one, and add a test to `tests/`.
`npm run test:db` must pass; it also runs on every pull request. See `supabase/README.md`.
