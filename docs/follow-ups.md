# Follow-ups

What is still open in Myco, and the steps that bring it online: first dev, then
production. Remove an item when it is done or decided.

## Decisions that stand

- **Invite-only.** Sign-up is off, the owner makes and resets the accounts, and
  the app sends no email. No paid service. What opening sign-up would need
  stays out ([below](#before-sign-up-is-opened)).
- **The app is served at the free workers.dev address**, with no domain of its
  own.
- **Dev and production start from two files of the local stack:** its
  catalogue and its garden, each exported in the app by the code that is
  deployed, and [imported there](saved-gardens.md#moving-a-garden). The local
  database holds the real garden until production does: what is recorded on dev
  is only a trial.
- **No new feature before production**, since 29 December.
- **A garden's file is format 2, and only that format is read.** A file
  exported before the evening of 29 December 2026 is refused: export the garden
  again. A catalogue's file from before that evening is still read, and gives
  every mulch the look **Other** and no family its green manure note: export
  the catalogue again too.
- **The baseline files of the database are frozen from the first deploy to
  dev.** Every later change is a new file.
- **Work reaches `dev` and `main` by pull request**, dependency updates too, and
  each branch deploys a whole copy of Myco of its own.
- **Advice is read and worked out only while it is on the screen**, and photos
  are kept only while the app is open.
- **An area keeps its saved name**, and a first composter reading of 0 % can be
  saved.
- **A bed may lose its plan:** Undo of its first plan and copies of older
  layouts need it, so no database rule refuses it.
- **A text a person changed is theirs:** a title or a line of work typed by
  hand is saved as typed and no longer follows the number of its area.

## Open points in the app

No fault is known and open.

**On a real phone.** Nobody has looked at these yet, and no test can. On an
iPhone, in Safari, signed in to dev:

1. In a garden, **Add note → Take photo**: the camera opens, the photo is
   shown in the note and is still there after a reload.
2. Open a bed from the recap, then swipe from the left edge: the app goes back
   to the recap and does not leave the garden.
3. In **View bed map**, hold a finger on a tool beside the drawing: no text is
   selected and no menu of the system opens over the drawing.
4. In a draft, open **Plan draft** and a bed's group: the month of a row
   reaches both sides of the group and every day can be tapped.
5. With VoiceOver on: a drawing is read as one element with its description
   (a swipe does not reach the beds, by design); a question is read with its
   title when it opens; "Note saved" is spoken; the lines inside a folded
   summary of the planner are read only once it is open.
6. Add Myco to the Home Screen and open it from there, where the browser's
   bars are gone: sign in, open a garden and go back, **Garden settings →
   Export garden** (the file reaches Files), and **Take photo** again.
7. The same six on an Android phone in Chrome, with TalkBack for step 5.

**On a phone, by choice:** the whole day of the calendar, with the work chosen
below it, stays on the computer, and the tools beside a drawing stay one
column, with an arrow where it goes on.

**For the owner to read.** Contents and words written since 27 December that
nobody but their writer has read:

- The care rules of the five trial crops, the mulch advice of the catalogue and
  the new advice for a season (**Advice**).
- Italian texts of 29 December: the three lines about import on **Catalogue →
  Data**; six paragraphs of Help, one of them on turns in **Actual state**;
  **Look** of a mulch with its hint and its nine values; the family's note on
  its green manure with its hint; "the garden could not be loaded by this
  date" in **Actual state**; why a bed cannot be renamed while its garden
  loads or failed to; the confirmation of one activity recorded as done; the
  problems now said under their fields; and lists, which read "aree 1 e 3" and
  "a, b e c".

## Left by the review of 29 December

The review read everything written since 23 December. Its faults, the
database, the phone, the guides and the rules of the code style it found
broken are done, and `tests/architecture` now holds the rules that had no
check: one list formatter, sets of values as lists, no comparison of JSON
texts in `src/domain`. These stay, none of them a fault a person meets.

**In the database**, for the next migration that touches them:

- `private.area_numbers` (`202612130020_area_numbers.sql`) can answer a list
  like "1, 1–2" for work whose area is gone from the drawing. The stand-in of
  the UI tests, `keptNumbers`, does not follow the same rule.
- In the real garden, 23 lines of shared work that name one area and 7 records
  that complete no activity hold their area number as text, as before
  29 December: nothing renumbers them.

**In the app:**

- Composter readings and the calendar subscription save beside the
  workspace's one save, and `useComposterReadings` marks only the day shown.
- **Actual state** numbers the plants of an area in turns over its whole
  layout, a draft only over the plants that stand. The preview of a garden
  shows turns only when its drafts are the ones loaded.
- When the latest record cannot be read on the first load, the banner and the
  scene both offer **Reload**.
- The line that says a resize was refused is a plain paragraph with a role,
  not a part of the kit (`GardenEditorCanvas.tsx`).
- **Add area** pressed while the catalogue still loads makes no area and says
  "Loading planting references…", and that line stays until the next action
  (`useAreaChanges.ts`).
- The check against comparing JSON texts covers `src/domain` only;
  `suggestionEngine.ts` and `areaChanges.ts` keep a plan's key as text, by
  choice and with a comment.
- Sets of values the check does not see: plain arrays
  (`catalogueRepository.ts` beside `catalogue.ts`), two values of a larger set
  (`PlantDetailLinks.tsx`, `AreaPlanCanvas.tsx`), a list beside guards that
  compare value by value (`recordedSeedbed.ts`), `CropMethod` written as a
  type first, and `careOrigins` and `plantEntryKinds`, which hold the same
  values.

**Tests:**

- About one test name in eight joins two things with ", and" (563 of 4,237),
  and 67 tests from before 23 December hold more than 12 assertions.
- The helpers that find the rows of a plan (`tests/support/ui/workspace.mjs`)
  know their English words only, so a test of the plan in Italian finds its
  rows by hand.
- Nothing holds that a UI test file has a phone test or one in Italian.
- `tap` and `chosen` are written alike in four tests of several areas
  (`shared-clearing`, `shared-mulch`, `shared-turns`,
  `spent-plants-in-draft`).
- Two class names are still read in `tests/ui/garden-workspace/phone.test.mjs`,
  each with its reason beside it: the scrolling part of a phone page has no
  role or name of its own.

## Before sign-up is opened

Not needed while Myco is invite-only, and left out by choice. Today anyone with an account can put a garden into another person's
list; `share_garden` tells its caller whether an address has an account, with
no limit on how often it is asked; and nothing counts the photos of a person
(10 MiB each, in the 1 GB that dev and production share on the Free plan).
Before sign-up is opened: an invitation that the other person accepts, the same
answer for a known and an unknown address, a limit on shares in an hour and on
each person's photos, and a service that delivers email. Size: L.

## Looked at, and left

So that nobody measures them again without a reason. The figures are from
23 December 2026, in Chromium, with the real catalogue, 60 records and 13 beds.

| What | Why it stays | Look again when |
| --- | --- | --- |
| The app downloads as one file, 2,481 kB (575 kB compressed) | Loading the catalogue pages and Help on demand saves about 11% once, and a page left open over a deploy could then fail to load a part | People open it on slow connections |
| Measurements and the canvas scene are worked out on every render | About 1 ms | A bed of thousands of plants feels slow |
| The beds are drawn again at the start and end of a pan | No slow frame; 50 ms at worst on a processor four times slower | A garden has many more beds |
| The mulch canvas is painted again on every frame of a pan | True in the code, not measured | Panning a bed with mulch feels slow |
| A record that another member corrected is seen when its new version shows in the calendar, and the whole history is read again then | It is read only while Advice or a plan with base dressings is open | A garden has hundreds of records |
| Seasonal guidance slows down with the size of the catalogue | 2 to 11 ms with the 192 entries of today | The catalogue passes about 900 entries |
| `noUncheckedIndexedAccess` is off | It finds 173 places, and the 14 read at random were all safe | A fault comes from an index past the end |
| The tests run on Postgres 18 (PGlite) and production on 17 | The one difference that hid a fault, the role a trigger runs as, has a test of its own | Supabase moves to a newer Postgres |
| The whole suite runs every time, about 50 s here for 4,400 tests | A typical change still needs about 38% of it, and a list of tests built from imports misses the files read as text | A half of it takes more than 3 to 5 minutes in CI |
| Three small packages below the functions' `supabase-js` can move within a minor version | A deploy reads no lock file ([Edge Function dependencies](deployment.md#edge-function-dependencies)) | The command line tool uploads one |

## Not yet proved on hosted services

The local stack and the tests cannot show these. Dev proves them before
production is made.

- The whole deploy job, with real secrets, and that a pull request's checks are
  shorter in halves (3 min 45 s to 4 min 25 s before).
- The two Edge Functions on a hosted project: that they answer without a
  session, as `supabase/config.jsonc` says, and that `calendar-sync` answers a
  browser's permission request once every two hours.
- The import of a garden's file: that a hosted project takes one as large as the
  real garden's, photos included, and how long it needs. Import it on dev before
  production, and delete that copy afterwards.
- The release smoke checks by hand, on a computer and on a phone.
- Installing Myco on an Android phone, which offers it only from an `https`
  address: the icon, cropped to the phone's shape, and the app opened from it.
- The first monthly pull request of Dependabot.

## Going online

The order of the steps. Each hosted project has an approval of its own.

**1. Dev, where everything is rehearsed**

1. Make the Supabase project by [Create a hosted
   project](deployment.md#create-a-hosted-project), with the [hosted
   settings](deployment.md#hosted-settings) before the first account.
2. Make the GitHub environments of [GitHub setup](deployment.md#github-setup)
   before any key: a reviewer on `prod`, `prod` only from `main` and `dev` only
   from `dev`. Turn on secret scanning and push protection. Fill in the names of
   that guide's table for `dev`.
3. Push the first commit to `main`, set `DEPLOY_DEV` to `on`, then push `dev`.
   Only then add the rule that asks for a pull request, `validate` and `lint`: it
   would refuse these two pushes.
4. Import the catalogue's file, then the garden's, and compare what the app says
   it holds with each file's summary. The care rules come with the catalogue's
   file: `scripts/data/load-care-rules.mjs` is not run, as it would put back the
   rules reviewed since.
5. Schedule the [photo cleanup](deployment.md#photo-cleanup), look at its first
   answers and press it once by hand. Open a calendar link before and after
   **Reset link**: the old one answers 404.
6. Go through what is "Not yet proved" above, the seven steps
   [on a real phone](#open-points-in-the-app), and the checks of part 3.

**2. Production**

1. Make its Supabase project in the same region as dev, by the same steps, with
   keys and tokens of its own. The Free plan allows two active projects: any
   older one must be paused or deleted.
2. Fill in the names of the GitHub setup table for `prod`, turn on
   `DEPLOY_PROD`, merge `dev` into `main` and approve the deploy. Schedule the
   photo cleanup after it, as the function must be there.
3. Export the catalogue and the garden from the local stack again, with the code
   that is deployed, and back up the whole local database:
   `docker exec supabase_db_myco pg_dump -U postgres -Fc postgres > <file>`.
   Keep the three files outside the repository's folder. The backup holds no
   photo files; the garden's file does.
4. Turn import on, import the catalogue's file, compare the counts, and see that
   import turned itself off.
5. Sign in with your own account and import the garden's file, after the
   catalogue so that every crop is known. Compare its calendar, its beds in
   **Actual state** with their summaries, its statistics and its seedbed with
   the local garden's. From then on record work only in production, share the
   garden again and make its calendar link anew: neither is in the file. Delete
   the copy on dev, and its calendar from the calendar apps.
6. Export the catalogue from production and keep that file as the backup. Then
   take out of the guides what only this needed: "apart from the one-time load"
   in "Catalogue transfer" of `docs/deployment.md`; here, this list and "Not yet
   proved on hosted services" once proved.

**3. Green before people use it**

- On a clean clone: `npm ci && npm test && npm run typecheck && npm run lint &&
  npm run format:check && npm run build`.
- A pull request passes `validate` and `lint`, a merge into `dev` deploys, and a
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
