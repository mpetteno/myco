# Follow-ups

What is still open in Myco, and the steps of the fresh start in a new
repository, database and deployment. Remove an item when it is done or decided.

The rework that began with the review of 14 December 2026 ended with Stage 9 on
23 December. Its log, with every finding, choice and measurement, was this file
until commit `c9afd0a5` of the repository Myco was built in, which becomes
private with the fresh start. What still holds is in the guides.

## Decisions that stand

- **Invite-only.** Sign-up is off, the owner makes and resets the accounts, and
  the app sends no email. No paid service.
- **The app is served at the free workers.dev address**, with no domain of its
  own.
- **The new production starts from files:** the catalogue export of
  14 December, and then any garden recorded on the local stack before the
  switch, [moved with a file](saved-gardens.md#moving-a-garden). The local
  database was rebuilt empty on 24 December, with that catalogue. Nothing is
  carried over from the old production.
- **The new repository is public and starts from one commit.** The old one
  becomes private, and the authors of its commits are not rewritten.
- **The baseline files of the database are edited in place** until the new
  production applies them, and never after.
- **Advice is read and worked out only while it is on the screen**, and photos
  are kept only while the app is open.
- **An area keeps its saved name**, and a first composter reading of 0 % can be
  saved.
- **A bed may lose its plan:** Undo of its first plan and copies of older
  layouts need it, so no database rule refuses it.

## Open points in the app

No fault is known and open. What only a real phone can show, and nobody has
looked at yet: **Take photo**, the swipe from the edge that goes back, a finger
held on a button beside a drawing, and VoiceOver on a drawing (one element to
it, so a swipe does not reach the beds), on the questions, on "Note saved" and
on the inside of the planner's summaries.

## Ideas

Small additions to the product, not faults.

| Idea | What it would take | Size |
| --- | --- | --- |
| A list of the keyboard shortcuts, opened with "?" | The tooltips of Undo and Redo name their keys already; the rest is in Help | S |
| "Today's work" in the app menu | An entry that opens today's and overdue work of the open garden, as phones have in Activities | M |
| Moving with the keyboard and a trackpad | Shift and arrows to pan, + and - to zoom, Alt and arrows to move a bed by 5 cm; two fingers pan and a pinch zooms | M |

## Tidying inside the five screens

The garden workspace, the planner, Actual state, the garden editor and the bed
editor. Nothing here changes what a person sees or loses data; take an item when
its screen is changed for another reason.

- **The workspace's state hooks.** `useDraftList`, `useDraftSelection`,
  `useCorrection`, `useWorkspaceRequests` and `useWorkspaceNotes` hold state
  whose rules live in other hooks, and three counters pick the latest of
  several answers. Fold each into the hook that owns its rules.
- **The two counted lint rules:** 6 components with more than eight props and
  63 objects built as props (`lint-baseline.json`). When both are zero, both
  rules become errors and that file goes.
- **The phone flag** is passed down as a prop to parts that can ask
  `usePhoneLayout()`, which costs nothing.
- **The status of an activity** is labelled by six tables in
  `src/features/planning`: one table, and what each view adds.
- **Effects that tell a parent what is on the screen:** `useEditorReturn.ts`,
  `useGardenNotes.ts` and `useGardenEditor.ts`. Comments in the last two say
  why each stays.
- **Parts drawn by hand:** 23 files with a `<button>`, 18 with a `<details>`
  and 30 with a status line of their own (`tests/architecture/kit.test.mjs`).
- **Setters handed out by hooks:** 8 hooks and one type
  (`tests/architecture/setters.test.mjs`), and 5 functions the React Compiler
  leaves out (`tests/architecture/compiler-opt-outs.test.mjs`).
- **The person's id** travels through hook inputs, where `useSignedInUser()`
  would give it.
- **Attributes only the tests read,** such as `data-notes-page` and
  `data-editor-mode`: each to become a labelled region.

## Before sign-up is opened

Not needed while Myco is invite-only. Today anyone with an account can put a
garden into another person's list; `share_garden` tells its caller whether an
address has an account, with no limit on how often it is asked; and nothing
counts the photos of a person (10 MiB each, in the 1 GB that dev and production
share on the Free plan). Before sign-up is opened: an invitation that the other
person accepts, the same answer for a known and an unknown address, a limit on
shares in an hour and on each person's photos, and a service that delivers
email. Size: L.

## Looked at, and left

So that nobody measures them again without a reason. The figures are from
23 December 2026, in Chromium, with the real catalogue, 60 records and 13 beds.

| What | Why it stays | Look again when |
| --- | --- | --- |
| The app downloads as one file, 2,481 kB (575 kB compressed) | Loading the catalogue pages and Help on demand saves about 11% once, and a page left open over a deploy could then fail to load a part | People open it on slow connections |
| Measurements and the canvas scene are worked out on every render | About 1 ms | A bed of thousands of plants feels slow |
| The beds are drawn again at the start and end of a pan | No slow frame; 50 ms at worst on a processor four times slower | A garden has many more beds |
| The mulch canvas is painted again on every frame of a pan | True in the code, not measured | Panning a bed with mulch feels slow |
| A record that another member corrected is seen when its new version shows in the calendar, and the whole history is read again then | It is read only while Advice or History is open | A garden has hundreds of records |
| Seasonal guidance slows down with the size of the catalogue | 2 to 11 ms with the 192 entries of today | The catalogue passes about 900 entries |
| `noUncheckedIndexedAccess` is off | It finds 173 places, and the 14 read at random were all safe | A fault comes from an index past the end |
| The tests run on Postgres 18 (PGlite) and production on 17 | The one difference that hid a fault, the role a trigger runs as, has a test of its own | Supabase moves to a newer Postgres |
| The whole suite runs every time, about 32 s here | A typical change still needs about 38% of it, and a list of tests built from imports misses the files read as text | A half of it takes more than 3 to 5 minutes in CI |
| Three small packages below the functions' `supabase-js` can move within a minor version | A deploy reads no lock file ([Edge Function dependencies](deployment.md#edge-function-dependencies)) | The command line tool uploads one |

## Not yet proved on hosted services

The local stack and the tests cannot show these. The fresh start proves them on
the new dev project before production is made.

- The whole deploy job, with real secrets, and that a pull request's checks are
  shorter in halves (3 min 45 s to 4 min 25 s before).
- The two Edge Functions on a hosted project: that they answer without a
  session, as `supabase/config.jsonc` says, and that `calendar-sync` answers a
  browser's permission request once every two hours.
- The import of a garden's file: that a hosted project takes one as large as the
  real garden's, photos included, and how long it needs. Import it on dev before
  production, and delete that copy afterwards.
- The release smoke checks by hand, on a computer and on a phone.
- The first monthly pull request of Dependabot.

## Fresh start checklist

The order of the switch. It has a plan and an approval of its own: nothing here
is done on GitHub, Supabase or Cloudflare without them.

**1. Before anything is deleted**

1. Never re-run a run from before 23 December: it uses the workflow of its own
   commit, which deploys.
2. Keep the catalogue export of 14 December outside the repository. The file
   ending in `-v1` is already converted to today's format and ready to import. It
   carries no photos, and there are none to download.
3. See in the dashboard whether the old production is paused or gone. It counts
   against the two active projects of the Free plan. Its backup of 13 December
   holds one account and no gardens.
4. A garden recorded on the local stack exists only there, and step 3.1 below
   erases the local database. If there is one by then, choose **Garden
   settings → Export garden** before it and back up the whole database:
   `docker exec supabase_db_myco pg_dump -U postgres -Fc postgres > <file>`.
   Keep both files outside the repository's folder, so not in `backups/`,
   which goes with it. The backup holds no photo files; the
   garden's file does. Import the file once under another account, see that the
   copy holds everything, and delete the copy.

**2. The new repository**

1. Set the commit address on the computer to GitHub's private one, before the
   first commit.
2. Leave out the pointer to the old repository at the top of this file.
3. Make the environments and the rule of
   [GitHub setup](deployment.md#github-setup) before any key: a reviewer on
   `prod`, `prod` only from `main` and `dev` only from `dev`, and `validate` and
   `lint` required, each added by name. Turn on secret scanning and push
   protection. The names of that guide's table and `DEPLOY_DEV` come later:
   their values are those of projects that do not exist yet.

**3. The new dev project, where everything is rehearsed**

1. Only with the two files of step 1.4 in a safe place, when there is a local
   garden: this erases it. Prove that the baseline replays on a clean local stack:
   `npm run db:start && npm run db:reset`, then `node scripts/db/migrate.mjs status --strict` exits
   with 0. Import the converted catalogue locally and compare the counts, then
   import the garden's file, if there is one. The import lists three columns it skipped
   (`crop_id` and `cultivar_id` of the mulch materials, and
   `irrigation_l_m2_per_watering` of the care rows): the file is older than
   their removal, and none held a value.
2. Follow [Create a hosted project](deployment.md#create-a-hosted-project),
   with the [hosted settings](deployment.md#hosted-settings) before the first
   account. No key is carried over from an old project; the Supabase access
   token has an expiry to note, as an expired one stops a deploy. Then fill in
   the names of the [GitHub setup](deployment.md#github-setup) table for `dev`
   and set `DEPLOY_DEV` to `on`.
3. Schedule the [photo cleanup](deployment.md#photo-cleanup), look at its first
   answers and press it once by hand. Open a calendar link before and after
   **Reset link**: the old one answers 404.
4. Go through what is "Not yet proved" above, and the checks of part 5.

**4. The new production**

1. Pause or delete the old production, and create the new one in the same
   region as dev, by the same steps. The Cloudflare Worker keeps its name or
   starts again; [`wrangler.jsonc`](../wrangler.jsonc) must match it. Run
   `npm run build && npx wrangler deploy --dry-run` first.
2. Fill in the names of the GitHub setup table for `prod`, turn on
   `DEPLOY_PROD`, merge into `main` and approve the deploy. Schedule the photo
   cleanup after it, as the function must be there.
3. Turn import on, import the catalogue, compare the counts, and see that import
   turned itself off.
4. If a garden was recorded on the local stack, export it again if work was
   recorded there since, sign in with your own account and import it, after the catalogue so that every
   crop is known. Compare its calendar, history, statistics and seedbed with the
   local garden's. From then on record work only in production, share the garden
   again and make its calendar link anew: neither is in the file.
5. From then on the baseline files are frozen. Say so where the guides still
   allow editing them ("Migrations" in `docs/deployment.md`, "Changing the
   schema" in `docs/database.md`), and take out what only the switch needed:
   in `docs/deployment.md`, "Switching from Workers Builds, once", the run
   "from before these variables" in "Continuous deployment",
   "when the new production is" and "Once the new production has applied the
   baseline" in "GitHub setup", and "apart from the one-time load" in
   "Catalogue transfer"; here, this checklist, "Not yet proved on hosted
   services" once proved, and the decisions above that speak of the old
   production and the old repository.
6. Export the catalogue from the new production and keep that file as the
   backup.

**5. Green before people use it**

- On a clean clone: `npm ci && npm test && npm run typecheck && npm run lint &&
  npm run format:check && npm run build`.
- A pull request passes `validate` and `lint`, a push to `dev` deploys, and a
  merge into `main` deploys after the approval.
- `node scripts/db/migrate.mjs status --strict` exits with 0 against each
  project.
- `curl -I` on the app shows the
  [security headers](deployment.md#security-headers).
- A sign-up and a new password of 6 characters are refused. A person added with
  `npm run account` must choose a password; a reset and a change of password end
  the other sessions.
- `npm run test:browser` and the
  [release smoke checks](deployment.md#release-smoke-checks) pass, on a computer
  and on a phone.
- **Catalogue → Data** offers export only in production.
