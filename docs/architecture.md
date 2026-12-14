# Architecture and handoff

The garden has three independent kinds of state. **Drafts** are editable
arrangements, **scheduled activities** are reviewed changes frozen against a
draft revision, and **records** store the actual arrangement of the garden
after work on specific dates. Keep these boundaries when changing persistence
or navigation. [Database](database.md) lists the tables and functions behind
each kind.

## Follow the code

Paths below are relative to the repository root.

| Area | Start with | Follow the data |
| --- | --- | --- |
| Startup and account | `src/main.tsx`, `src/app/App.tsx` | `features/account` gates the workspace. `shared/supabase/client.ts` creates the authenticated client. |
| Garden selection and navigation | `app/shell/GardensWorkspace.tsx`, `features/gardens/useGardens.ts` | The workspace holds the active garden and navigation trail. `shared/navigation` provides the menu and contextual Back behavior. |
| Garden workspace | `features/garden-workspace/GardenTimelinePage.tsx` | The page switches between Actual state and Drafts and owns their shared state. `WorkspaceHeader.tsx` is the header of every garden screen. `PhoneGardenWorkspace.tsx` provides Recap, Activities and Notes. |
| Actual state | `features/actual-state/GardenInspectionPage.tsx` | It displays recorded or frozen snapshots. `historyRepository.ts` reads and corrects records, and `timelineRepository.ts` calls the draft and activity RPCs. |
| Drafts | `features/drafts/GardenDraftPage.tsx` | It manages the picker and the editable layout of a named draft. |
| Layout editing | `features/layout-editor/garden/GardenPage.tsx`, `features/layout-editor/bed/BedPage.tsx` | `useGardenLayout.ts` and `useBedEditor.ts` coordinate edits. `domain/layout` holds the geometry and model rules of beds, areas, planting and mulch. `layout-editor/camera` holds view transforms. |
| Work planning | `features/planning/DraftActivityPlanner.tsx` | The planner reads the review of a draft; `ReviewSchedule.tsx` holds the state of its plan; its cards (`TransplantCard.tsx`, `SowingCard.tsx`, `PlanItemCard.tsx`, `DraftRow.tsx` and their parts) read it through `plannerContext.ts`. `domain/activities/draftActivityPlan.ts` and `draftPlanStorage.ts` manage unscheduled rows; `plannerRows.ts`, `planCards.ts`, `planPositions.ts` and `planTransplants.ts` derive what the cards show. `domain/activities/preparationAmendments.ts` derives preparation suggestions. `features/calendar` builds the full work and harvest views from `domain/calendar`. |
| Plant outcomes | `features/actual-state/TimelinePreview.tsx`, `PlantOutcomeActions.tsx` | `domain/records/plantOutcomes.ts` resolves occupied positions and aggregates dated statistics. `record_garden_plant_outcome` validates the current scene and records the outcome. |
| Seedbed and advice | `features/seedbed/SeedbedPage.tsx`, `RecordedSeedbedView.tsx`, `features/advice` | `domain/seedbed` links destinations and records quantities. `domain/advice` computes contextual advice using catalogue, location, date and history. |
| Catalogue | `features/catalogue/CataloguePage.tsx` | One folder for each part: `plants`, `reference`, `seed-mixtures`, `mulch-materials`, `products` and `transfer`; their types and rules are in `domain/catalogue`. `localization` and `photos` layer on translated content and photos. |
| Observations | `features/notes/GardenNotes.tsx`, `features/composters/ComposterDetails.tsx` | Notes and fill readings use their own repositories. `shared/photos` handles browser image preparation and display. |
| UI conventions | `src/app/styles.css`, `src/shared/ui` | Shared controls and panels, keyboard utilities, English/Italian interface strings, theme and canvas palettes. The in-app Help content lives in `features/guide`. |

Paths in the table that start with `app`, `features`, `domain` or `shared` are under `src/`. Navigation is React
state within the workspace. It keeps draft editors mounted while inspecting
actual state or visiting other workspace screens. Hidden or inactive editors
must release shortcut handling and avoid competing for focus or field IDs.

### Layers

`src` has four layers, and a layer imports only from the layers below it:

1. `app`: the composition root. `App.tsx` chooses the screen for the session,
   and `shell/WorkspaceShell.tsx` wires features into shared slots.
2. `features`: screens, hooks and repositories, one folder for each area of
   the app: `account`, `gardens`, `garden-workspace`, `actual-state`, `drafts`,
   `layout-editor`, `planning`, `seedbed`, `composters`, `notes`, `calendar`,
   `advice`, `catalogue` and `guide`. A feature never imports `app`.
