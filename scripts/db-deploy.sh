#!/usr/bin/env bash
# Brings a Supabase database up to date: applies pending migrations, then the
# race seed. Used by .github/workflows/db-deploy.yml on every merge to main.
#   SUPABASE_DB_URL=postgresql://... scripts/db-deploy.sh
#
# A database that was set up by pasting SQL has no migration history, so
# `supabase db push` would try to run everything again. Before pushing, each
# migration whose tables are already there is recorded as applied.
set -euo pipefail
: "${SUPABASE_DB_URL:?set SUPABASE_DB_URL to the database connection string}"
SUPABASE="${SUPABASE_BIN:-supabase}"
q() { psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -Atc "$1"; }

# version | a query that is true once that migration is in place
MARKERS="
20261201000000|select to_regclass('public.races') is not null
20261201000100|select to_regclass('public.race_editions') is not null
20261214000000|select to_regclass('public.race_editions') is not null
20261214000100|select to_regclass('private.settings') is not null
20261214000200|select to_regclass('public.bot_traps') is not null
20261215000000|select to_regprocedure('public.delete_my_account()') is not null
20261216000000|select to_regclass('public.runs') is not null
20261217000000|select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'races' and column_name = 'certifications')
20261218000000|select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'handle')
"

recorded() {
  [ "$(q "select to_regclass('supabase_migrations.schema_migrations') is not null")" = t ] &&
    [ "$(q "select exists (select 1 from supabase_migrations.schema_migrations where version = '$1')")" = t ]
}

while IFS='|' read -r version check; do
  [ -z "$version" ] && continue
  if ! recorded "$version" && [ "$(q "$check")" = t ]; then
    echo "already in place, recording: $version"
    "$SUPABASE" migration repair --status applied "$version" --db-url "$SUPABASE_DB_URL" --yes >/dev/null
  fi
done <<< "$MARKERS"

"$SUPABASE" db push --db-url "$SUPABASE_DB_URL" --include-all --yes
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -q -f supabase/seed.sql
q "notify pgrst, 'reload schema'" >/dev/null
echo "database is up to date: $(q 'select count(*) from public.races') races"
