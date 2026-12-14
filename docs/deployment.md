# Development and deployment

The browser app builds to static files served by a Cloudflare Worker.
Supabase runs Auth, the application database, private photo storage and
calendar subscriptions. GitHub Actions deploys all three parts in one ordered
job: database migrations, then Edge Functions, then the frontend. A frontend
never goes live ahead of a migration that failed.

| | local | dev | prod |
| --- | --- | --- | --- |
| Runs on | Docker on your computer | Supabase project `myco-dev` | Supabase project `myco-prod` |
| Frontend | `npm run dev` (`.env.development.local`) | `npm run dev:remote` (`.env.remote.local`) | Cloudflare Worker, deployed by GitHub Actions after migrations |
| Migrations | `npm run db:migrate` | GitHub Actions, on push to `dev` | GitHub Actions, on push to `main`, after approval |
| Catalogue | Imported from a production export | Imported from a production export | The source of truth, edited by administrators |
| Gardens and accounts | Your own test data | Your own test data | Real users |

Only the Supabase project refs are assigned by Supabase. The display names,
branches and GitHub Environment names (`dev`, `prod`) are ours.

## Local development

The local backend is the Supabase stack in Docker. You need Docker Desktop and
Node.js 26. The Supabase CLI is a pinned devDependency run through `npx`, so
nothing else is installed globally, and `psql` is not needed.

| Runs on | Service | Address |
| --- | --- | --- |
| Your computer | Vite dev server with hot reload | http://localhost:5173 |
| Docker | Supabase API: Auth, PostgREST, Storage, Functions | http://127.0.0.1:54321 |
| Docker | Postgres | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |
| Docker | Studio: tables and SQL editor | http://127.0.0.1:54323 |
| Docker | Mail inbox for Auth email | http://127.0.0.1:54324 |

[`supabase/config.jsonc`](../supabase/config.jsonc) configures the stack. It
turns off Realtime and Analytics, which the app does not use, and the CLI's own
migrations and seed, because [`scripts/db/migrate.mjs`](../scripts/db/migrate.mjs)
applies [`db/migrations/`](../db/migrations/) everywhere. Email confirmation is
off locally. The first start downloads several GB of images. Data lives in
Docker volumes: it survives `db:stop` and `db:start` and only `db:reset` wipes it.

### First-time setup

1. `npm ci`
2. `npm run db:start` starts the containers.
3. Run `npx supabase status`. Copy the API URL and publishable key into
   `.env.development.local`, using [`.env.example`](../.env.example) as the
   template. To choose the admin account, also set `MYCO_ADMIN_EMAIL` and
   `MYCO_ADMIN_PASSWORD` there (at least 8 characters). They aren't `VITE_`
   variables, so they never reach the browser. Without them the account is
   `admin@myco.local` / `myco-local-admin`.
4. `npm run db:reset` creates an empty database, applies every migration, turns
   on catalogue import (only local and dev allow it) and creates that confirmed
   catalogue administrator.
5. `npm run dev`, open http://localhost:5173 and sign in as the administrator.
   With the default password, the app asks for a new one before it opens; a
   password you configured is used as is.
