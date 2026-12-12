# Development and deployment

The browser app builds to static files. Cloudflare Workers Builds deploys the
frontend from GitHub. Supabase runs Auth, the application database, private
photo storage and calendar subscriptions. A frontend release, a database migration and an Edge
Function deployment are separate operations.

## Configure a development environment

Use Node.js 26 and `npm ci`. Copy the tracked `.env.example` to `.env.local`
and point it at a development or test Supabase project.

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_PUBLISHABLE_KEY
```

A legacy public anon key also works in the publishable key variable. Vite
embeds these values in the browser bundle. Keep secret and service-role keys
server-side. Restart Vite after editing the file. The repo does not provision
a development backend when `npm run dev` starts.

Enable email/password Auth, configure the site URL and allowed redirect URLs,
and set up confirmation email delivery if required. The confirmation redirect
uses the current app origin and pathname. Include the local or LAN URL that
will actually be used. See [authentication](authentication.md).

## Apply the SQL schema

The tracked [migration directory](../supabase/migrations/) defines the schema
and supported upgrades. For a fresh Supabase project, apply each complete file
once in filename order, through
[070](../supabase/migrations/202611240070_close_garden_drafts.sql)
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

On the test frontend, open a garden you own and go to **Calendar → Calendar
sync**. Enable sync, copy the link, then use **Other calendars → From URL** on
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
| Output directory | `dist` |
| Node | 26 |
| Frontend environment | The two public Supabase variables above, set per environment |

Configure the production URL in Supabase Auth and explicitly add any preview
redirects used for testing. Run `npm test` and `npm run build` before publishing.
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
- Check the desktop and phone layouts in a real browser. Physical keyboards,
  mobile camera capture and future Capacitor shells need device verification.

References include [Cloudflare React build settings](https://developers.cloudflare.com/pages/framework-guides/deploy-a-react-site/),
[Supabase public API keys](https://supabase.com/docs/guides/getting-started/api-keys)
and [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security).
