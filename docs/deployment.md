# Deployment preparation

The browser app has been deployed to Cloudflare Pages, as reported by the project
owner. The frontend deploys from GitHub;
Supabase provides email/password accounts, garden storage and owner-managed
sharing. These settings document the deployment and future updates.

## Supabase configuration

This project already has the required public values in an ignored `.env` file.
For a fresh checkout, copy `.env.example` to `.env.local`, then set:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_PUBLISHABLE_KEY
```

A legacy public anon key can also be used as the value of
`VITE_SUPABASE_PUBLISHABLE_KEY`. These values are public browser configuration.
Never use a service-role key or a secret API key in a `VITE_` variable.
Restart Vite after changing environment values.

The shared client is created lazily through `getSupabaseClient()`. The app now
requires authentication and a valid Supabase configuration. See
[authentication setup](authentication.md) for email confirmation, redirect and
SMTP requirements. Apply the [garden storage migrations](saved-gardens.md) before
using or deploying the saved-garden features.

## Cloudflare Pages

To deploy the browser app:

1. Create a Pages project connected to the `mpetteno/myco` GitHub repository.
2. Select the branch you want to publish.
3. Use the repository root as the project directory.
4. Set the build command to `npm run build` and output directory to `dist`.
5. Use Node.js 26, or a supported 22.22.2+/24.15+ release compatible with the development tools.
6. Add the two Supabase environment variables above for the deployment
   environments that should connect to that database.
7. Add the production application URL to Supabase Auth's site URL and allowed
   redirect URLs. Configure local
   and preview redirect URLs deliberately as needed.

Pages can deploy automatically after GitHub pushes and provide preview deployments.
The migrations enable Row Level Security. Garden access is restricted to owners
and their added editors. The app-wide plant and mulch catalogues are readable by signed-in
users and editable only by catalogue administrators. Apply numbered migrations
in order to every Supabase project used by a deployment. See
[catalogue setup](catalogues.md) to provision administrators. No secret key is
needed in the frontend. Garden location uses a region dropdown and optional city;
no Edge Function or geocoding-provider configuration is required. Apply migration
`202611170026_manual_garden_region.sql` for locations without coordinates.

## Confirmed account requirements

- Sign-in uses email and password through Supabase Auth.
- Each user can own multiple named gardens.
- Shared members can edit the garden and its beds.
- Only the owner can manage sharing.

Garden rows currently store each layout as an atomic snapshot, with beds in a
JSONB array and a version for concurrent-edit protection. User identities belong
to Supabase Auth. The sharing migration adds garden membership and extends
access policies. Owner-checked database functions add, list and remove editors
without exposing the auth user directory to the browser.

## Capacitor later

Cloudflare hosts the browser version. A future Capacitor build can package the
frontend and connect to the same Supabase backend. Native sign-in redirects and
session handling need to be configured and tested for Android/iOS separately.

## Official references

- [Cloudflare Git integration](https://developers.cloudflare.com/pages/configuration/git-integration/)
- [Cloudflare React build settings](https://developers.cloudflare.com/pages/framework-guides/deploy-a-react-site/)
- [Cloudflare Pages pricing](https://developers.cloudflare.com/pages/functions/pricing/)
- [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
- [Supabase public API keys](https://supabase.com/docs/guides/getting-started/api-keys)
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)

## Catalogue content translations

Apply migrations 038 and 039 before relying on the translated catalogue. They are
already applied to the connected live project (24 November 2026). The frontend
uses the public authenticated Supabase client; translation writes go through
administrator-checked RPCs. No service-role key is used in the browser. Deploying
the frontend is separate from applying these database migrations.

Older databases retain original-text fallback and explain unavailable translation
storage in contextual field-language dialogs. See [localization](localization.md) for the
schema, current language scope and preservation checks.

## Garden drafts and the unified calendar

Migration `202611240040_garden_draft_calendar.sql` is applied and verified on the
connected live project (24 November 2026). Apply it in order on other projects
before using named drafts or snapshot-based planning. It adds `garden_drafts`,
planned snapshots/source provenance and owner/editor-checked RPCs. Existing
legacy garden documents, metadata tasks and completed records are preserved. Legacy task endpoints reject new frozen plans to protect their scope.

The atomic rollout checked every old column value in all 38 pre-existing public
tables, existing constraints and table/column permissions, and unrelated
functions. All 23 live fixture checks rolled back. No service-role credentials
are used in the frontend. Deploy the frontend separately; this task made no
hosting release.

Migration `202611240041_named_garden_drafts.sql` is also applied and verified live.
It imports each existing working layout once into a normal named draft, leaving
the original garden document and all earlier drafts/plans/records intact. The new
frontend writes layouts only through `garden_drafts`; it uses `gardens` for garden
identity/settings. Apply both migrations before deploying the two-page frontend.
Private import receipts persist after draft deletion to prevent recreation on an
administrative retry. The application never runs the importer.

The atomic 041 rollout checked all 39 pre-existing public tables, preserving old
values, constraints, table/column access, RLS policies, triggers and all existing
functions. Exactly one garden was imported. All 30 live fixture checks rolled
back; all 40 public tables matched their verification baseline afterward. The
private importer source matches the migration and has no anonymous/authenticated
execution grant. See Git-ignored `local/MIGRATION_041_VERIFICATION.json` and the
corresponding rollout/verification SQL for local evidence. The frontend still
requires a separate hosting release.

## User interface-language preference

The Account selector uses the existing authenticated Supabase Auth `updateUser`
API to merge `ui_language` into the current user's metadata. There is no new
schema migration or service-role credential. Missing/unsupported preferences use
browser-language fallback; content translations still use migrations 038/039 and
the existing administrator-checked RPCs. The frontend change is local until a
hosting release is made.