3. `domain`: what Myco saves and the rules about it, in plain TypeScript:
   types, geometry in centimetres, validation and derived values. No React, no
   canvas, no backend, so it would survive a rewrite of the screens. Its folders
   follow the database migrations: `layout` (the garden document: beds, areas,
   planting, mulch, ground work, composters), `catalogue`, `records`,
   `activities`, `seedbed`, `notes`, `gardens`, `calendar` and `advice`.
4. `shared`: the UI kit, hooks, navigation, messages, theme, error type and
   backend client. It imports no feature and no domain file.

View helpers stay with their feature even when they are plain TypeScript:
viewport and camera maths, keyboard handling, palette colours, browser storage.

`tests/architecture/layers.test.mjs` fails on an import that points upward and
on a component or a React, canvas or backend import inside `domain`. It also
holds the list of which feature area imports which. A new pair fails the test
until it is added with a reason, and a pair that disappears must be deleted, so
the list only shrinks. Nine areas still import each other in a circle, because
a screen of one shows parts of another; the test names them and
[follow-ups](follow-ups.md) says what would untie them.
When shared code has to show something a feature owns, the app passes it in.
The workspace menu is the example: every screen header draws it, so it lives in
`shared/navigation`, and `WorkspaceShell` supplies the Account and Help
screens it opens through `WorkspacePanelsScope`. A screen mounted outside the
shell has a menu without those two entries, so UI tests mount through
`tests/support/shell.mjs`.

An import inside a folder is relative (`./bed`). An import that leaves its
folder names the place from `src`: `@/domain/layout/garden`. Lint refuses
`../` in `src`, so moving a folder changes a path prefix and nothing else. The
`@/` alias is declared in `tsconfig.app.json`, `vite.config.ts` and
`tests/support/loader.mjs`; keep the three in step.

## Persistence and state ownership

| Data | Authority and lifecycle |
| --- | --- |
| Garden identity and access | `gardens` holds name, location, owner, initial dimensions and version. It stores no layout. `garden_members` grants editor access. Layout changes go through `garden_drafts`. |
| Editable layout | `garden_drafts` stores a versioned JSON document with dimensions, beds, areas, mulch, ground work and draft seedbed data. `save_garden_draft` writes it. New drafts can start from recorded state. |
| Crop ideas | `useBedSuggestions` loads reference data and recorded history. `suggest` evaluates the current draft and advice date in the browser. The ranked shortlist, reasons and advice date are temporary. Applying a suggestion uses the normal draft save path. |
| Scheduling review | `review_garden_draft` compares the saved draft revision with recorded state. The browser builds proposals and timing guidance from that review. Saved unscheduled dates, instructions and planner rows use browser local storage scoped to user, garden and draft. Scheduling persists the reviewed activities and frozen arrangement. Unplanning can return work to the local review. |
| Scheduled and recorded work | Planned activities and their frozen snapshots live in `garden_activities`. Completion and direct recording create records through transactional RPCs. `garden_records` stores dated scenes, including bed-scoped records. A scene is the whole garden document a record holds. Inspection uses the effective scene at the selected date. |
| Plant outcomes | `garden_records.plant_outcome` holds the occurrence date and crop-grouped positions, counts and optional weights. Removal snapshots apply at the current layout date. Activity lists use the occurrence date. Statistics combine active outcome records, completed transplants and seedbed events. |
| Seedbed | Draft demand is derived from linked areas plus manual sowing. Actual balances follow dated sowing, transplant, loss and discard events. Completion of a transplant records both the garden change and seedbed deductions. |
| Calendar views and sync | Work reads saved activities and records. Harvest hints are calculated from snapshots and catalogue windows. `garden_calendar_subscriptions` stores the owner’s filters and subscription identity. The Edge Function generates the feed when requested. |
| Catalogue and locale | The server stores canonical entries, language-specific translations and photo attachments. Saved plans contain canonical snapshots with stable IDs and measurements. Interface locale is user Auth metadata, exposed to the app as `AppUser.language`; theme is per device. |
| Observations | Garden Notes and composter fill readings are persisted independently of plan edits. Note photos use the private `garden-note-images` bucket. Catalogue photos use the private `catalogue-images` bucket. Both use the same cleanup job. |
| Editor presentation | Camera, selection, clipboard, invalid form text and bounded Undo/Redo are editor state. Valid geometry changes and Undo/Redo travel through normal autosave. Camera changes never write layout data. |

For the actions that trigger each save, see
[What Myco calculates and saves](data-lifecycle.md).

## Backend boundary

Supabase is confined to a known set of files, so a provider change rewrites
those and nothing else:

- **Repositories.** Every `*Repository.ts` file takes and returns Myco types,
  such as `SavedGarden` or `CatalogueExport`, and is the only place that builds
  queries, calls RPCs, Storage or Edge Functions. Their exported signatures are
  the contract: a rewrite for another provider must keep them, and the type
  checker enforces that on every caller. Repositories have no separate
  interfaces because most behaviour lives in the database. The PGlite tests
  check that behaviour against the real SQL.
