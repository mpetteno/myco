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
   To use another port, set `MYCO_DEV_PORT` in the same file; the server then
   takes that port or stops if it is busy.
   With the default password, the app asks for a new one before it opens; a
   password you configured is used as is.
6. Make any further test accounts with [`npm run account`](authentication.md#giving-people-access),
   or with **Create an account** in the app, which only this local mode offers.
7. Import a catalogue. Migrations leave the catalogue empty, and a garden can
   only be created in a region covered by a calendar profile, so import before
   creating gardens: the app offers the import where gardens are created, and
   **Catalogue → Data → Export and import** always has it. Choose
   `db/sample-catalogue.json`, the sample that comes with the repository, or a
   file exported from production. See [Catalogue transfer](#catalogue-transfer).
8. Create your own garden. Local and dev start with no gardens.

### Daily work

```sh
npm run db:start      # once per session
npm run dev
npm run db:stop       # when done; data is kept
```

To try the app on a phone, open `http://<your computer's address>:5173` on the
same network. The dev server passes Auth, PostgREST, Storage and Functions on
to `VITE_SUPABASE_URL`
([`config/vite/supabase.ts`](../config/vite/supabase.ts)), and the app under the dev server
asks its own host for them, so `VITE_SUPABASE_URL` stays
`http://127.0.0.1:54321`. A built app asks `VITE_SUPABASE_URL` directly. The
calendar feed link keeps `VITE_SUPABASE_URL` too, because calendar apps fetch it
without the page.

To change the schema:

1. `npm run db:new <name>` creates `db/migrations/<date><counter>_<name>.sql`.
   The four-digit counter continues the sequence of the existing files.
2. Write the SQL in it, without `begin;` or `commit;`: the runner applies each
   file in one transaction with its history row, and refuses a file that opens
   or ends its own.
3. `npm run db:migrate` applies only pending files. Your account, catalogue and
   gardens stay.
4. Add or extend the PGlite tests in `tests/database/`, in the folder of the
   area the change belongs to (each is named after a migration), and run
   `npm test`.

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

## Migrations

`scripts/db/migrate.mjs` applies `db/migrations` to a Supabase database. It records each applied file in
`myco_meta.schema_migrations` with a SHA-256 checksum, and takes an advisory
lock so two runs never overlap. Each file runs once, as one multi-statement
query in one transaction with its history row, so a file is never applied
without its record. A file must not open, end or mark a transaction of its own
(`begin`, `commit`, `end`, `rollback`, `savepoint`): the runner refuses the
whole folder before it applies anything, and `tests/architecture/migrations.test.mjs`
refuses it before merge. A statement that cannot run inside a transaction is
not supported. A failing file rolls back and stops the run; files already
applied stay applied. The test database applies the files with the same code. `lock_timeout` defaults to 15 s, set
`MYCO_LOCK_TIMEOUT` to change it.

| Command | Does |
| --- | --- |
| `status [--applied \| --strict]` | Lists pending files. Warns about applied files that changed, and applied versions with no file. `--applied` exits 1 when a file is pending or was changed after it was applied; `--strict` also when a version has no file. |
| `up [--dry-run]` | Applies pending files in version order. |
| `setting <key> <json>` | Writes `myco_meta.settings`, for example `catalogue_import_enabled true`. |

Without `MYCO_DATABASE_URL` the runner targets the local stack. With it, the
runner targets that database and refuses one that is not Supabase. For a
hosted project the value is its session pooler connection string, the one kept
as the `DATABASE_URL` secret in [GitHub setup](#github-setup). The first line
the runner prints, `Target: …`, names the database it is about to change: read
it before going on. It reaches a
hosted one only over an encrypted connection with Supabase's own certificate
([`scripts/db/supabase-root-2021.crt`](../scripts/db/supabase-root-2021.crt),
valid until April 2031), whatever `sslmode` the address carries. The
project-specific name keeps a `DATABASE_URL` exported for
another project from being used by mistake.

Rules for migration files:

- Create a file with `npm run db:new`. Its version is twelve digits, the date
  and a four-digit counter, and no two files share one. Its name is lower-case
  letters, digits and underscores. The runner refuses a folder that breaks
  this, and `npm test` fails on it first
  (`tests/architecture/migrations.test.mjs`).
- The baseline files may be edited in place only until the new production
  applies them. The runner does not re-apply an edited file, so recreate every
  database that already applied it: `npm run db:reset` locally, and the dev
  project by [Create a hosted project](#create-a-hosted-project).
- Once the new production has applied them, the files are frozen: never edit
  an applied file. Put the change in a new file.
- Keep each migration compatible with the frontend and the Edge Functions
  currently deployed. The old ones keep serving for the seconds between the
  migration and their own deploy, and stay live if a later step fails. Add
  first, remove in a later release.
- New tables and functions are closed by default: the first migration revokes
  the privileges Supabase would otherwise grant. Grant only what the app calls,
  and put helpers in the `private` schema. `npm test` fails for a `public`
  function nothing calls, a table without row level security, or anything
  `anon` can reach.
- Add every new catalogue table to `private.catalogue_tables()` in a migration
  and to the lists in `tests/database/catalogue-transfer/transfer.test.mjs`. That test
  fails for any unclassified `public` table.

The schema starts from a baseline of 17 files dated 13 December 2026, in the
order they depend on each other. [Database](database.md) maps what each file
holds, the tables, the functions the app calls and the error codes.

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
production's IDs and versions, so gardens created afterwards reference the same
entries as production. Gardens and accounts are untouched. Photo paths are
cleared because photo files are not copied, and the photos of the replaced
entries are removed by the next photo cleanup. The file holds no personal data.
The database's own checks stay on during the import: a file with a seed mixture
that does not total 100%, or a mulch material of the living category, is
refused as a whole and nothing changes.

Import is off unless `myco_meta.settings.catalogue_import_enabled` is `true`,
and a successful import turns it off again; a refused one leaves it on.
`npm run db:reset` turns it on locally. To import again, turn it on first.
Without `MYCO_DATABASE_URL` this changes the local stack; for dev, put dev's
connection string in front:

```sh
node scripts/db/migrate.mjs setting catalogue_import_enabled true
MYCO_DATABASE_URL='postgresql://…' node scripts/db/migrate.mjs setting catalogue_import_enabled true
```

Never turn it on in production, apart from the one-time load when the database
is rebuilt. There the section offers export only.

- `db/sample-catalogue.json` is a file in the same format with a small
  catalogue of its own: fifteen crops and a calendar for every region, there
  so that a new local database has something to plan with. It is not
  production's catalogue and has other IDs, so import one or the other.
  `tests/database/catalogue-transfer/sample-catalogue.test.mjs` imports it
  into a new database on every `npm test`, and fails when the file names a
  column the database no longer has.
- Import before creating gardens in a fresh database, and before
  [importing one](saved-gardens.md#moving-a-garden). A garden keeps working
  across imports, but entries missing from the file show as unknown.
- Export again after production gets new data migrations or catalogue edits.
- A file from an older database version imports with the missing tables
  reported as empty; columns the database no longer has are skipped and listed.
  A file from a newer version can fail with a data error. Migrate first.
- Only a file of today's format, version 1, imports. An older one is refused:
  export again from production.

## Continuous deployment

[`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) promotes
migrations, Edge Functions and the production frontend. Feature branches merge
into `dev`, and `dev` merges into `main`.

| Trigger | Jobs | Touches |
| --- | --- | --- |
| Pull request into `dev` or `main` | `validate` and `lint` | Nothing hosted |
| Push to `dev` | `validate` and `lint`, then `deploy` with Environment `dev` if `DEPLOY_DEV` is `on` | `myco-dev` |
| Push to `main` | `validate` and `lint`, then `deploy` with Environment `prod` if `DEPLOY_PROD` is `on`, after approval | `myco-prod`, then the frontend Worker |
| Manual run on `dev` or `main` | The same as a push | The same as a push |

Deploys are off until you turn them on. `DEPLOY_DEV` and `DEPLOY_PROD` are
repository variables (**Settings → Secrets and variables → Actions →
Variables**), not variables of an environment: the job reads them before it
enters one. Without the value `on` the run ends green with `deploy` skipped.
Re-running an old run uses the workflow of its own commit, so a run from before
these variables does not wait for them. A tag named `main` or `dev` deploys
nothing.

`validate` passes when two jobs before it did: `tests` runs the suite in halves,
side by side, and `build` runs `npm run typecheck` and `npm run build`. Its
download is about 220 kB smaller than the deployed one, as a build without a
project's address leaves the Supabase client out. The
branch rules name only `validate` and `lint`, so the work can be split again
without changing them. The jobs run on GitHub's own machines without Supabase,
with the Node version of `.node-version` and with each action pinned to a commit.
A new push to a pull request stops the run of the push before it.

The database tests apply every migration to a
fresh PGlite database with the Supabase stand-in, so a migration that fails, or
uses more of Supabase than the stand-in holds, fails `validate`;
`tests/architecture/migrations.test.mjs` checks the file names and versions
with the runner's own rule. `tests/unit/shared/migration-runner.test.mjs` checks
how the runner compares files with its history (`scripts/db/migration-runs.mjs`)
and applies one file against PGlite: a failing file is rolled back and not
recorded. The connection, the lock and the Supabase check first run against a
real database in `deploy`, which shows `db:status` before `db:migrate`.

`lint` runs `npm run format:check` and `npm run lint`, and `deploy` waits for
both jobs. CI never rewrites code: run `npm run format` locally and commit the
result.

`npm run lint` runs Oxlint with the rules in
[`.oxlintrc.json`](../.oxlintrc.json). An error fails. Warnings are counted per
rule against [`lint-baseline.json`](../lint-baseline.json): a count may not
rise, and when it falls the job fails until `npm run lint:baseline` records the
lower counts, so the baseline only shrinks. A rule whose count reaches zero is
then made an error in `.oxlintrc.json`; two rules are still counted, for the
five screens ([code style](code-style.md#errors-and-counts-that-only-go-down)). On GitHub a count that differs is
also an annotation on the run, naming the rule.

`deploy` runs these steps in order and stops at the first failure:

1. Check that the environment has every secret and variable it needs.
2. Install the packages without running their install scripts.
3. Prod only: `npm run build` with the prod `VITE_` variables.
4. List the project's functions, which fails on an expired token before
   anything has changed.
5. `db:status`, so the log lists what will run, then `db:migrate`.
6. `db:status -- --applied`, which fails when an applied file was edited: the
   runner does not apply it again.
7. Deploy every function in `supabase/functions/`, with the access
   [`supabase/config.jsonc`](../supabase/config.jsonc) gives it.
8. Prod only: `npm run deploy:frontend` (`wrangler deploy`), which uploads
   `dist/` to the Worker described in [`wrangler.jsonc`](../wrangler.jsonc).

Each secret reaches only the steps that use it, so neither a package nor the
build can read the database password or a token.

Deploys to one environment queue instead of overlapping. If a step fails, the
remaining migrations and the frontend wait for a fixing commit. `dev` has no
hosted frontend; use `npm run dev:remote` against it.

### Updates

Dependabot opens one pull request a month with the new minor and patch versions
of the packages and the new versions of the actions, each at least a week old
([`.github/dependabot.yml`](../.github/dependabot.yml)). Merge it when the
checks pass. It leaves out new major versions of the packages, which
`npm outdated` lists, and
the two Supabase packages the Edge Functions pin too: see
[Edge Function dependencies](#edge-function-dependencies). It also leaves out
new minor versions of PGlite, the database of the tests: 0.6 moves it from
Postgres 18 to 19, while the hosted projects run 17. Take one by hand when
Supabase moves to a newer Postgres.

### GitHub setup

In **Settings → Environments**, create `dev` and `prod` with the same names and
different values:

| Name | Kind | Value |
| --- | --- | --- |
| `DATABASE_URL` | Secret | The project's **session pooler** connection string, port 5432, from the dashboard's **Connect** dialog. GitHub runners are IPv4-only and the direct connection is IPv6. The session pooler also keeps the advisory lock working. |
| `SUPABASE_ACCESS_TOKEN` | Secret | A Supabase access token made only for this, to list and deploy functions |
| `SUPABASE_PROJECT_REF` | Variable | The project ref |
| `CLOUDFLARE_API_TOKEN` | Secret, `prod` only | A Cloudflare API token from the **Edit Cloudflare Workers** template, limited to this account |
| `CLOUDFLARE_ACCOUNT_ID` | Variable, `prod` only | The Cloudflare account ID |
| `VITE_SUPABASE_URL` | Variable, `prod` only | The `myco-prod` project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Variable, `prod` only | The `myco-prod` publishable key. Public, so a variable; never a secret or service-role key. |

The deploy job stops at its first step until the environment has all of them.
Set the protections before the first secret:

1. On `prod`, tick **Required reviewers** and add yourself. Leave **Prevent
   self-review** off, because you are the only reviewer, and turn off **Allow
   administrators to bypass configured protection rules**. Every merge to `main`
   then waits in the Actions tab until you approve it, including frontend-only
   changes. Review the merged migration files before approving.
2. Under **Deployment branches and tags**, choose **Selected branches and
   tags** and add `main` for `prod` and `dev` for `dev`.
3. In **Settings → Rules → Rulesets**, make a rule for `dev` and `main` that
   requires a pull request and the status checks `validate` and `lint`, each
   added by name. A rule with an empty list of checks lets a failing pull
   request be merged, and only the deploy stops.

Set `DEPLOY_DEV` to `on` when the dev project is ready, and `DEPLOY_PROD` when
the new production is.

CI does not set Edge Function secrets, Auth URLs, the photo-cleanup cron job or
its Vault secret, catalogue administrators or catalogue import. Those are
per-project setup, described below.

A frontend change and the migration it needs can ship in the same merge: the
job applies the migration before it uploads the frontend.

To roll back the frontend, use **Deployments** on the Worker in the Cloudflare
dashboard, or re-run an earlier successful workflow run, which also deploys that
run's Edge Functions again and leaves the migrations as they are. Once the new
production has applied the baseline, migrations only go forward: fix a bad one
with a new migration.

## Hosted project setup

Keep dumps, database URLs and credentials out of Git and CI;
[`backups/`](../.gitignore) is ignored for that purpose.

### Create a hosted project

A new hosted project starts empty: the migrations create the schema and the
catalogue comes from an export file. Recreating a project changes its ref, URL
and keys. Emptying one in place would keep them, but it means dropping the
app's schemas, Auth users, Storage objects, cron job and Vault secret by hand,
and it has not been rehearsed.

1. When the new project replaces one, back that one up first, in case anything
   is needed later. `$DATABASE_URL` is its session pooler connection string:

   ```sh
   npx supabase db dump --remote="$DATABASE_URL" --role-only -f backups/roles.sql
   npx supabase db dump --remote="$DATABASE_URL" -f backups/schema.sql
   npx supabase db dump --remote="$DATABASE_URL" --data-only --use-copy -f backups/data.sql
   ```

2. Export the catalogue from production, or keep a recent export file. See
   [Catalogue transfer](#catalogue-transfer).
3. Dev: create a new empty project in production's region, after deleting the
   `myco-dev` it replaces, if there is one. Deleting a project also removes
   its Auth users, Storage objects, cron job and Vault secret. Then:
   - Update the `dev` GitHub Environment and `.env.remote.local` with the new
     ref, URL, keys and session pooler connection string.
   - Let the workflow migrate and deploy the functions on the next push to
     `dev`, or run `npm run db:migrate` with dev's `MYCO_DATABASE_URL`.
   - Turn on import, with dev's connection string:
     `MYCO_DATABASE_URL='postgresql://…' node scripts/db/migrate.mjs setting catalogue_import_enabled true`.
   - Set the [hosted settings](#hosted-settings), with the Site URL and the
     redirect `http://localhost:5173/`, make your account, which can edit the catalogue
     (`npm run account -- add <email> --admin --project myco-dev`, see
     [Giving people access](authentication.md#giving-people-access)), and import
     the file.
   - Set a fresh `CALENDAR_SYNC_SIGNING_KEY`, and recreate the
     [photo cleanup](#photo-cleanup) cron job and its Vault secret.
   - Run the release smoke checks with `npm run dev:remote`.
4. Production: create the project the same way. Then:
   - Update the `prod` GitHub Environment, including `VITE_SUPABASE_URL` and
     `VITE_SUPABASE_PUBLISHABLE_KEY`, and set the
     [hosted settings](#hosted-settings), with the production address (see
     [Build and publish the frontend](#build-and-publish-the-frontend) for
     where it comes from).
   - Set `CALENDAR_SYNC_SIGNING_KEY`.
   - Merge `dev` into `main` and approve the deploy. It applies the
     migrations, publishes the functions and uploads the frontend built for the
     new project. Until the next steps are done the app has an empty catalogue.
   - Recreate the [photo cleanup](#photo-cleanup) cron job and its Vault
     secret, now that the function it calls is deployed.
   - Make your account, which can edit the catalogue:
     `npm run account -- add <email> --admin --project myco-prod`.
   - Turn import on and import the file. A successful import turns import off
     by itself; if the import was refused, turn it off by hand:

     ```sh
     export MYCO_DATABASE_URL='postgresql://…'   # production's session pooler connection string
     node scripts/db/migrate.mjs setting catalogue_import_enabled true
     # import the file in the app and check the counts; only if it was refused:
     node scripts/db/migrate.mjs setting catalogue_import_enabled false
     ```

   - Reload **Catalogue → Data**: it must offer export only. Then run the
     release smoke checks.
5. Cultivar and product photos are not in the catalogue file. Upload them
   again in production.

### Hosted settings

A new project does not start with these, and no file sets them: set them by hand
in the dashboard of both projects, before anyone has an account. The local stack
has its own in [`supabase/config.jsonc`](../supabase/config.jsonc).

| Setting | Value | Why |
| --- | --- | --- |
| Auth: **Allow new users to sign up** | Off | The publishable key is in the page, and with it anyone could make an account. `npm run account` works all the same. |
| Auth: **Allow anonymous sign-ins** | Off | The same. |
| Auth, the Email provider: **Confirm Email** | On | Gardens are shared by address, and sharing trusts a confirmed one. Only `npm run account` confirms an address without an email, as the owner vouches for it. |
| The Email provider: minimum password length | 8 | The app asks for eight. A new project starts at 6. |
| The Email provider: a recent sign-in to change the password (`secure_password_change` in the local file) | On | A new password needs a sign-in of the last 24 hours, so a stolen older session cannot change it. |
| The Email provider: the current password with a change | Off | The app checks it by signing in with it first, and does not send it with the change. |
| Auth, URL configuration: Site URL and redirect URLs | Dev: `http://localhost:5173/`. Production: the app's address, with its `/` | Where a link of Supabase Auth may lead. Add no other address without a use for it. |
| Database settings: **Enforce SSL on incoming connections** | On | A connection without encryption is refused. |
| Data API settings: **Max rows** | 1,000, as it starts | The app reads long lists 1,000 rows at a time and takes a shorter answer as the end. |

The names follow Supabase's guides to
[Auth](https://supabase.com/docs/guides/auth/general-configuration),
[passwords](https://supabase.com/docs/guides/auth/password-security) and
[SSL](https://supabase.com/docs/guides/platform/ssl-enforcement); the dashboard
may word them otherwise. Then check, with the project's publishable key and not
in the app: a sign-up is refused, and so is a new password of 6 characters.

### Names

Name the production project `myco-prod` in its dashboard settings. The name is
only shown; the ref and URLs do not depend on it.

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
- Myco sends no email: accounts are made with [`npm run account`](authentication.md#giving-people-access).
  Supabase's built-in SMTP delivers only to project team addresses, two messages
  per hour. Locally, Auth email goes to the mail inbox. [Supabase SMTP limitations](https://supabase.com/docs/guides/auth/auth-smtp)

## Edge Function dependencies

Each function's `deno.json` pins the version it deploys with, for example
`"@supabase/server": "npm:@supabase/server@1.10.0"`. The root `package.json`
pins the same exact version, which the functions' type check resolves. To
upgrade, change both, run `npm install`, and commit the `deno.json`, manifest
and lockfile together. `npm test` fails while the two disagree
(`tests/architecture/edge-function-deps.test.mjs`), so CI stops before deploying.

A lock file would not help: `functions deploy --use-api` uploads the function's
own files and its `deno.json`, and Supabase resolves the packages on its side.
So each function also imports `@supabase/supabase-js` by name, even
`cleanup-photos`, which only `@supabase/server` needs it for: without that line
each deploy would take the newest version. Three small packages below them
(`jose`, `@supabase/middleware` and `@supabase/phoenix`) can still move within
their own minor versions.

## Photo cleanup

The deploy job publishes the function. To deploy it by hand from the repository
root, sign the command line tool in first (`npx supabase login`, or a
`SUPABASE_ACCESS_TOKEN` in the shell); the same goes for every `npx supabase`
command on a hosted project in this guide:

```sh
npx supabase functions deploy cleanup-photos --remote=<project-ref>
```

The function claims the photos whose time has come from the database, 100 at
most, removes them from `garden-note-images` or `catalogue-images`, and tells
the database they are gone. It answers `{"removed": 2}`, or 401 to a caller
without the project's `default` secret API key in the `apikey` header.

The database calls it every five minutes. Set it up once for each project:

1. In the dashboard, open **Integrations → Vault** and add a secret named
   `cleanup_photos_key`, with the project's secret API key (`sb_secret_…`, from
   **Project Settings → API Keys**) as its value. Do not write the key in the
   SQL editor, which keeps what was run in it.
2. In the SQL editor, with the project's own ref in the address:

   ```sql
   create extension if not exists pg_cron;
   create extension if not exists pg_net with schema extensions;

   select cron.schedule('cleanup-photos', '*/5 * * * *', $job$
     select net.http_post(
       url := 'https://<project-ref>.supabase.co/functions/v1/cleanup-photos',
       headers := jsonb_build_object('apikey',
         (select decrypted_secret from vault.decrypted_secrets where name = 'cleanup_photos_key')),
       timeout_milliseconds := 30000)
   $job$);
   ```

3. Six minutes later, see what the function answered. Answers are kept for six
   hours:

   ```sql
   select created, status_code, content, error_msg from net._http_response order by created desc limit 5;
   ```

Scheduling again under the same name replaces the job.
`select cron.unschedule('cleanup-photos');` stops it. `cron.job_run_details`
says only that the request was sent, not what the function answered.

When the secret API key is replaced, change the value of `cleanup_photos_key` in
Vault in the same sitting: until then every call answers 401 and photos nobody
uses stay in Storage. Nothing else is lost, and the next good call catches up.

To run it by hand, put the key in the shell without it showing or staying in
the history:

```sh
read -rs CLEANUP_KEY
curl -X POST -H "apikey: $CLEANUP_KEY" https://<project-ref>.supabase.co/functions/v1/cleanup-photos
unset CLEANUP_KEY
```

The two buckets share Supabase's Free plan storage allowance.
[Supabase Storage pricing](https://supabase.com/docs/guides/storage/pricing)

## Calendar sync

Set a project-specific `CALENDAR_SYNC_SIGNING_KEY` in the project's Edge Function
secrets (in the dashboard, under **Edge Functions**) using 32 random bytes encoded as 64 lowercase hex characters. Generate
it with `openssl rand -hex 32`. The function signs with the 32 bytes and answers
503 to every feed and settings request while the key is missing or written any other way, capitals
included. Its other settings, the project's address and keys, are put there by Supabase. Keep the key across deployments. Replacing it invalidates all existing
links. The deploy job publishes the function; to
deploy it by hand:

```sh
npx supabase functions deploy calendar-sync --remote=<project-ref>
```

Google and Apple fetch the HTTPS feed without a Myco session. The function
verifies the URL signature on reads and uses the caller's Supabase session for
settings changes. An error of the database that nobody expects answers 503, and
the function's log in the dashboard says which database function failed, with
the code and the message. Treat the full subscription URL as a credential, including
where request URLs are captured in platform logs.

To test it in dev, open a garden you own and go to **Calendar → Activities →
Calendar sync**. On phones, open **Tools** in Activities to find it. Enable sync,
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
[`wrangler.jsonc`](../wrangler.jsonc) describes the Worker: its name,
compatibility date, static assets directory and, if used, its custom domain.
The first deploy to a Cloudflare account creates it, at
`https://<name>.<the account's workers.dev subdomain>.workers.dev/`, which is
the production address for the Auth settings; the subdomain is shown under
**Workers & Pages** in the dashboard.
The app has addresses of its own, such as `/g/<garden>/drafts` (see
[Addresses](architecture.md#addresses)), so the Worker answers every path
that is not a file with the app: `not_found_handling` is
`single-page-application`. Without it a reload on such an address is a 404.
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

### Security headers

The build writes `dist/_headers`, and Cloudflare serves the app with what it
says. `config/vite/headers.ts` makes it from the built page and
`VITE_SUPABASE_URL`, so nothing needs changing when the project changes:

| Header | What it does |
| --- | --- |
| `Content-Security-Policy` | Runs only the app's own scripts, and the one inline script of `index.html` by its hash. The app asks only its own host and its Supabase project. No other site can show the app inside its page. |
| `X-Content-Type-Options` | A file is read as the type it is served with. |
| `Referrer-Policy` | Another site learns the app's host, never the address of a garden. |
| `Permissions-Policy` | The app may use the camera; the microphone and the location are off. |

A script, a picture or a request from another host does not work until it has
its place in that file. The dev server sends none of these headers; the browser
smoke tests run on a build served with them and fail when the app does
something they forbid. `curl -I <address>` shows the headers of a deployed app.

## Release smoke checks

Run `npm run test:browser` on the local stack first. It needs Chromium, once
(`npx playwright install chromium`), and a catalogue whose planting calendar
covers Lombardia, which the sample catalogue's does. It signs in, creates a
garden, keeps a note with a photo, draws a bed in a draft, schedules and records
its layout work, and reads the recorded garden on a computer and on a phone (see
[Verify changes](architecture.md#verify-changes)). Then check by hand:

- Sign in with an account made by `npm run account`, choose its password, and
  reload the app.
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
