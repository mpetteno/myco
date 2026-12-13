# Development and deployment

The browser app builds to static files. Cloudflare Workers Builds deploys the
frontend from GitHub. Supabase runs Auth, the application database, private
photo storage and calendar subscriptions. A frontend release, a database migration and an Edge
Function deployment are separate operations.

## Run Myco locally with Supabase dev

Use Node.js 26 and `npm ci`. Copy the tracked `.env.example` to
`.env.development.local` and fill in the project URL and publishable key from
`myco-dev`.

```dotenv
VITE_SUPABASE_URL=https://YOUR_DEV_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_DEV_PUBLISHABLE_KEY
```

This file is ignored by Git and scoped to Vite's development mode. Vite embeds
both values in the browser app. Keep secret and service-role keys server-side.
Start the app on [http://localhost:5173/](http://localhost:5173/).

```sh
npm run dev -- --host localhost --strictPort
```

Restart Vite after editing the file. Set the dev Auth Site URL and allowed
redirect to `http://localhost:5173/`. Use the existing account copied to dev.
See [authentication](authentication.md).

The initial restore into `myco-dev` was verified on December 12, 2026. All 53
application tables and their data, 129 routines, 90 application and Storage
policies, and the existing garden and Auth account matched the source checks.
The production photo buckets had no files to transfer. A disposable dev account
passed sign-in, garden creation and save, private photo upload and download, and
the signed calendar feed. The test garden stayed in dev. The dev photo-cleanup
job runs every five minutes.

### Copy production to dev

1. In Supabase, check for an available Free project slot and check database,
   Storage and egress usage before creating `myco-dev` on the Free plan. Choose
   the production project's region. Use the dashboard's **Connect** dialog for
   both projects' database connection details. Use the direct connections where
   IPv6 is available or the session pooler on port 5432 from an IPv4-only
   network. See [database connections](https://supabase.com/docs/guides/database/connecting-to-postgres).
2. Follow [Supabase's logical backup and restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
   to export the live schema, roles and data to private local storage. Include
   Auth accounts and identities with their UUIDs and password hashes so garden
   ownership and existing sign-ins still work. Confirm the source and destination
   project refs before every restore. Production had no `supabase_migrations`
   history table at the initial audit. Compare the live schema with the tracked
   migrations before applying updates. Review and restore app-specific policies,
   grants and managed-schema customizations. Compare effective table, column and
   function grants after restoring. A fresh project's default grants can leave
   roles with additional access even when the restore succeeds. Keep dump files,
   database URLs, and credentials out of Git and CI. Restore application data
   into dev with dev-specific settings and jobs. Exclude active Auth sessions, one-time tokens,
   and production Vault secrets from the restore. Keep public dev signups disabled
   when testing with a copy of production accounts.
3. Inventory the private `garden-note-images` and `catalogue-images` buckets
   and transfer the stored objects through the Storage API, preserving bucket
   names and paths. Review bucket rules and verify referenced photos open in dev.
   A database dump contains Storage metadata only. If production changed while
   copying, reconcile the garden and its photos before using dev as the copy to
   keep. See [Storage transfer](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore#migrating-storage-objects).
4. Use `http://localhost:5173/` for the dev Auth Site URL and allowed redirect.
   Deploy the two Edge Functions using the dev ref and the commands below. Give
   calendar sync a fresh dev signing key and schedule photo cleanup in dev with
   the dev Vault secret and project URL.

### Verify the local app

Check that browser requests go to `myco-dev`. Sign in and open the copied garden.
Compare its drafts, history, sharing and photos, then make a disposable change in
dev and check that it stays there. Test photo cleanup and generate a dev calendar
link. Keep a recoverable backup of the copied garden. Apply future migrations and
function changes to dev first.
Promote the tested code and backend changes through the normal production release.

### Free-tier limits and recovery

- Supabase Free allows two active projects. It includes a 500 MB database per
  project, plus 1 GB of file storage, 5 GB of uncached egress and 5 GB of cached
  egress per organization. Projects in the same organization share the latter
  quotas. Hosted branching, automatic backups and point-in-time recovery require
  paid features. [Supabase pricing](https://supabase.com/pricing) ·
  [Supabase billing and quotas](https://supabase.com/docs/guides/platform/billing-on-supabase)
- Supabase may pause a Free project after a week of low activity. Open its
  dashboard and use **Resume project** if it is paused. Retain a protected
  manual database and Storage backup of any garden kept only in dev. To recover
  from a lost project, restore the dump to an isolated Free project, transfer the
  files, recreate dev settings and credentials, update `.env.development.local`,
  and verify the garden before resuming development. [Project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- Built-in Supabase SMTP delivers only to project team addresses and allows two
  messages per hour. Use an existing account to test sign-in and use a team test
  address for email flows. [Supabase SMTP limitations](https://supabase.com/docs/guides/auth/auth-smtp)

## Retire unused database objects

Audit the deployed schema and current app before adding a forward migration.
Include browser and Edge Function callers, database functions, triggers, RLS,
constraints, jobs and old records. Preserve migration history for upgrades and
the tests that replay it. The initial comparison matched the names, types and
nullability of all 485 application columns between a fresh migration replay and
production. In the same audit, `gardens.beds` was still used by
garden saves and `bed_activities` still served history. The `calendar_cleanup_backup_202611190029`
and `plant_depth_notes_backup_202611240030` tables contain data used by the
corresponding rollback scripts. The catalogue import and draft import tables
hold provenance or import records. Keep these objects until their dependencies and
data retention have been addressed.

Rehearse any approved removal on a production copy with the currently deployed
app. Run `npm test` and `npm run build`, compare the garden before and after the
change, and verify recovery of the dropped definitions and rows from the backup.
Use a transactional migration with explicit drops and a short lock timeout.
Review the exact drop list before production and repeat the release smoke checks
after applying it. If the audit leaves no verified candidates, a cleanup
migration is unnecessary.

## Apply the SQL schema

The tracked [migration directory](../supabase/migrations/) defines the schema
and supported upgrades. For a fresh Supabase project, apply each complete file
once in filename order, through
[081](../supabase/migrations/202611240081_italian_calendar_notes.sql)
for this checkout. Use a database administrator and a method that respects the
transactions in the files. The browser app and the Cloudflare build do not apply
them. For an existing environment, inspect its applied migration history and
schema first. Apply only the missing files, accounting for migrations that
may have been run manually. The [rollbacks directory](../supabase/rollbacks/)
contains targeted SQL for specific earlier changes.

| Range | Changes to verify |
| --- | --- |
| 001–035 | Gardens, sharing, catalogue roles, legacy and unified plans, history, deletion, dated work and checklists |
| 036–042 | Mixed crop patterns, catalogue translations, frozen activities and named drafts, one-time legacy draft import and creator labels |
| 043–050 | Draft and recorded seedbeds, scoped multi-activity planning, lunar preferences, transplant timing, unplanning and green manure |
| 051–062 | Composters and readings, mulch quantities, products, preparation/maintenance, advice and calendar data, and product translations |
| 063–065 | Garden and seedbed Notes, private photo storage and cultivar/product photos |
| 066 | Direct draft recording sends `p_time_zone` to `record_garden_draft`; the database rejects future dates in that timezone |
| 067 | Owner-managed garden calendar subscriptions and the server-only activity feed query |
| 068 | Separate private bucket for cultivar and product photos |
| 069 | Named composter activities with change details and position-only layout updates |
| 070 | Closed drafts and completion checks for closing them |
| 071 | Direct recording of one draft activity and completed activities in the draft planner |
| 072 | Independent transplant activities and recorded crop positions in mixed areas |
| 073 | Position-based transplant batches, partial completion, and seedling sources |
| 074 | Mixed seedling sources and in-place changes to scheduled transplant dates |
| 075 | Dated seedbed batches and saved sowing links for transplants |
| 076–077 | Italian catalogue bed terminology and seedbed survival guidance |
| 078–079 | Plant outcomes, dated picking and removal batches, and recorded harvest weights |
| 080 | Starter bed preparation amendment rates and stable amendment category roles |
| 081 | English and Italian translations for six existing growing-calendar notes, preserving existing translations |

Historical live checks in feature docs describe dated rollouts. Verify the
target database and deployed frontend before relying on any migration being
available there. Git and a passing local build alone do not establish live status.

Seed data and imports in the SQL supply some catalogue references. To edit
catalogue content, provision the separate
[catalogue administrator role](catalogues.md#database-and-administrators).

## Edge Function dependencies

Edit the exact versions in the root `package.json`, then run `npm install`.
The install regenerates both functions’ `deno.json` import maps. Commit the
generated files with the manifest and lockfile. Run `npm run sync:edge-deps`
to regenerate the maps directly, including before deploying.

## Deploy photo cleanup

Apply migration 068 and publish the updated frontend before deploying the
updated Edge Function. Deploy it from the repository root.

```sh
npm run sync:edge-deps && supabase functions deploy cleanup-note-images --no-verify-jwt --project-ref <project-ref>
```

Schedule an HTTP POST every five minutes via Supabase Cron to
`https://<project-ref>.supabase.co/functions/v1/cleanup-note-images`.
Configure the project secret API key in Vault and send it as the `apikey` header.
The function uses `withSupabase({ auth: 'secret' })`, claims eligible uploads from
the database, removes them from `garden-note-images` or `catalogue-images`, and
acknowledges removal. Keep the existing schedule when upgrading. See the
[Supabase scheduling guide](https://supabase.com/docs/guides/functions/schedule-functions).

Each run also moves up to ten attached `catalogue/` photos from the notes bucket
to the catalogue bucket through the Storage API. The frontend reads both
locations during the move. Old browser tabs need a reload to see moved catalogue
photos. On the test project, check `moved` and `moveFailures` in the response and
verify an existing catalogue photo opens after its move. The two buckets share
Supabase's Free plan storage allowance. [Supabase Storage pricing](https://supabase.com/docs/guides/storage/pricing)

## Deploy calendar sync

Apply migration 067 to the test project first. Set a project-specific
`CALENDAR_SYNC_SIGNING_KEY` in Supabase Edge Function Secrets using 32 random
bytes encoded as 64 hex characters. Generate it with `openssl rand -hex 32`.
Keep the key across deployments. Replacing it invalidates all existing links.

```sh
npm run sync:edge-deps && supabase functions deploy calendar-sync --no-verify-jwt --project-ref <test-project-ref>
```

Google and Apple fetch the HTTPS feed without a Myco session. The function
verifies the URL signature on reads and uses the caller's Supabase session for
settings changes. Treat the full subscription URL as a credential, including
where request URLs are captured in platform logs.

On the test frontend, open a garden you own and go to **Calendar → Work →
Calendar sync**. On phones, open **Tools** in Work to find it. Enable sync,
copy the link, then use **Other calendars → From URL** on
Google Calendar desktop or **Add Subscription Calendar** in Apple Calendar.
On a Mac, use **File → New Calendar Subscription**. With both apps subscribed,
reschedule an activity, complete it, and change a filter. Wait for each app's
normal refresh and verify that the updated activities appear without
duplicates. Confirm an editor cannot manage the subscription. Use **Reset
link** to replace the URL and confirm the old one returns HTTP 404. Subscribe
again with the new link, then use **Disable sync** to revoke it. Calendar apps
may keep copies of events they have already downloaded.

Repeat the migration and function deployment on the release project before
publishing the frontend. The normal Supabase project URL serves the feed.

## Build and publish the frontend

| Cloudflare Workers Builds setting | Value |
| --- | --- |
| Git repository | `mpetteno/myco` |
| Production branch | `main` |
| Root directory | Repository root |
| Build command | `npm run build` |
| Static assets directory | `dist` |
| Build variable | `NODE_VERSION=26` |
| Frontend environment | The two public Supabase variables above, set per environment |

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as build variables
so Vite can embed them in the frontend. Verify the Worker's deployment
configuration serves the contents of `dist`. [Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) ·
[Build image](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/) ·
[Static assets configuration](https://developers.cloudflare.com/workers/static-assets/binding/)

Configure the production URL in the production Supabase Auth settings. Run
`npm test`, `npm run typecheck` and `npm run build` before publishing.
Check the **Workers Builds: myco** check on the release commit and verify the
production app against the target database.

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
- Check the desktop and phone layouts in a real browser. Verify keyboard
  navigation and photo capture on a physical device.

[Supabase public API keys](https://supabase.com/docs/guides/getting-started/api-keys) ·
[Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