- **`src/shared/supabase/`** holds the client.
- **Auth** has an explicit interface, `AuthPort` in
  `features/account/authPort.ts`, with Myco's `AppUser` (`id`, `email`, `language`,
  `mustChangePassword`;
  declared in `shared/account/appUser.ts` so every layer can name it)
  and `AppSession`. The UI never sees the provider's user type. `supabaseAuth`
  in `authRepository.ts` implements it, and `AuthServiceProvider` lets tests or
  another provider supply a different one. Changing only the auth provider means
  writing a new `AuthPort`.

`tests/architecture/backend-boundary.test.mjs` fails when any other file
imports `@supabase/*` or the client. Outside the frontend, a provider change also
touches the SQL contract in `db/platform/postgres.sql` (`auth.uid()`,
`auth.users`, `storage.*`, roles) and the Edge Function entry points
`supabase/functions/*/index.ts`. Their logic, such as `ical.ts` and `token.ts`,
is already provider-free.

## Invariants when making changes

- Work in centimetres through model and persistence code. Convert to pixels at
  the canvas boundary. Keep 5 cm alignment, containment, no-overlap checks,
  per-edge clearances and valid crop/row capacity across move, resize, split,
  copy and save. Update client and PostgreSQL validation together when changing a
  saved format. Saved layouts use `areaPlan` version 6 only, so a format change
  must keep stored drafts and records valid.