6. Sign up any further test accounts in the app; email confirmation is off.
7. In the app, open **Catalogue → Data → Export and import** and import a
   catalogue file exported from production. See [Catalogue transfer](#catalogue-transfer).
   Migrations leave the catalogue empty, and a garden can only be created in a
   region covered by a calendar profile, so import before creating gardens.
8. Create your own garden. Local and dev start with no gardens.

### Daily work

```sh
npm run db:start      # once per session
npm run dev
npm run db:stop       # when done; data is kept
```

To change the schema:

1. `npm run db:new <name>` creates `db/migrations/<date><counter>_<name>.sql`.
   The four-digit counter continues the sequence of the existing files.
2. Write the SQL between the generated `begin;` and `commit;`.
3. `npm run db:migrate` applies only pending files. Your account, catalogue and
   gardens stay.
4. Add or extend the PGlite tests in `tests/` and run `npm test`.

`npm run db:status` lists applied and pending files. `npm run db:reset` proves
a clean replay, but it also deletes your accounts, catalogue and gardens. It
recreates the administrator; repeat setup steps 7–8 afterwards.
`npm run db:admin` creates or updates the administrator, including its password,
without a reset. `npm run db:admin -- --email you@example.test --password '…'`
uses another account for one run. The script only targets the local stack.

Edge Functions run with `npm run functions:serve`, with hot reload. Copy
`supabase/functions/.env.example` to `supabase/functions/.env` first and set
`CALENDAR_SYNC_SIGNING_KEY`. Photo cleanup is not scheduled locally; call it by
hand when testing it.

To run the local frontend against `myco-dev`, put dev's project URL and
publishable key in `.env.remote.local` and run `npm run dev:remote`. Both env
files are ignored by Git. Vite embeds their values in the browser app, so never
put a secret or service-role key in a `VITE_` variable. Set dev's Auth Site URL
and allowed redirect to `http://localhost:5173/`. See [authentication](authentication.md).

### Plain Postgres check

Migrations must not depend on more of Supabase than the contract in
[`db/platform/postgres.sql`](../db/platform/postgres.sql): `auth.uid()`, the
`auth.users` columns `id`, `email`, `email_confirmed_at` and
`raw_user_meta_data`, `storage.buckets`, `storage.objects`, and the `anon`,
`authenticated` and `service_role` roles. CI applies every migration to plain
Postgres with that shim. To run the same check locally:

```sh
docker run -d --name myco-pg-check -e POSTGRES_PASSWORD=postgres \
  -p 127.0.0.1:54330:5432 postgres:17
until docker exec myco-pg-check pg_isready -U postgres; do sleep 1; done
npm run db:check-portable
docker rm -f myco-pg-check
```

This throwaway container is not needed for normal development. Its port must
match `db:check-portable` in `package.json` (54330), and its major version must
match production's Postgres and the service in `.github/workflows/deploy.yml`.

## Migrations

`scripts/db/migrate.mjs` is provider neutral. It records each applied file in
`myco_meta.schema_migrations` with a SHA-256 checksum, and takes an advisory
lock so two runs never overlap. Each file runs once, as one multi-statement
query, so its own `begin;` and `commit;` hold. A file without them is wrapped
in a transaction with its history row. A failing file rolls back and stops the
run; files already applied stay applied. `lock_timeout` defaults to 15 s, set
`MYCO_LOCK_TIMEOUT` to change it.

| Command | Does |
| --- | --- |
| `status [--strict]` | Lists pending files. Warns about applied files that changed, and applied versions with no file. `--strict` exits 1 unless nothing is pending and there are no warnings. |
| `up [--dry-run]` | Applies pending files in version order. |
| `setting <key> <json>` | Writes `myco_meta.settings`, for example `catalogue_import_enabled true`. |

Without `MYCO_DATABASE_URL` the runner targets the local stack. With it,
`MYCO_PLATFORM` must be `supabase` or `postgres`, and the runner refuses the
wrong one. The project-specific name keeps a `DATABASE_URL` exported for
another project from being used by mistake.

Rules for migration files:

- The baseline files may be edited in place only while production does not
  exist on the baseline. The runner does not re-apply an edited file, so
  recreate every database that already applied it: `npm run db:reset` locally,
  and the dev project by
  [Rebuild the databases on the baseline](#rebuild-the-databases-on-the-baseline).
- Once production exists on the baseline, never edit an applied file. Put the
  change in a new file.
- Keep each migration compatible with the frontend currently deployed. The
  old frontend keeps serving for the seconds between the migration and the
  frontend upload, and stays live if the frontend step fails. Add first,
  remove in a later release.
- New tables and functions are closed by default: the first migration revokes
  the privileges Supabase would otherwise grant. Grant only what the app calls,
  and put helpers in the `private` schema. `npm test` fails for a `public`
  function nothing calls, a table without row level security, or anything
  `anon` can reach.
- Add every new catalogue table to `private.catalogue_tables()` in a migration
  and to the lists in `tests/database/catalogue-transfer/transfer.test.mjs`. That test
  fails for any unclassified `public` table.

The schema starts from a baseline of 13 files dated 13 December 2026, one per
domain. [Database](database.md) maps what each file holds, the tables, the
functions the app calls and the error codes.

## Catalogue transfer

Production is the catalogue's source of truth. Administrators edit it there.
Local and dev get a copy through the app, by hand:

1. In production, as a catalogue administrator, open **Catalogue → Data →
   Export and import** and choose **Export catalogue**. The browser downloads
   `myco-catalogue-<date>.json`.
2. In local or dev, as an administrator, choose **Choose export file** in the
   same place. Check the export date, database version and row counts, then
   choose **Replace catalogue**.

The import replaces every catalogue table in one transaction and keeps
production's IDs, so gardens created afterwards reference the same entries as
production. Gardens and accounts are untouched. Photo paths are cleared because
photo files are not copied, and the photos of the replaced entries are removed
by the next photo cleanup. The file holds no personal data.

Import is off unless `myco_meta.settings.catalogue_import_enabled` is `true`.
`npm run db:reset` turns it on locally. In dev, run this once in the SQL editor:

```sql
update myco_meta.settings set value = 'true' where key = 'catalogue_import_enabled';
```

Never turn it on in production, apart from the one-time load when the database
is rebuilt. There the section offers export only.

- Import before creating gardens in a fresh database. A garden keeps working
  across imports, but entries missing from the file show as unknown.
- Export again after production gets new data migrations or catalogue edits.
- A file from an older database version imports with the missing tables
  reported as empty; columns the database no longer has are skipped and listed.
  A file from a newer version can fail with a data error. Migrate first.
- Files exported before the December 2026 rebuild (format version 1) are
  refused. Export again from the rebuilt production.

## Continuous deployment

[`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) promotes
migrations, Edge Functions and the production frontend. Feature branches merge
into `dev`, and `dev` merges into `main`.

| Trigger | Jobs | Touches |
| --- | --- | --- |
| Pull request into `dev` or `main` | `validate` and `lint` | Nothing hosted |
| Push to `dev` | `validate` and `lint`, then `deploy` with Environment `dev` | `myco-dev` |
| Push to `main` | `validate` and `lint`, then `deploy` with Environment `prod`, after approval | `myco-prod`, then the frontend Worker |
| Manual run on `dev` or `main` | The same as a push | The same as a push |

`validate` runs on a GitHub-hosted runner without Supabase: `npm ci`,
`npm test`, `npm run typecheck`, `npm run build`, then every migration against a
Postgres 17 service container with the platform shim, and `db:status --strict`
to prove a second run has nothing to do.

`lint` runs `npm run format:check` and `npm run lint`, and `deploy` waits for
both jobs. CI never rewrites code: run `npm run format` locally and commit the
result.

`npm run lint` runs Oxlint with the rules in
[`.oxlintrc.json`](../.oxlintrc.json). An error fails. Warnings are counted per
rule against [`lint-baseline.json`](../lint-baseline.json): a count may not
rise, and when it falls the job fails until `npm run lint:baseline` records the
lower counts, so the baseline only shrinks. A rule whose count reaches zero is
then made an error in `.oxlintrc.json`.

`deploy` runs these steps in order and stops at the first failure:

1. Check that the environment has every secret and variable it needs.
2. `db:status`, so the log lists what will run.
3. `db:migrate`.
4. Deploy `calendar-sync` and `cleanup-photos` with `--no-verify-jwt`.
5. Prod only: `npm run build` with the prod `VITE_` variables, then
   `npm run deploy:frontend` (`wrangler deploy`), which uploads `dist/` to the
   Worker described in [`wrangler.jsonc`](../wrangler.jsonc).

Deploys to one environment queue instead of overlapping. If a step fails, the
remaining migrations and the frontend wait for a fixing commit. `dev` has no
hosted frontend; use `npm run dev:remote` against it.

### GitHub setup

In **Settings → Environments**, create `dev` and `prod` with the same names and
different values:

| Name | Kind | Value |
| --- | --- | --- |
| `DATABASE_URL` | Secret | The project's **session pooler** connection string, port 5432, from the dashboard's **Connect** dialog. GitHub runners are IPv4-only and the direct connection is IPv6. The session pooler also keeps the advisory lock working. |
| `SUPABASE_ACCESS_TOKEN` | Secret | A Supabase personal access token, for function deploys |
| `SUPABASE_PROJECT_REF` | Variable | The project ref |
| `CLOUDFLARE_API_TOKEN` | Secret, `prod` only | A Cloudflare API token from the **Edit Cloudflare Workers** template, limited to this account |
| `CLOUDFLARE_ACCOUNT_ID` | Variable, `prod` only | The Cloudflare account ID |
| `VITE_SUPABASE_URL` | Variable, `prod` only | The `myco-prod` project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Variable, `prod` only | The `myco-prod` publishable key. Public, so a variable; never a secret or service-role key. |

The deploy job stops at its first step until the environment has all of them.
On `prod`, add yourself under **Required reviewers**. Every merge to `main`
then waits in the Actions tab until you approve it, including frontend-only
changes. Review the merged migration files before approving. Require the `validate` and `lint` checks in the branch
rules for `dev` and `main`: without that rule a failing pull request can still be merged, and only the deploy stops.

CI does not set Edge Function secrets, Auth URLs, the photo-cleanup cron job or
its Vault secret, catalogue administrators or catalogue import. Those are
per-project setup, described below.

A frontend change and the migration it needs can ship in the same merge: the
job applies the migration before it uploads the frontend.

To roll back the frontend, use **Deployments** on the Worker in the Cloudflare
dashboard, or re-run an earlier successful workflow run. Once production
exists on the baseline, migrations only go forward: fix a bad one with a new
migration.

## Hosted project setup

Keep dumps, database URLs and credentials out of Git and CI;
[`backups/`](../.gitignore) is ignored for that purpose.

### Rebuild the databases on the baseline

The baseline replaces every earlier migration and cannot be applied on top of
the old schema. Each database is recreated empty and gets only the catalogue
back. Gardens, accounts, notes and photos are not carried over.

**Do not merge the baseline into `dev` or `main` until that environment's
database has been recreated empty.** A push runs `db:migrate`, which would fail
against the old schema.

1. Back up production, in case anything is needed later:

   ```sh
   npx supabase db dump --remote="$PROD_URL" --role-only -f backups/prod-roles.sql
   npx supabase db dump --remote="$PROD_URL" -f backups/prod-schema.sql
   npx supabase db dump --remote="$PROD_URL" --data-only --use-copy -f backups/prod-data.sql
   ```

2. Export the catalogue from the old production database:

   ```sh
   MYCO_LEGACY_DATABASE_URL="$PROD_URL" node scripts/db/export-legacy-catalogue.mjs
   ```

   The script only reads. It writes `backups/myco-catalogue-legacy-<date>.json`
   in the new file format and prints the row count of each table. Keep the
   output to compare with the counts each import reports.
3. Local: `npm run db:reset`, sign in as the administrator, import the file
   under **Catalogue → Data → Export and import**, and run the
   [release smoke checks](#release-smoke-checks).
4. Dev: delete the `myco-dev` project and create a new empty one in
   production's region. This also removes its Auth users, Storage objects,
   cron job and Vault secret. Then:
   - Update the `dev` GitHub Environment and `.env.remote.local` with the new
     ref, URL, keys and session pooler connection string.
   - Merge the baseline branch into `dev` and let the workflow migrate and
     deploy the functions, or run `npm run db:migrate` with dev's
     `MYCO_DATABASE_URL` and `MYCO_PLATFORM=supabase`.
   - Turn on import: `node scripts/db/migrate.mjs setting catalogue_import_enabled true`.
   - Set the Auth Site URL and redirect to `http://localhost:5173/`, sign up,
     make yourself [catalogue administrator](catalogues.md) and import the file.
   - Set a fresh `CALENDAR_SYNC_SIGNING_KEY`, and recreate the
     [photo cleanup](#photo-cleanup) cron job and its Vault secret.
   - Run the release smoke checks with `npm run dev:remote`.
5. Production: repeat steps 1 and 2 so the dump and the catalogue file are
   current, then recreate the project the same way. Then:
   - Update the `prod` GitHub Environment, including `VITE_SUPABASE_URL` and
     `VITE_SUPABASE_PUBLISHABLE_KEY`, and set the Auth Site URL and redirects
     for the production address ([authentication](authentication.md)).
   - Set `CALENDAR_SYNC_SIGNING_KEY`, and recreate the photo cleanup cron job
     and its Vault secret.
   - Merge `dev` into `main` and approve the deploy. It applies the baseline,
     publishes the functions and uploads the frontend built for the new
     project. Until the next steps are done the app has an empty catalogue.
   - Sign up in the production app and make yourself catalogue administrator.
   - Turn import on, import the file, and **turn import off again**:

     ```sh
     export MYCO_DATABASE_URL="$PROD_URL" MYCO_PLATFORM=supabase
     node scripts/db/migrate.mjs setting catalogue_import_enabled true
     # import the file in the app, check the counts, then:
     node scripts/db/migrate.mjs setting catalogue_import_enabled false
     ```

   - Check that **Catalogue → Data** offers export only, and run the release
     smoke checks.
6. Cultivar and product photos are not in the catalogue file. Upload them
   again in production.
7. Delete `scripts/db/export-legacy-catalogue.mjs` and this section. From then
   on, [catalogue transfer](#catalogue-transfer) uses the app's own export.

Recreating a project changes its ref, URL and keys. Emptying one in place
would keep them, but it means dropping the app's schemas, Auth users, Storage
objects, cron job and Vault secret by hand, and it has not been rehearsed.

### Names

Rename the production project to `myco-prod` in its dashboard settings. The
name is display-only; the ref and URLs do not change.

### Free-tier limits and recovery

- Supabase Free allows two active projects. It includes a 500 MB database per
  project, plus 1 GB of file storage, 5 GB of uncached egress and 5 GB of cached
  egress per organization. Projects in the same organization share the latter
  quotas. Hosted branching, automatic backups and point-in-time recovery require
  paid features. [Supabase pricing](https://supabase.com/pricing) ·
  [Supabase billing and quotas](https://supabase.com/docs/guides/platform/billing-on-supabase)
- Supabase may pause a Free project after a week of low activity. Open its
  dashboard and use **Resume project** if it is paused. Dev holds only test
  data: to recover a lost dev project, create a new one, apply the migrations,
  import the catalogue and update its GitHub Environment and `.env.remote.local`.
  [Project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- Built-in Supabase SMTP delivers only to project team addresses and allows two
  messages per hour. Use a team test address for email flows on hosted projects.
  Locally, Auth email goes to the mail inbox. [Supabase SMTP limitations](https://supabase.com/docs/guides/auth/auth-smtp)

## Edge Function dependencies

Each function's `deno.json` pins the version it deploys with, for example
`"@supabase/server": "npm:@supabase/server@1.10.0"`. The root `package.json`
pins the same exact version, which the functions' type check resolves. To
upgrade, change both, run `npm install`, and commit the `deno.json`, manifest
and lockfile together. `npm test` fails while the two disagree
(`tests/architecture/edge-function-deps.test.mjs`), so CI stops before deploying.

## Photo cleanup

The deploy job publishes the function. To deploy it by hand from the repository
root:

```sh
npx supabase functions deploy cleanup-photos --no-verify-jwt --remote=<project-ref>
```

Schedule an HTTP POST every five minutes via Supabase Cron to
`https://<project-ref>.supabase.co/functions/v1/cleanup-photos`.
Configure the project secret API key in Vault and send it as the `apikey` header.
The function uses `withSupabase({ auth: 'secret' })`, claims eligible uploads from
the database, removes them from `garden-note-images` or `catalogue-images`, and
acknowledges removal. See the
[Supabase scheduling guide](https://supabase.com/docs/guides/functions/schedule-functions).

The two buckets share Supabase's Free plan storage allowance.
[Supabase Storage pricing](https://supabase.com/docs/guides/storage/pricing)

## Calendar sync

Set a project-specific `CALENDAR_SYNC_SIGNING_KEY` in Supabase Edge Function
Secrets using 32 random bytes encoded as 64 hex characters. Generate it with
`openssl rand -hex 32`. Keep the key across deployments. Replacing it
invalidates all existing links. The deploy job publishes the function; to
deploy it by hand:

```sh
npx supabase functions deploy calendar-sync --no-verify-jwt --remote=<project-ref>
```

Google and Apple fetch the HTTPS feed without a Myco session. The function
verifies the URL signature on reads and uses the caller's Supabase session for
settings changes. Treat the full subscription URL as a credential, including
where request URLs are captured in platform logs.

To test it in dev, open a garden you own and go to **Calendar → Work →
Calendar sync**. On phones, open **Tools** in Work to find it. Enable sync,
copy the link, then use **Other calendars → From URL** on
Google Calendar desktop or **Add Subscription Calendar** in Apple Calendar.
On a Mac, use **File → New Calendar Subscription**. With both apps subscribed,
reschedule an activity, complete it, and change a filter. Wait for each app's
normal refresh and verify that the updated activities appear without
duplicates. Confirm an editor cannot manage the subscription. Use **Reset
link** to replace the URL and confirm the old one returns HTTP 404. Subscribe
again with the new link, then use **Disable sync** to revoke it. Calendar apps
may keep copies of events they have already downloaded. Calendar apps cannot
reach a local feed, so test subscriptions against dev.

## Build and publish the frontend

The deploy job builds the frontend with the `prod` Environment's `VITE_`
variables, which Vite embeds in the app, and uploads `dist/` with Wrangler.
[`wrangler.jsonc`](../wrangler.jsonc) describes the existing Worker: its name,
compatibility date, static assets directory and, if used, its custom domain.
Keep it matching the Worker in the dashboard, so a deploy updates it instead of
renaming it or changing its domain. Check it without uploading:

```sh
npm run build && npx wrangler deploy --dry-run
```

Cloudflare Workers Builds is not used. Its Git connection must stay
disconnected (Worker → **Settings → Build**), or it would deploy the frontend
from `main` again, ahead of the migrations.

Switching from Workers Builds, once:

1. Copy the Worker's name, compatibility date, custom domain and workers.dev
   setting into `wrangler.jsonc`.
2. Create the Cloudflare API token and add the four `prod`-only names above.
3. Disconnect the Git repository in the Worker's build settings, before the
   workflow change reaches `main`. Delete the unused Cloudflare build variables.
4. Merge to `main`, approve the run, and check that the Worker's
   **Deployments** shows a new Wrangler version and the site serves it.

Configure the production URL in the production Supabase Auth settings.
[Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/) ·
[Static assets](https://developers.cloudflare.com/workers/static-assets/) ·
[Custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)

## Release smoke checks

- Sign up/sign in, test confirmation redirects when enabled, and reload the app.
- Use two test accounts to verify owner/editor access, a stale draft save, and
  access revocation. Verify catalogue writes separately with an administrator.
- Create a draft, save and reload it, schedule an activity, then complete it and
  inspect the recorded result. Check that direct recording rejects a future
  date and that an older record remains inspectable.
- Record a seedbed event, try a note photo and a catalogue photo, then confirm
  that an unattached or retired test upload is collected by cleanup.
- Schedule and partially complete a transplant batch. Log a picking and a
  final harvest from the recorded bed. Check the occupied positions, activity
  dates and plant statistics. Verify one owner-managed calendar subscription
  and that resetting its link revokes the previous URL.
- In Italian, open a growing-calendar note, preview a translated catalogue
  field and generate a work checklist. Review the preparation amendment
  estimate in a draft with a supported crop.
- In production, check that **Catalogue → Data** offers export only.
- Check the desktop and phone layouts in a real browser. Verify keyboard
  navigation and photo capture on a physical device.

[Supabase public API keys](https://supabase.com/docs/guides/getting-started/api-keys) ·
[Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
