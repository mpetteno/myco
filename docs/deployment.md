# Development and deployment

The browser app builds to static files. Cloudflare Pages is the project's
reported hosting setup, and Supabase runs Auth, the application database and
private photo storage. A frontend release, a database migration and an Edge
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
[066](../supabase/migrations/202611240066_unscheduled_draft_record_date.sql)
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

Historical live checks in feature docs describe dated rollouts. Verify the
target database and deployed frontend before relying on any migration being
available there. Git and a passing local build alone do not establish live status.

Seed data and imports in the SQL supply some catalogue references. To edit
catalogue content, provision the separate
[catalogue administrator role](catalogues.md#database-and-administrators).

## Deploy photo cleanup

With migrations 063–065 in place, deploy the Edge Function from the repository root.

```sh
supabase functions deploy cleanup-note-images --no-verify-jwt --project-ref <project-ref>
```

Schedule an HTTP POST every five minutes via Supabase Cron to
`https://<project-ref>.supabase.co/functions/v1/cleanup-note-images`.
Configure the project secret API key in Vault and send it as the `apikey` header.
The function uses `withSupabase({ auth: 'secret' })`, claims eligible uploads from
the database, removes them from the private `garden-note-images` bucket and
acknowledges removal. The same flow handles note and catalogue photos.
Confirm a successful response and check the function logs on the test project.
See the [Supabase scheduling guide](https://supabase.com/docs/guides/functions/schedule-functions).

## Build and publish the frontend

| Cloudflare Pages setting | Value |
| --- | --- |
| Git repository | `mpetteno/myco` |
| Production branch | Verify in the existing Pages project |
| Root directory | Repository root |
| Build command | `npm run build` |
| Output directory | `dist` |
| Node | 26 |
| Frontend environment | The two public Supabase variables above, set per environment |

Configure the production URL in Supabase Auth and explicitly add any preview
redirects used for testing. Run `npm test` and `npm run build` before publishing.
Check your deployment's commit and environment against the target database.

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