- Give a number with a meaning one name, with its unit, in the module of what it
  describes: the grid is `GRID_SIZE_CM` in `domain/layout/garden.ts`, beside the
  helpers that round to it, and day text is handled in `domain/calendar/days.ts`.
  In `src/domain` the linter refuses any other number than 0, 1, -1 and 2; a
  table of data states why its entries are exempt. A layout number used once in
  a component may stay inline. Limits the database also enforces are listed in
  [Limits](database.md#limits).
- Treat domain data as read-only and change it by building a new value, so the
  screen, the Undo history and a pending save can hold the same garden safely.
  Every field of an exported type in `src/domain` is `readonly` and every list
  is a `readonly` array (`tests/architecture/read-only.test.mjs`); the compiler
  then refuses a write anywhere in the app. A function that only reads a list
  takes it as `readonly Type[]`. A function that fills a value in step by step
  holds its own working copy as `Mutable<Type>` from `shared/types/mutable.ts`.
- Do not read or write `ref.current` while a component renders: React may
  render without committing, and what is on screen would not follow the
  ref. What the screen shows is state. A callback that outlives its render
  (a listener, a registered action, a cleanup) reads the latest value
  through `useLatest` (`shared/hooks/useLatest.ts`), which writes the ref
  in a layout effect. The linter refuses the rest (`react/refs`); it says
  nothing about a component it cannot analyse, so
  `tests/architecture/render-refs.test.mjs` checks the writes on its own.
- Give every item of a drawn list a key that belongs to the item: its id,
  or its text through `keyedByText` (`shared/ui/listKeys.ts`) when it has
  none. The position in the list is not a key. One exception is written
  where it applies: rows that are edited in place, have no identity and
  whose fields are all controlled keep their position, so the focus stays
  on the same control when a row is removed. The linter refuses the rest
  (`react/no-array-index-key`).
- Do not use an effect to make state follow a prop or other state: the
  screen would show one render with the old state first. Work the value
  out while rendering when that is possible. When state has to be put
  back because something else changed (a form that follows the saved
  size, a selection that belongs to one bed), ask `useChanged`
  (`shared/hooks/useChanged.ts`) while rendering and set the component's
  own state in answer; React applies it before anything is shown. An
  effect is for what lies outside React: the page, a listener, storage,
  the network. The linter counts the effects that set state as they start
  (`react/set-state-in-effect`), and the count may only go down.
- Name a flag where it is passed. A call with several arguments does not pass a
  bare `true` or `false`: the function takes an options object
  (`refresh({ inspectCurrentLayout: true })`), or there are two functions with
  two names. A flag passed alone (`setOpen(true)`) and the value of a setter
  that names its target (`onSetClosed(draft, true)`) are already named by the
  function (`tests/architecture/named-flags.test.mjs`).
- Write the return type of every exported function and hook, so what a caller
  gets is read from the first line and a change to it shows in review. Give a
  return type that does not fit on that line a name beside the function
  (`RowLayout`, `BedEditor`) and use that name elsewhere, not
  `ReturnType<typeof …>`. Components are exempt. The linter checks logic
  files; `tests/architecture/return-types.test.mjs` checks hooks and helpers
  that share a file with a component.
- Start every logic file with a header: `//` lines that say what the module
  owns and its main rule, and `See docs/x.md` where a doc covers it. Logic
  files are the `.ts` files of `src`, the Edge Functions and the scripts. A
  component has no header. Below the header, comment only what the name and
  the types cannot carry: a rule, a reason, a unit, a side effect, an error
  the caller must handle. Write one `/** sentence */` on an export and `//`
  inside a function. In `src/shared/ui`, a prop whose effect its name does
  not show has such a sentence. Mark code kept only for compatibility
  `@deprecated reason. Remove when condition.` and name its file in
  [Follow-ups](follow-ups.md)
  (`tests/architecture/documentation.test.mjs`).
- Keep catalogues separate from garden ownership. Owners and added editors can
  work in a shared garden. Owners control membership and deletion. Catalogue
  writes require separate administrator rights. Preserve RLS and RPC checks
  alongside UI gating.
- Use the existing save queue, expected revisions and request identities.
  Serialize writes and preserve recoverable edits after failure. Conflicts
  require reload/review. Use the latest saved revision before scheduling or
  recording. Garden metadata and draft versions protect different writes.
- Completing scheduled work uses its frozen change and applicable recorded scene.
  Keep the frozen scope stable through later draft edits. Corrections target one
  record and retain a recovery copy. Plant outcomes validate against the current
  layout revision and retain the occurrence date separately from the snapshot date.
- Use stable catalogue and geometry identifiers, including in mixed patterns and
  when a catalogue row is removed. Apply translations at display time.
  A locale change should preserve current fields, selection and Undo.
- Treat draft corrections, pending form fields and committed operations as
  separate states. Check Save/Discard/Stay, focus return and failure recovery
  when changing navigation, including on phone-width layouts.

## Verify changes

Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm run build` from the repository root.
`npm run format` applies the one code format; the pre-commit hook and format on save do the same.

Tests are grouped by what they need to run, then by app area:

| Folder | Holds | Run alone with |
| --- | --- | --- |
| `tests/unit/` | pure functions, nothing but Node | `npm run test:unit` |
| `tests/ui/` | React components and hooks in jsdom, repositories replaced by stand-ins | `npm run test:ui` |
| `tests/repository/` | repositories against a Supabase client with mocked HTTP | `npm run test:repository` |
| `tests/database/` | migrations, row security and RPCs in PGlite, one folder per migration | `npm run test:database` |
| `tests/architecture/` | static rules about the code and the tests | `npm run test:architecture` |

`tests/architecture/test-layout.test.mjs` fails when a test file sits outside
these folders or uses another category's harness. To run one file, use
`node --test tests/database/activities/draft-activity-planner.test.mjs`.
What the tests share lives in `tests/support/`:

- `loader.mjs` builds a piece of the app with Vite and imports it; every test
  that needs app code goes through it. Built code never gets the real Supabase
  client: the loader swaps in a stand-in, found by the file an import leads to,
  so it holds wherever a module is moved.
- `editor.mjs` loads the garden workspace with stand-ins for its repositories.
- `shell.mjs` mounts a screen inside the app shell, as the app does.
- `ui/` holds what the UI tests of one screen share: the jsdom page, the screen
  built with its stand-ins, and the helpers that drive it. `workspace.mjs` serves
  the garden workspace tests and `layout-editor.mjs` the layout editor tests, in
  whichever area folder a test sits. A helper only one test file uses stays in
  that file.
- `database.mjs` builds a database from the platform contract and every
  migration.
- `fixtures/` holds the beds, plans, catalogue and repository stand-ins used by
  more than one area.
- `modules/` lists the app modules that tests of more than one category load
  together.
- `plan-corpus/` holds the plan corpus and its recorded results; see
  [Planting](planting.md).

TypeScript and bundling are separate checks from the tests.

For interaction changes, exercise a desktop and narrow browser view with an
isolated garden. Follow Drafts → bed → area → Actual state → Drafts, including
an unfinished field, Undo, and a failed save or conflict. For schema changes,
exercise a fresh migration chain and representative saved documents. Use
the local Supabase stack (`npm run db:start`), then `myco-dev`, to verify Auth,
roles, Storage and RPCs where those services are affected. Migrations may only
depend on the portable contract in `db/platform/postgres.sql`; CI checks this
against plain Postgres. See [deployment](deployment.md) for release smoke checks.

## Carrying work to another harness

A clean clone contains the app, migrations, tests and these guides. Migrations
leave the catalogue empty. Its content is imported from a production export,
as described in [catalogue transfer](deployment.md#catalogue-transfer).
Use `.env.example` to recreate browser configuration for the appropriate
project, and `npm run db:status` with that project's `MYCO_DATABASE_URL` and
`MYCO_PLATFORM` to confirm its migration state.

See [local development](deployment.md#local-development) for isolated testing and the [UI/UX archive](ui-ux-review.md) for historical
design and browser checks.
