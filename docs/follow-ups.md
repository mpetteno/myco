# Follow-ups

What remains before Myco starts fresh with a new repository, database and
deployment: every known bug, loose end and planned rework, in the order to do
it. Working from the top ends in a codebase with no known bug, built from deep
modules (a small interface that hides a lot of logic), and ready for the
switch. Remove an item when it is done or decided.

The list comes from the review of 14 December 2026, which checked the whole
codebase on the branch `refactor/17b-docs-refresh` (commit `018924f`), and
from the earlier items of this file, each checked again and placed in its
stage. Each item says what is wrong, where to look (`path:line` from the
repository root, true at that commit), what to do, for a bug the test that
should fail first, and its size: **S** under an hour, **M** up to a day, **L**
several days. An item that ends with "(Default: the review's
recommendation.)" takes a choice nobody has confirmed yet; say so if you want
the other one.

## Decisions taken

These were settled on 14 and 15 December 2026, and the stages below follow
them.

- The five screens that hand one wide value to all their parts are rebuilt
  before the fresh start: the garden workspace, the plan of a draft, Actual
  state, the garden editor and the bed editor. Each gets a reducer with named
  actions, and each part takes only what it reads.
- Data from the database is read through TanStack Query. The autosave of the
  open garden keeps its own queue (`GardenSaveQueue`). On window focus only
  garden data reloads, and only when it is out of date; catalogue data never
  does. Old data stays on screen while it reloads, and a hidden screen does
  not reload.
- A save conflict locks the editor until the person reloads; the camera still
  works.
- Code the app cannot reach is deleted, in the client and in SQL.
- The new deployment is invite-only: sign-up is off, and people get password
  reset and change and a way to leave a shared garden. What open sign-up
  would need is listed for later.
- The style rules that pushed the code toward shallow modules change: a part
  takes only what it reads, a context offers narrow readers, no hook hands
  out its setters, and a test finds files nothing imports. The type folders
  and the size limits stay. How state is shared is in
  [Code style](code-style.md#state).
- The garden, the page and the draft go into the URL through one small
  navigation module, with no router package.
- The unscheduled rows of a plan move from the browser into the database,
  with the draft.
- The record, draft and activity data code moves to a new feature area,
  `records`; no new layer.
- The React Compiler is turned on before the fresh start, together with the
  test loader.
- Database changes are edits of the 16 baseline files in place, because no
  production database runs on them; every database is created again from
  them.
- The GitHub repository is public.
- A first composter reading of 0 % can be saved. An area keeps its saved
  name. The four catalogue tables still on the shared reference editor stay
  there.
- A bug fix is two commits: the failing test, marked `todo`, then the fix.
- Running only the tests a change affects is not worth it now: a typical
  change still needs about 38% of the suite. Look again when the suite takes
  more than about 30 s locally or 3 to 5 minutes in CI.

## Stage 1. The safety net

Done on the branch `stage/1-safety-net`: each test checks what its name says, the rules that protect other people's data turn red when broken, every known bug found so far is in the suite as a failing `todo` test (a `test.fail` in the browser smoke tests), each database test runs alone and in any order, and the database tests copy one prepared database. What is left:

- **Risky paths that still have no test.** Each needs a screen state or a stand-in switch that Stage 1 did not build:

  | Area | Untested path |
  | --- | --- |
  | Catalogue | product conflicts, of a save and of an archive (`src/features/catalogue/products/hooks/useGroundEntryForm.ts:104`); part 6zg tested the archive itself |
  | Bed editor | reuse of the mulch surface (`tests/support/editor.mjs:65`); the harness's real-canvas option (`editorFixturePlugin(true)`, `tests/support/editor.mjs:49`) still has no caller |
  | Shell | the camera (`src/shared/photos/PhotoCamera.tsx`) |

  Action: write each when its code is next changed, at the latest with the Stage 6 rebuild of its screen. Size: M.
- **Seven test-only attributes are left in production markup.** The class checks and the seven attributes the review named are gone; these were outside that list and each needs more than a label: `data-notes-page` (20 uses), `data-garden-page` (the `selectedPage` helper in `tests/support/ui/workspace.mjs`), `data-canvas-sidebar`, `data-canvas-side`, `data-timeline-form`, `data-editor-mode`, `data-dialog-header`. Two class lookups stay on purpose: the `hidden` checks of the bed and inspection panels, and `.phone-page-scroll` in `tests/ui/garden-workspace/phone.test.mjs`, since no role names a scroll container. Action: replace each attribute with a labelled region when its screen is next changed. Size: S.
- **Optional: a CI step that shows a fix's test failed first.** Run a pull request's changed tests against the base branch and expect at least one failure when `src/` or `db/` changed (about half a day, 1-2 CI minutes a run). Size: S.

### Speed of the suite

- **CI runs fewer test files at once than it could.** `npm test` sets no concurrency, and Node 26 then runs one file fewer than the number of cores (minimum one). A test process already uses about 1.7 cores, so raising concurrency gains little. Where: `.github/workflows/deploy.yml:21` and `:31`, `package.json:20`. The CI log confirmed 4 cores on 15 December, so `npm test` runs three files at a time there (about 17 s on this machine with four). Action: in one pull request, add `--test-concurrency=4` to the CI test step and compare its time with the run before; keep it only if the step gets faster, then drop the `nproc` line from the workflow. Size: S.
- **Each UI test file builds the app code for itself: leave it for now.** Twenty-nine files share the three harnesses in `tests/support/ui/`, and each builds its bundle through `tests/support/loader.mjs`. Measured on 14 December: the Vite build costs about 0.35 to 0.39 s of processor time for an editor-harness file (0.13 s for the catalogue page), and the whole set-up before the first test about 0.7 s. A shared build would save about 9 to 10 processor-seconds a run (about 7%). One was tried and dropped, because it reused a build that was out of date: after a file changed while it was being built, after a reinstall that left `package-lock.json` as it was, and after a change to `package.json`; its clean-up could also delete a folder another test file was using. A shared build would have to be rebuilt when the code Vite read, the installed packages (`node_modules/.package-lock.json`) or `package.json` change, and written and cleaned up safely between test files. Action: none now; look again with the selection question below. Size: M if ever done.
- **Running only the tests a change affects: not now.** It was measured: the median source file is loaded by 33% of the test files (38% of processor time), because 28 UI test files build the whole garden workspace (725 of 820 source files). A typical change still selects about 38% (a planner domain file 39%, a component 38%, a hook 38%, a core layout file 59%, a message file 63%), which saves 4 to 6 s of 11.4 s locally. A map built from imports, whether from Vite's graph, Vitest's related mode or a record kept by the loader, cannot see `readFileSync`, `readdir`, template-built paths or folder walks: it would skip the contrast test on a `styles.css` change and select nothing for `index.html`. Where: `tests/support/editor-modules.ts:26`, `tests/support/catalogue-page-modules.ts:2`, `package.json:22` and `:24`, `tests/ui/shared/theme.test.mjs:139`, `tests/support/plan-corpus/plan-corpus-records.mjs:11`, `tests/architecture/layers.test.mjs:96`. Action: run the full suite before pushing; while editing, run a category (`npm run test:<category>`), a single file, or an area glob such as `node --test "tests/*/planning/*.test.mjs"`. Look at selection again only when the full suite (1,150 tests in about 15 s on 15 December) takes more than about 30 s locally or the CI test step more than 3 to 5 minutes. A selection is only worth it when a typical change selects under about 25% of the suite, which needs UI tests that each load only part of the app; at today's growth (about 130-140 tests a week) the time limit is roughly 10 weeks away. If one is ever built, it must always run `tests/architecture`, treat `tests/support/**` and any html, css, json or sql file as "run everything", and run the full suite on `main`. Size: none now.

## Stage 2. Bugs

Done on the branch `stage/2-bugs`: every bug this section listed on 15 December was fixed from a failing test, in two commits (the test marked `{ todo: 'red: …' }`, then the fix that removes the mark). The thirteen problems the review of the stage found were fixed the same way on `stage/2-review-fixes`. Choices made on the way, which stay:

- A row area that records planted positions keeps its size when the bed is resized, as the database requires; only a row area with no plants in its layout no longer blocks a resize.
- The rule that occupied positions and waiting marks belong to the row's pattern was left to Stage 4, so both sides gained it together, which they did there.
- Repositories check their input with `validationError` (`src/shared/errors/dataError.ts`), which runs the domain check with a recording translator and throws a keyed error; the validators still return text.
- A failure that reaches a screen without being a `DataError` reads as the lost-connection message.
- The pre-commit hook checks the formatting of a partly staged file's staged copy; lint still reads that file from disk, as type-aware rules need the project around it.
- A Create garden pressed again after a failed press, with fields changed since, first says the earlier press may have made a garden; the next press sends under the same id, so it opens that garden if it was made, or makes one with the new fields.
- Removing a crop from a mixed row keeps each planted position of the other crops when the new pattern has the same crop at the same place, under the position's new id.

## Stage 3. Delete unreachable code

Done on the branch `stage/3-unreachable-code`: every item this section listed was deleted, on both sides where the database still accepted what the app never sends (a failing database test first, then the deletion). Every file under `src` is reachable from `src/main.tsx`, and `tests/architecture/reachable.test.mjs` keeps it so. Choices made on the way, which stay:

- `save_calendar_entry` moved to the private schema: only `save_crop` calls it. Calendar notes are now kept as written (the rule that dropped a note repeating the windows went with the dead write policies); no test covers either behaviour.
- `transplantCropKey` stays on the client, where it still names a crop of a row.
- The domain `referenceSections` entries for sowing depths and rotation rules stay, because the record is keyed by every reference table.
- The product catalogue's `refresh` parameter stays: `GroundCataloguePanel` now passes it, to reload when the screen is shown again.
- The fresh start checklist keeps the two living-mulch counts: the code that handled such rows is gone, so production must hold none before the export.

What is left:

- **Two paths lost their only test with the deleted code.** Removing a proposed transplant can rewrite a mixed row pattern, and `useDraftSave` refuses the save when the result is invalid (`src/features/planning/hooks/useDraftSave.ts:57`); the test that covered the refusal went through sowing removals, which no longer touch areas. Deleting a garden from Garden settings waits for `ws.flushDraft()` (`src/features/garden-workspace/hooks/useWorkspaceController.ts:120`); no test has ever covered it. Action: write both tests when the planner or the settings panel is next changed, at the latest with their Stage 6 rebuild. Size: S.
- **An unread branch in the garden recap, not identified.** The review listed an unreachable branch at `src/domain/layout/summarizeGarden.ts:61`; the stage could not confirm which one (the plan check before it does not preview the planting, so `preview.error` may still be reachable). Action: check with a test before deleting. Size: S.

## Stage 4. The new database baseline

Done on the branch `stage/4-database-baseline`: every item this section listed on 16 December, each new behaviour from a failing test (the test marked `{ todo: 'red: …' }`, then the fix that removes the mark). The baseline is now 16 files that replay on a clean database, with no reference to anything defined later; `docs/database.md` maps them. They are edited in place until the new production applies them, and frozen after (`docs/deployment.md`, "Migrations"). Choices made on the way, which stay:

- **A bed may lose its plan.** No database rule refuses it: the app sends a bed without a plan on Undo of the bed's first plan and on copies of older layouts ("New draft from this version", "Duplicate draft", an old draft after a later record), and review treats a bed without a plan as emptied. The reason is a comment on `private.valid_area_plans`. This closes the item "Plan removal: the database allows it, the app never sends it".
- **A transplant batch need not name an existing sowing.** "Plan sowing" on a transplant links it to a new, unscheduled sowing (on a scheduled transplant too, through `revise_garden_transplant`), and the app already shows "The linked sowing is unavailable" when the sowing is missing. A used batch id answers P4513, and 23505 shows the same message. This closes the rest of the item "A dated sowing's batch id stays reserved after a cancel".
- An id that belongs to another garden answers 42501 ("not yours"), as `docs/database.md` says; a missing row answers P0002, and deleting a row that is gone succeeds quietly.
- "Today" is the day in the browser's time zone, which the app sends with every write that needs it; a zone further than 14 hours from UTC is refused.
- The catalogue file is format 3. Today's production exports format 2, which `scripts/data/convert-catalogue.mjs` converts; it also gives the four amendment categories their kind and the compost material its role by their English names, and lists pairs with one value filled (`docs/deployment.md`, "Catalogue transfer"). The 14 December export converts and imports with nothing to fix.
- The planner's unscheduled rows have their table, `save_garden_draft_activities` and the repository functions `loadDraftActivities` and `saveDraftActivities`; recording a whole draft empties its list. The planner starts using them in Stage 6 ("Planner: the client switch of the unscheduled rows").
- Watering notes stay nullable: empty means "use the crop's notes", and the editor sends null for an empty field.
- The columns that point to `auth.users` have no index, on purpose (`docs/database.md`).
- The SQL names follow the Stage 7 vocabulary (`crops`, the saved `crop` key, `delete_*`, `version`, `seedbed_loss`); the client's `PlantType` and the other type names follow in Stage 7.

The review of the stage (16 December) found seven problems, each confirmed by a second reader. They are fixed on the branch `stage/4-review-fixes`, each code fix from a failing test:

- Recording a whole draft makes the record the planner list's last request, so a late retry of an earlier save is refused as recorded (P4514).
- A deleted note keeps its id and garden in `garden_note_deletions`, so a retried create or a later edit answers that the note is gone (P0002).
- The writers of plant outcomes, composters, composter readings and notes look an id up alone, and answer 42501 for another garden's instead of a raw 23505.
- A time zone further than 14 hours from UTC is refused with 22023. A check against PostgreSQL's list of zone names was not chosen: a browser zone missing from that list would block every write of that person.
- The runner's transaction check skips `begin atomic … end` bodies and `E''` strings with an escaped quote.
- The planner-row stand-ins refuse a save for a draft that is gone, closed, changed or recorded, keep the rows as the repository sends them, and empty the list on a whole-draft record.
- The guides and comments the review found wrong say what the code does.

What is left:

- **An account with a note photo cannot be deleted.** Deleting the person from Auth (the dashboard, or the browser tests' clean-up) deletes their gardens and so their notes; the trigger `private.retire_note_photo` then runs as the Auth service's role, which may not use the `private` schema, so the deletion fails ("permission denied for schema private"; Auth answers 500 "Database error deleting user"). A note deleted in the app goes through `delete_garden_note`, which runs as its owner, so it is not affected. Found by the browser check of part 6f. Where: `db/migrations/202612130015_notes.sql` (the trigger at the top). Action: let the trigger run as its owner (`security definer`, as the note's writers do), and check every trigger that a deletion from `auth.users` reaches. First test: a database test that deletes, as `supabase_auth_admin`, a person whose garden has a note with an attached photo. Size: S.
- **The database accepts unknown keys on areas and seedbed links.** The layout checks read the keys they know and ignore the rest, so a draft can carry fields the app never reads. Deferred from this stage on purpose. Where: `db/migrations/202612130007_layout_document.sql:295`, `:516`. Action: refuse unknown keys there, as `private.valid_draft_activities` does for planner rows, with the client's types as the list. Size: S.

## Stage 5. Foundations for deep modules

Done on the branch `stage/5-foundations`: every item this section listed on 16 December, each new behaviour and each new check from a failing test (the test marked `{ todo: 'red: … (Stage 5)' }`, then the change that removes the mark). New code has one way to load, save, report a failure, navigate and draw a field, and a check fails when code goes back to the old shape. What the stage built, and the guide that describes it:

| Built | Described in |
| --- | --- |
| The checks: a props budget that reads grouped, rest and imported props; 50 lines for a function inside a component; a reason on every cast and `!`; no hook that hands out a setter; no exported value without an importer; no borrowed return type; one place each for reading again on focus, the address and browser storage; the kit as the one way to draw a button, a disclosure, a status line and a field | [Code style](code-style.md#the-checks), and the tag on each rule |
| The React Compiler, in the app and in the tests through one plugin list (`config/vite/react.ts`) | [Code style](code-style.md#react), [Verify changes](architecture.md#verify-changes) |
| One error, `DataError`, with a kind and one text for each kind; the helpers a repository asks the database through (`readOne`, `readAll`, `readPage`, `saveRow`, `call`, the checked column readers) | [Backend boundary](architecture.md#backend-boundary), [Error codes](database.md#error-codes) |
| TanStack Query with one reload policy; the garden's history and the catalogue read through queries; `useSave` | [Loaded data](architecture.md#loaded-data), [State](code-style.md#state) |
| The `records` area; one session (`useSession`, `useSignedInUser`); the navigation module and the addresses | [Follow the code](architecture.md#follow-the-code), [Addresses](architecture.md#addresses) |
| Kit parts: fields with their hint and error, `DateField`, `CheckboxField`, `CountField`, `IconButton`, a busy `Button`, `StatusText`, `ConfirmSheet`, the Undo message, and a `Sheet` that asks before it closes a form with changes | [React](code-style.md#react) |

A check that found places breaking its rule started with a count, or a list of files, that may only go down. What each still finds:

| Check | Still finds |
| --- | --- |
| Lint, counted in `lint-baseline.json` | 23 components over eight props, 143 props packed into an object written in the JSX, 9 functions inside a component over 50 lines, 57 casts and 48 `!` with no reason |
| `tests/architecture/setters.test.mjs` | 59 setter members in 17 files; 38 hooks that hand out a setter |
| `tests/architecture/server-reads.test.mjs` | 24 component files that import a repository |
| `tests/architecture/compiler-opt-outs.test.mjs` | 40 functions the compiler leaves out (`'use no memo'`, under the compiler's reason) |
| `tests/architecture/kit.test.mjs` | 33 files with a raw button (and two that keep their own, each with its reason), 18 with a `<details>`, 55 with a status or alert of their own, 29 with a save guard written by hand (no field writes 14 px text any more: that check has no list) |
| `tests/architecture/reachable.test.mjs` | 14 values only tests import; 2 built ahead for Stage 6 (`loadDraftActivities`, `saveDraftActivities`) |
| `tests/architecture/layers.test.mjs` | 8 areas in the circle, 20 pairs on it |

Stage 6 brings these to zero with its rebuilds, apart from the test seams, which may stay; the lint baseline keeps two rules for the five screens' rebuilds (part 6zm), and the kit lists end with the screens of Stage 8.

Choices made on the way, which stay:

- **Checks.** The 50-line rule is `react-budgets/max-function-lines`; it also holds a plain function beside a component to 50. The reason of a cast or a `!` that stays is the lint switch-off comment on its line, and a switch-off with no reason fails. `react/no-deriving-state-in-effects` found nothing and is an error; it reads only an effect written with a block body. The export check does not count types, and names the values only tests import as seams. In CI a count above the baseline is reported with the rule and the two counts, not a line.
- **The React Compiler.** The build and the tests stop on a function the compiler cannot compile; the ones it could not compile on the first day carry `'use no memo'` under the reason. It has made no measured render faster yet (8,914 React commits over the UI tests before, 8,912 after): the gain waits for the narrow values of Stage 6. It added about 390 kB to the download (157 kB compressed), and `vite build` takes about 5 s. The tests keep each compiled file in `node_modules/.cache`.
- **Failures.** The kinds are offline, denied, gone, conflict, invalid, refused and unknown. A lost connection, a change someone else made and an unknown answer have one text each, and a repository's table of words holds only what its operation says differently; 30 message keys left each language. A missing row is "gone". An answer with a code the app does not name says "Something went wrong. Try again."; an answer with no code and no status (a gateway error passed on by the database service) still reads as a lost connection. A 502 to 504 from the account service says "We could not complete that request". A column the app cannot read fails with the column's name in the error; nothing prints it, since the code has no console output. The `*Errors.ts` files stay, as tables only, because the test stand-ins word their failures with them.
- **Reads.** The database client's own read retries are off: a read is tried once more after a second, and only when no answer came. Nothing waits for the network, so nothing is sent later without the person knowing. Each signed-in person has their own store of loaded data, dropped on sign-out. A query is a plain `{ queryKey, queryFn }` with a named type (`shared/types/query.ts`). The administrator flag is read once per person and its read names nobody; `isAdmin` stayed in the catalogue's data types until part 6zk (below) read the flag beside the data. A hidden screen reads nothing.
- **Catalogue saves.** Every catalogue save, removal and import marks the whole catalogue out of date and keeps its form busy until the parts on screen were read again; when that read fails the form says "Saved successfully, but refresh failed". An open bed editor follows a catalogue edit by itself, so "Refresh area references" is gone. The Stage 2 choice that the administrator check runs each time the catalogue opens ended here.
- **`useSave`.** It answers "saved", "failed" or "busy" and never rejects; a press made while a save runs gets "busy". It has no conflict flag: a screen asks the failure's kind. It keeps a save's request ids with the person's store, under the save's name and its key (the arguments unless the caller names one), until that save succeeds or the server refuses it, so a form closed after a lost answer and filled in again sends the same request (part 6f).
- **The `records` area.** `taskRepository.ts` moved but was not merged into `activityRepository.ts`: the merged file would pass 300 lines. The files and functions took their Stage 7 names with the move.
- **The session.** The menu offers Account to a signed-in person who is past the forced password change. The workspace and the garden editor keep the person's id (`userId`) in place of the user they carried.
- **Kit.** A field is a `div` around its label, so the hint and the error stay out of the control's name; every field is 48 px high and a bare `Select` 44. A busy button says its label through a hidden live region, and the Undo message is a polite live region, because a page has one status. `Button` has a fourth look, `quiet`. `DateField` trusts the browser to say when the text is a full day. The Sheet asks about the forms inside its dialog and not about a form under it; a form's own Cancel closes without asking.
- **Confirmations.** The action comes first and the way back last. Delete garden and Leave garden are pop-ups over the settings, on a phone too; after a conflict, Reload takes the place of the Delete button. Deleting a note asks in a pop-up over the list. Resetting or disabling the calendar feed asks in a pop-up over its sheet. The catalogue import stays open and busy until the catalogue was read again.
- **Garden settings on a phone.** Rename garden and Garden location ask before their sheet closes with changes. Garden size does not (it changes the draft, which Undo restores), and neither does the email typed in Share garden.
- **Addresses.** `/`, `/g/<garden>` (with `/seedbed`), `/g/<garden>/drafts`, `/g/<garden>/drafts/<draft>`, `/g/<garden>/calendar`, `/catalogue`, and `/password`, kept for Stage 9. The garden list has no address, and neither have the open bed, the selection, a dialog, the day shown in Actual state, the catalogue's section or a draft's seedbed. The host answers every app path with `index.html`.
- **Back.** Going to the catalogue or a calendar adds a history entry; inside a garden a change of page or draft replaces the address, so Back does not step through a garden's pages. Back and Forward never change the open garden, and choosing or creating a garden replaces the address: leaving a garden needs the checks its list runs first (the owner accepted this on 17 December, until Stage 6). When Back would leave a form with changes the leave prompt opens; Stay keeps the text, the address and the Forward entries. An address that names a garden the person cannot open, or a page that does not exist, says so and offers the garden list; "Discard changes and reload gardens" after access was removed now ends there too. A draft that is closed or gone opens the list of drafts with a line saying which.
- **What the tab remembers.** Session storage keeps one key, the garden the tab had open, and a sign-out removes it and puts the address back to `/`. On a phone, a reload on the garden map returns to the recap, which has no address.

The review of the stage (17 December) found 26 problems, each confirmed by a second reader; the first was also seen in a real browser. None lost saved data. Three wrong statements in the guides were corrected with this section. The other problems were fixed on the branch `stage/5-review-fixes`, each from a failing test, apart from one that needs a screen reader (Stage 8, "Checks in a browser, on a phone and with a screen reader"). Choices made on the way, which stay:

- **A sheet closes with its screen.** A screen that is left (by Back, or after "Discard and leave") closes the sheets open on it, so a modal dialog never stays open inside a hidden screen; the catalogue now says when it is shown, as the gardens screen did. Back with a clean sheet open is still a Back: the sheet does not take it for itself.
- **The address store finishes its own moves.** A move asked for while the store's own Back is on its way is made once that Back has arrived. A move from an entry without an address of its own (a phone note) takes that entry's place, so one Back leads past both.
- **Planning from the calendar goes on in the garden.** Planning, copying or correcting from the calendar shows the garden's pages: Back when they are the entry before the calendar, otherwise they take the calendar's entry, so Back from them leads where Back from the calendar did.
- **Refresh catalogue** says "Refreshing catalogue…" while it reads and, when a read fails, why, under the button; the section keeps its list. The catalogue's reload reads the administrator flag first, so a Refresh or a save asks for it once; since part 6zk (below) it reads the flag beside the data, and a failed check fails no reload.
- **The garden's history** was read again by the store, not by each reader, when its revision changed; since part 6g there is no revision: the workspace marks it when the events it shows change, and the store keeps the mark.
- **A refused form** focuses the first field the app marked, whose error is told; only without one, the first field the browser would refuse. `step` stays on the garden's size, whose hint says it snaps to 5 cm.
- **The checks** now see the database helpers outside the repositories, a reload setting on a query written as a plain object, a key handed to `marks` or to the store, `document.location` before a browser member and `document.URL` (a garden document's `location` stays the app's own word), a status or alert on any element, a guard set back in `.finally()`, an opt-out with a comment after it, `React.Dispatch` and a function of the setter's shape, a setter handed out through a variable or a private hook, and a component in `memo`, `forwardRef` or `FC<Props>`. A test through `App` shows that each person gets a store of loaded data of their own. The kit lists took today's files: 55 with a status or alert of their own, 29 with a guard written by hand. Nothing new reached the lint baseline.

What is left:

- **Back and the open garden.** Part 6k (below) made Back and Forward switch gardens: choosing a garden while one is open adds an entry, and an entry of another garden opens that garden after the open garden's checks. What is left: Back on a garden's first page leaves Myco even when the person came from the garden list; Back does not step through the pages of a garden (they replace, the rule of this stage); the garden list stays open over the garden a Back opens; from the catalogue, Back to another garden's entry shows the open garden again in the catalogue's entry, so that garden then holds two entries; and the list is reopened by one remembered value, which misses one path (catalogue, menu Gardens, Back, Back leaves the list closed). Where: `src/app/shell/useWorkspaceDestination.ts`, `src/features/garden-workspace/hooks/useWorkspaceScreens.ts`. Action: with the workspace model of Stage 6 (step 14), put the garden list in the address, so Back closes it and Back from a garden's first page returns to it. First test: Back from a garden opened from the list shows the list. Size: S.
- **Save guards still written by hand.** 1 file on the list of `kit.test.mjs`: `ComposterForm`; it guards with state only, so two presses in one tick can both run (part 6k took `useGardens`, the garden picker and the leave prompt of `WorkspaceNavigation` off the list, part 6zd `useCalendarSubscription`, part 6zf `useFillReadings` and the members hook, part 6zg the six of the catalogue's forms and its export, part 6zh the crop editor's save, part 6zj the work calendar's two). Action: it moves to `useSave` with the composter's screen in Stage 6. Size: with the rebuilds.
- **`userId` still travels through hook inputs.** The session made the user readable anywhere; since part 6h no component takes it as a prop, but the id still travels through hook inputs and state (the planner's hooks, the workspace's state, the gardens store): 24 files name it (79 before the stage). Action: each Stage 6 rebuild drops its own. Size: with the rebuilds.
- **A sign-out in another tab skips the unsaved-changes check.** The session store follows the other tab at once. Action: Stage 8, with the leave prompts. Size: S.
- **A disabled text field looks like an enabled one.** Dimming it would dim what a catalogue reader must read. Action: decide with the read-only catalogue items of Stage 8. Size: S.
- **Not measured.** The time of the first test run after a clean install on the 4-core CI runner (25 s here, 20 to 22 s with the cache); the planner and the canvas in a real browser before and after the compiler. Action: read the CI log of the first pull request; profile after the Stage 6 rebuilds. Size: S.

## Stage 6. Rebuild

With the checks, the error type, the queries, the `records` area and the kit in place, the screens can change shape. Five screens (the workspace, the planner, Actual state, the garden editor and the bed editor) hand one wide value to every part, and hooks that own no state set the state of other hooks; most confirmed bugs in them come from a move that forgets one setter. This stage rebuilds them around reducers with named actions, one screen at a time behind the existing UI tests, then builds the domain cores and the smaller deep modules, removes the repeated code and finishes the moves that untie the nine-area circle. When it is done, no screen value carries setters, the `knot` list in `tests/architecture/layers.test.mjs` is empty, every count of the Stage 5 checks is zero and the lint baseline is gone.

The Stage 2 fixes in these screens stay, and their tests guard the rebuild.

### Order of the work

| # | Step | Size | Why at this point |
| --- | --- | --- | --- |
| 1 | Done (part 6a, below): the kit's link-style button and list row, then the small shared helpers: `formatDay` and `addDays`, area names and keys, crop and picker keys, `useMediaQuery`, `useToday` | S each | Every rebuild below uses them. |
| 2 | Done (part 6c, below): one typed catalogue model, with one calendar lookup | L | Right after the catalogue queries of Stage 5; advice, planning and the crop editor read it. |
| 3 | Done (part 6d, below): move M2, the garden settings panel and the editor header types out of the workspace | M | The workspace and the garden editor are then rebuilt in the right areas. |
| 4 | Workspace: navigation model (part 6d, below), data queries (part 6e, below), saves (part 6f, below), drafts (part 6g, below), the Actual state and phone screens (part 6h, below), the other screens (part 6i, below) the header (part 6j, below) and Back between gardens (part 6k, below) done | S | The widest value (185 members, 40 of them setters, on 16 December) and the most bugs. |
| 5 | Done (part 6l, below): move M3, the timeline dialog handed to the planner | S | The workspace now passes it down; the planner no longer imports Actual state. |
| 6 | Done: planner: request runner (part 6l, below), `planView` (part 6m, below), the plan reducer (part 6n, below), the screen's values (part 6o, below) and the rows saved with the draft (part 6p, below) | M + L (2 to 3 days) + L (3 to 4 days) | The second widest value; needs the Stage 4 planner rows table. |
| 7 | Done (part 6p, below): move M4, the draft history button into the layout editor | S | Takes `drafts` and `actual-state` out of the circle. |
| 8 | Done: Actual state: one page hook with a panel reducer (part 6q, below), then one read-only inspection body (part 6r, below) | M | Uses the camera only through its current hook until step 9. |
| 9 | Done: move M6 (part 6r, below) and the camera handle (part 6s, below): a leaf area `canvas` | M | The garden and bed editors are rebuilt on it next. |
| 10 | Done: garden editor: the document session (part 6t, below, which took over the Stage 2 "can edit" value), then the view reducer (part 6u, below) | M + M (about 2 days) | The bed editor saves through the session. |
| 11 | Done: one geometry module (part 6v, below), no mulch plan format (part 6w, below), then the plan preview `previewPlan` (part 6x, below) | L + M + M | The bed editor's new hook reads one preview. |
| 12 | Done: bed editor: the advice parts' narrow value (move M5) and crops picked as crops (part 6y, below), then the side panel and the editing core as reducers (part 6z, below), one page hook that saves in its handlers (part 6za, below) and each part its slice (part 6zb, below) | L (2 to 3 days) | Last of the five. |
| 13 | Done (part 6zc, below): moves M7, M8, M9; the `knot` list gone and every allowed pair with its reason | S each | Small moves pay off only now. |
| 14 | Done: data modules: the small ones (part 6zd, below): gardens, notes, the composters' types and the calendar feed; the records and work modules (part 6ze, below); the other loads onto queries (part 6zf, below); the catalogue forms (part 6zg, below); the crop save, with the crop editor (part 6zh, below) | L | The screens above already read through queries; this merges the repositories behind them. |
| 15 | Done: other deep modules: crop editor (part 6zh below), catalogue form (part 6zg below), the shared reference editor and the growing calendar (part 6zi below), work calendar and crop ideas (part 6zj below), one filter sheet's draft (part 6zl below) | L, L, M, M, M | Independent of each other; each behind its own UI tests. |
| 16 | Done: the catalogue lists (part 6zk, below); the screen rows (part 6zl, below); the messages, small files, account rows and workspace values (part 6zl-2, below); the planner and domain logic rows (part 6zl-3, below); the status tables wait for Stage 7's names | S to M each | Many fall inside a step above; the rest are local. |
| 17 | Done (part 6zm, below): hand-written memos, and the lint baseline down to the two budget rules the five screens' rebuilds take ("The two lint budgets", below) | M | Last: the compiler has been on since Stage 5. |

### Part 6a, done: the kit's two parts and the small shared helpers

Step 1 of the table, on the branch `stage/6a-kit-and-helpers` (17 December), each new behaviour and each new check from a failing test. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `Button` with its looks in one table and a fifth look, `link`; `ListRow`; the garden rows, the catalogue's section links, the guide's topics and "Select all activity types" drawn with them; the menu button and the theme chip named as the two buttons that keep their own | [React](code-style.md#react) |
| Every day helper in `shared/units/days.ts`: one `formatDay` and `formatDayRange` for the eleven formatters, one `addDays` for three ways to add days, `FIRST_DAY` | [Values](code-style.md#values) |
| One clock, `useToday()`, for the planner, the calendars, the suggestions and the month grid; `useMediaQuery` behind the phone and wide layout hooks | [State](code-style.md#state) |
| An unplanted area called by its saved name in one place; `areaNoteTarget`; one function for each key that names a thing by text (`plantSelectionKey`, `pickerKey` and `parsePickerKey`, `targetKey` and `parseTargetKey`, `areaKey`) and one `AreaScope` | [Values](code-style.md#values), [Areas](areas.md) |

Choices made on the way, which stay:

- **The link look.** Underlined, in the colour of the text around it, 14 px, 44 px tall, as wide as its text; its focus outline is drawn inside, so a link at the edge of a scrolling list keeps it. The open page is filled and bold through `aria-current="page"`. The guide's topics keep their tighter lines and fill their column. "Select all activity types" dims while the feed is being saved, as every kit button does.
- **Days.** The helpers are in `shared`, not in `domain/calendar` as this file said: the shared clock reads them, and `shared` imports no domain file. `shiftDay` is `addDays`, which answers `null` outside the years 1 to 9999 for every caller. `shiftYears` moves 29 February to 1 March in a year without one. Text that is not a day is written as it is, everywhere. No day changed its look: each place asks the style it had.
- **The clock** keeps no day of its own: it tells its readers to ask again at midnight, once a minute, on window focus and when the page is shown. The minute is for a computer that slept through midnight and woke without telling the page; the calendars and the workspace asked every 30 seconds before. The month grid's today mark now moves at midnight (it stayed on yesterday before).
- **An unplanted area's name** shows on every screen, the bed editor included. The app saves an empty name, so only older or imported data has one. A note's area keeps its name in memory beside the label; the saved note still holds the label only.
- **The target kind stays `plant`.** The plan renamed it `crop`; the database orders companion rules by the word (see "A crop of the catalogue is the target kind `plant`" in Stage 7).
- **Keys.** The crop colour key keeps its text, so no crop changed colour. `positionScopeKey` is gone for `areaKey`.

The review of the part (17 December; five readers, each finding checked by a second reader) found ten problems. None changes saved data, and none is a wrong result on a screen that the part caused. Five were wrong statements in the guides, corrected with this section (who still reads today while rendering, what the keys rule covers, where an unplanted area's name shows, what the media-query store shares, who reads the day helpers); the two forms and the drawn lists they brought up are rows of "Smaller repeated code" below. The other five were fixed on the branch `stage/6a-review-fixes`, the two that change what the app does each from a failing test: the crop colour key is built once again; a comment is back on its function; the link's look is measured in a browser (`tests/browser/smoke.spec.mjs`) in place of a test of class names, and the day formatter's test runs in a time zone behind UTC and in one ahead of it; the parts that ask one media query share one listener; and the clock looks again once a minute. Two forms the review named beside these read the clock too: the seedbed's loss form kept the latest day of the moment its sheet opened, so a form open through midnight refused the new day (fixed from a failing test); the note form was already drawn again with the workspace, and now does not depend on it.

### Part 6b, done: the kit's parts take plain values

On the branch `stage/6b-kit-props` (17 December), each new behaviour from a failing test. It brought the counts of the table in "What each check still finds" down: props packed into an object 220 to 143, components over eight props 24 to 23, casts 98 to 74, `!` 51 to 49, 14 px fields 2 to none, functions the compiler leaves out 43 to 41, hooks that hand out a setter 45 to 44. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `PageHeader` as a frame that takes a `BackButton` and the actions, with a `PageTitle` inside; `Sheet` with eight plain values, its tools as a `SheetTools` inside it, and the menu's entry named by the screen in `SheetPanelScope`; `EditorSidebar` with plain values and one `header` slot (`SidebarSubtitle` or controls), `SidebarPanel` for the panel that stays a panel on a phone; `WorkMonthGrid` as a frame with `MonthSteps` or `RecordSteps`, `MonthDays` and the legend inside | [React](code-style.md#react), [State](code-style.md#state), [Layers](architecture.md) |
| `Select` and `SelectField` hand out a value of their list (`values`, `onChoose`); `isOneOf`; 17 selects and 5 value-list casts moved; a style object sets a CSS variable without a cast | [React](code-style.md#react) |
| `scrollPanelTop(element)`, in place of the ref the sheet and the sidebar handed out | [React](code-style.md#react) |
| The two 14 px fields (the date of Actual state's calendar, the work note of a record) take the kit's look; the guide search hands out no refs and no setter; three providers build their value before the JSX | [React](code-style.md#react) |

Choices made on the way, which stay:

- **Nothing a person sees moved**, except the two fields, which are 16 px now. The markup of the header, the sheet and the month grid, recorded in 24 shapes on a phone and on a wide window, is the same as before but for two marks that cannot be seen (one on a sidebar's scrolling part, one wrapper around the garden settings' forms). The sidebar, whose markup changed, was drawn in a browser in 16 shapes before and after, at three wide and two phone widths: 78 of the 80 pictures are the same to the pixel, and the other two are a settings sidebar on a phone, which the app never draws.
- **Three options went.** The header's switch that turned it off had no caller; the sheet's "call this in place of `onClose` when left" had one caller, which passed `onClose`; the month grid's "hide Today" is now a header without an action for Today.
- **A sidebar is there while it is drawn**, and is always a page on a phone. The bed inspector hides itself on a wide window with a wrapper that adds no box; a composter read by someone who may not edit it uses the panel part.
- **The sidebar's header** is a row that wraps: a subtitle takes the line under the title, controls stay beside it. On a phone the one slot sits in the sheet's row of tools, so the subtitle is above the panel's content, not first inside it.
- **The month grid's frame shares four values** (the month, the first day allowed, off, compact) with the parts inside it through a context only they read. A day's extra content stays a value of its own on the days: with it every day keeps room for content, also a day that has none.
- **The menu's entry is not reset inside a sheet.** A sheet opened from inside Help or Account would still mark that entry; there is none today.
- **The value lists** the selects read (`areaKinds`, `areaPurposes`, `rowDirections`, `rowPatternKinds`, `mulchEstimateModes`, `weightUnits`, `catalogueSectionIds`) hold the same values the database checks. Nothing saved was renamed.

The review of the part (17 December; four readers, each finding checked by a second reader) found twelve problems. None changes saved data, and none can be seen by a person today. Five were statements in the guides or in this file that the part made wrong, corrected with this section: the counts of the table above; what `scrollPanelTop` finds (not a sheet drawn as a panel); that the bed inspector stays drawn while closed; three items of this file that named the sheet's old options and the 14 px fields; and the places of ten items whose code moved to `SidebarPanel.tsx` and `MonthDays.tsx`. The other seven were fixed on the branch `stage/6b-review-fixes` (17 December), each new check from a failing test:

- **A select takes its values and their handler, both or neither** (`src/shared/ui/choice.ts`), and two refused lines in `tests/ui/shared/fields-types.tsx` say so. The props budget now reads props written as alternatives with `|`, counting each name once (`scripts/lint/props-type.mjs`); without that, the three selects were reported as not countable.
- **The lists of row pattern kinds and composter shapes hold every value and only those.** `everyValue<T>()([…])` (`src/shared/types/everyValue.ts`) is refused by the type checker with a value left out, which its error names, or with one too many; `tests/unit/shared/every-value-types.ts` says so.
- **A subtitle looks like where it stands**: a panel's header and a sheet's row of tools say where the slot is (`src/shared/ui/headerPlace.ts`), not the width of the window.
- **Three more selects hand out a value of their list**: the composter's shape, the unit of a compost layer and the green manure profile. The calendar's work filters stay for "Values of a fixed set are typed as plain text" below, whose Stage 6 work types them.
- **The month grid's day test** checks that a day without content keeps its content block and that the badge is on the decorated day only.
- **The five behaviours are checked on their screens**: the Help entry on a phone, the legend of the work calendar and of Actual state's, a read-only composter staying a panel on a phone, the calendar panel starting at its top for a form, and Today in the planner's date calendar. Each check fails when the line it guards is removed.
- **The header of `monthDays.ts`** names the month a step of the grid leads to.

### Part 6c, done: one catalogue model

On the branch `stage/6c-catalogue-model` (17 December), each new behaviour and each new check from a failing test. It brought the counts of the table in "What each check still finds" down: casts 74 to 57, `!` 49 to 48, values only tests import 15 to 14. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| Both catalogue reads checked where they are read: one column list per table, each column through the readers of `shared/supabase/rows.ts` (which gain `number`, `boolean` and `nullable`), so a row in a wrong shape fails the read with its column's name; the reference rows typed exactly, under their column names | [Plant catalogues](catalogues.md#database-and-administrators) |
| Crops, families and varieties read only by the plant catalogue: the reference data is read with it (`plants`, through `useWithPlants`, as the mulch materials are), the two editors whose forms are keyed by column take them from `catalogueColumns.ts`, and a variety carries its photo. A crop's first open asks the server 13 times, not 16 | [Plant catalogues](catalogues.md#database-and-administrators), [Loaded data](architecture.md#loaded-data) |
| One rule for what a variety inherits: `effectiveCrop` (spacing, border distance, living mulch, moon preference), `effectiveGuidance` typed as `CareValues`, `effectiveDepths`; the care, the calendar and the seedbed figures in `domain/catalogue/cropGuidance.ts` | [Plant catalogues](catalogues.md#crops-cultivars-and-reference-guidance) |
| One calendar lookup, `cropCalendar`, for the planting window, activity timing, the care references and the growing calendar, whose profile comes from `regionalCalendar` | [Plant catalogues](catalogues.md#calendar-and-location) |
| An amendment known by its kind and organic cover by its role, never by an English name | [Plant catalogues](catalogues.md#products-and-preparation) |

Choices made on the way, which stay:

- **The reference rows keep the database's names** (question 6c-1): the two editors, the translations and the saves name each field by its column, as the products catalogue does. Crops, families and varieties keep the app's names.
- **A product category without a kind is never suggested**, whatever its name, and a mulch is organic cover by its role, `compost` or `green_manure_cuttings` (question 6c-2). The catalogue seed of the database tests stays an old export, named in English only, which the conversion test reads as such.
- **The shared editor lists crops by name** (question 6c-3), as the plant list does, not in the order they were added. The crop editor's companion and rotation lists show a crop's varieties together, by crop and then variety name.
- **The crop editor opens a crop from the Crops list's own copy of the plants**, not from a read of its own. A crop another administrator removed after the list loaded used to show "no longer available" on the first open of the session, which read the crops again; it now opens, as every later open already did, and its save is refused as changed. The catalogue is trusted for an hour; once a screen reads the plants again, the editor says the crop is gone.
- **The care guidance's `irrigation_l_m2_per_watering` is not read**: nothing in the app uses it, and a save sends only the form's fields.
- **A yes-or-no care value is still compared with `true`**, which tells yes from unknown.

The review of the part (17 December; four readers, each finding checked by a second reader) found seven problems, all confirmed. None changes saved data. Four were statements in the guides or in this file that the part made wrong, corrected with this section: which reads are checked column by column (not yet the products and the translations); which readers find a crop's months through `cropCalendar` (not the crop editor's calendar rows, nor the growing calendar's entry item); that crops, families and varieties are asked for once also after a save; and that the crop editor opens a crop from the list's own read. The other three were fixed on the same branch (18 December, the owner's choice), each code fix from a failing test:

- **No query keeps a copy of the plants.** The reference data took the plant catalogue from the plants query and kept it for an hour, so after the plants were read again the crop editor could call a crop the list shows gone, the growing calendar's Refresh did not read the crops and varieties, and a save could ask for the plants twice. The mulch materials had done the same since before the part. Both now keep their own rows only, and a screen puts them together with the plants query's copy as it reads them (`useWithPlants`; `fetchWithPlants` for the harvest calendar). Four tests say so: the editor opens a crop read since, the Refresh shows a new variety, the mulch materials offer a living crop read since, and a save reads the plants once whatever came first.
- **The crop editor's companion and rotation lists show a crop's varieties together**, by their label, which starts with the crop's name; question 6c-3 named only the order of crops.
- **Two comments** say what the code does: the header of `catalogueColumns.ts` and the catalogue reads test.

### Part 6d, done: the workspace's navigation in one model

On the branch `stage/6d-workspace-navigation` (18 December), each new behaviour and each new check from a failing test. It brought the counts down: the `knot` list 9 to 8 areas and the allowed pairs 29 to 20 (move M2); raw setters on `workspaceTypes.ts` 40 to 26 and on `gardenEditor.ts` 2 to 1; four entries and one name off the setter hooks list; component imports 25 to 24. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| Move M2: the garden settings (`GardenSettingsPanel`, its menu, section and name form, their types) in `layout-editor/garden`, with the editor header types in `layout-editor/garden/types/editorHeader.ts`; `garden-workspace` is off the `knot` list | [Follow the code](architecture.md#follow-the-code) |
| The settings save held by the screen that draws the panel: Actual state, the garden editor of a draft and the phone recap each call `useSettingsSave` and hand it to the panel, so a rename or a delete holds that screen back; the panel reads the signed-in person | [Follow the code](architecture.md#follow-the-code) |
| Where the workspace stands as one model: a reducer of 37 named events (`utils/workspaceModel.ts`) in place of three hooks of setters and a ref, with what each screen shows (`shown`), the address (`addressOf`) and the starting view from an address (`startingView`); unit tests in `tests/unit/garden-workspace/` | [Follow the code](architecture.md#follow-the-code), [Addresses](architecture.md#addresses), [Verify changes](architecture.md#verify-changes) |
| One table of what a move does before it goes (`leaveSteps`: the forms' prompt, the dialog, the correction, the open draft's save) and one runner (`leave`) for the page change, Back to the phone recap, the garden list, the menu's Calendar, a new draft or correction, the correction editor's Cancel and the browser's move to the calendar | [Follow the code](architecture.md#follow-the-code), [Addresses](architecture.md#addresses) |
| The browser's Back and Forward tell the leave check where they go, and a screen can add its own check (`useWorkspaceLeaveCheck`); until a held move let through arrives, an address that replaces the current one goes on the entry it leaves | [Addresses](architecture.md#addresses) |

Choices made on the way, which stay:

- **A feature's pure module is tested in `tests/unit/<feature>/`** (question 6d-1), as the domain's are.
- **Every way from the garden to its calendar asks first during a changed correction** (question 6d-2): the menu's Calendar did; the browser's Forward to a calendar entry now does too, and Keep editing stays on the correction and its address. From the catalogue neither asks (see the review's fixes below).
- **The screens read the same names as before**, from the model; they move to `{ model, shown, commands }` with the workspace's later steps.
- **Choosing a draft always clears a stale missing-bed message**, and the moves that wait for an answer read the model when the answer comes, not as it was at the click.

The review of the part (18 December; four readers, each finding checked by a second reader) found four problems, all confirmed, and stale lines in this file, corrected with this section. One was a sentence of the part's guide that said the opposite of the code: an address replaced while a held move is on its way goes on the entry the move leaves. The other three were fixed on the same branch (18 December, the owner's choice), each from a failing test:

- **The browser's move to the calendar closes the correction's dialog with the correction.** With "Save correction" open, the browser's Forward to the calendar gave up the correction but left its dialog over the calendar, and that dialog's Save then saved nothing. The `browserCalendar` row of `leaveSteps` now closes the dialog, as the menu's row does.
- **A screen kept mounted behind another adds no leave check.** Under the catalogue the workspace stays mounted, and its correction check held a Back or Forward to the garden's calendar while the question it opened was in the hidden screen and closed at once, so the move never came. From the catalogue the browser's move now opens the calendar over the correction, as the menu's Calendar does there; neither asks, as before the part, since the question would first have to show the garden.
- **A settings failure that comes after its panel closed is not kept.** Actual state closes its panels when the inspection changes, also while a rename saves; the failure that came after showed on the next opening of Garden settings.

### Part 6e, done: the workspace's data through queries

On the branch `stage/6e-workspace-queries` (18 December), each new behaviour and each new check from a failing test. It brought the counts down: raw setters on `workspaceTypes.ts` 26 to 14 (setter members 71 to 59); two entries and one name off the setter hooks list (40 to 38); functions the compiler leaves out 41 to 40. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| The workspace's work, seedbed and garden as last recorded as three queries of the store (`workQuery` and `latestRecordQuery` in `records/api/queries.ts`, `seedbedQuery` in `seedbed/api/queries.ts`), read by `useWorkspaceData` while the workspace is shown; the saves put what they answered in the work's copy through five named updates (`tasksSaved`, `taskChanged`, `taskRemoved`, `eventSaved`, `eventRemoved`), and the settings dialog through `settingsSaved` | [Loaded data](architecture.md#loaded-data), [Follow the code](architecture.md#follow-the-code) |
| `refresh(mode)` with `keepDay`, `readDayAgain` and `todaysGarden` at the 13 call sites, and the first load; `refreshing` belongs to the refresh hook, which the compiler now compiles | [Loaded data](architecture.md#loaded-data) |
| A read on window focus, or when the workspace is shown again, once the data is a minute old; the inspected day follows it quietly, and the work shows with it; a record shown in place of an older one keeps its scene (`sceneKey`) | [Loaded data](architecture.md#loaded-data) |
| A garden chosen again, from the list or by Reload after a conflict, drops what the store kept of it (`gardenKey`) | [Loaded data](architecture.md#loaded-data) |

Choices made on the way, which stay:

- **The day follows a read on focus quietly** (question 6e-1): no loading message, the record buttons stay, Refresh stays clickable, a click or a save meanwhile wins, and a failure shows nothing; the next focus, or a Refresh, reads again. A read the store makes on its own reaches the screen only once the day has been read for it, so the calendar, the recap and the day move in one step. A click, a save or a refresh meanwhile shows what it reads, and the work held follows once it ends; after a failure the work stays as it was, and the next read of the work tries again.
- **The full calendar keeps its own read** (question 6e-2) until part 6zj rebuilds it with its view of several gardens.
- **A record read as its day follows a newer one** (`latestOfDay`) and keeps its selection and panels while that record keeps its version; the plant picks and an open outcome form start afresh on it, as on any new record. A record opened from the calendar, or a task, is read again as itself, and completed work as its task.
- **A failure the workspace asked for shows until a read answers**, also with data on screen, and follows the language; one the store made on its own shows only when there is nothing to show.
- **Fewer reads of the recorded garden**: a settings save and a switch between phone and desktop no longer read it again. Each mount of the workspace still reads every copy, joining a read the store has started.
- **A Refresh reads a record shown as its day again as itself**, as before the part, also when its day has a newer record by then; only the error banner's Refresh on the current layout, Reload plant positions, the composters' Refresh and a quiet follow show today's newer one (`todaysGarden`).
- **The draft list** is still read with each refresh, not on focus (done in part 6g); **the inspected day's read** is one runner since part 6h (`useDayRead`).

The review of the part (18 December; four readers, each finding checked by a second reader) found twelve problems, ten in the code and two in its tests, all confirmed, and stale lines in this file, corrected with this section. One sentence of the part's guide was wrong: no refresh follows an unplan (`taskRemoved`); it is corrected, as are two comments that named options gone. The twelve were fixed on the same branch (18 December, the owner's choice), each code fix from a failing test in `tests/ui/garden-workspace/workspace-reads.test.mjs`:

- **A garden opening shows its loading message until its day is drawn.** The work reaches the screen with the read of the day, the first time too; before the fix, "No completed garden state" showed between the work's answer and the seedbed's.
- **Each mount reads the garden's copies again**, joining a read the store has started, so "Discard changes and reload gardens" reads the work, the seedbed and the recorded garden, as before the part.
- **A failure keeps the moment it failed**, so a read that answered after it hides it, also while the other read is still out.
- **After a failed first load, a read on focus draws the day**: a refresh that read no work leaves the newer work to follow.
- **Only a record read as its day follows a newer one.** A record opened from the calendar stays itself, so Delete history record deletes the record opened.
- **Newer work stays held until its day has followed it.** A failed follow leaves the day and the work as they were, with the record buttons, and tries again on the next read of the work; a click on a day, a refresh or another inspection meanwhile is followed once it ends, so the day does not stay one record behind. The follow reads the newer record and fails with it, so its quiet failure shows nothing.
- **A followed record keeps the scene, not the picks.** The plant picks and the outcome form start afresh on the newer record, which they are saved on; the scene's key goes with a new version of the record shown, so a correction made elsewhere and a Refresh start the scene afresh.
- **Two guards check what their names say**: the calendar's Refresh by a correction made elsewhere, which only a read of the day's record again shows; the quiet follow by the calendar's version card, which says when a read of the day runs. Each fails when the line it guards is changed.

### Part 6f, done: the workspace's saves through `useSave`

On the branch `stage/6f-workspace-saves` (18 December), each new behaviour and each new check from a failing test. It brought the counts down: save guards written by hand 29 to 26; functions the compiler leaves out 40 to 36; raw setters on `workspaceTypes.ts` 14 to 13, and one setter name fewer on the setter hooks list; lint `no-non-null-assertion` 48 to 47. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `useSave` keeps a save's request ids with the person's store, under the save's name and its key, while the save may have been written (until it succeeds, or the server refuses it); every save names itself, and a save can ask for a number of ids that depends on what it sends | [State](code-style.md#state), [Loaded data](architecture.md#loaded-data) |
| The workspace's changes (the dialogs on drafts and records, a plant outcome, the composters, a seedbed loss and the steps) go one at a time through one `useSave` (`useWorkspaceRequests.ts`), each keyed by what it sends; its shared failure is a `DataError`, worded where it shows; the draft save has a `useSave` of its own, as the editor's queue already serialises it | [State](code-style.md#state), [Follow the code](architecture.md#follow-the-code) |
| A seedbed loss, a note and a fill level keep their ids through `useSave`: a form closed after a lost answer and filled in again sends the same request, a note's photo under the same path, so the row is written once | [State](code-style.md#state) |

Choices made on the way, which stay:

- **The dialogs' saves join the one change at a time** (question 6f-1): while a dialog saves, the record buttons behind it grey, and a dialog sent while a composter drag saves says "Another change is still being saved".
- **A note keeps its id across its own form's edits** (question 6f-2): written again in a new form with the same words, it is the same note; edited in the same form after a lost answer, it is sent as a new request for the same note, which the database refuses as changed rather than writing a second one. Once the form has saved, the words it sent before are a new note's again.
- **The fill level** (question 6f-3): only its save moved; its readings stay loaded by the hook until Actual state's rebuild, so `useFillReadings` stays on the hand guards and the opt-outs. Stage 5's claim that it could write twice was half right: a form opened again reads the readings again, so the person sees the first one before saving another; the save now keeps its id while the form shows the same reading.
- **A save reads again with `refresh(mode)`** (question 6f-4), as before, not with marks, which would read the same queries twice.
- **The history's `revision` text and the records workaround** go to part 6g (question 6f-5), where the draft history joins the records query (done there; the revision stays for the upcoming work's own read).
- **A key names what the save sends**: the target's id and version and the details, and the document where one is sent (a copy, a rename, a correction, the draft save), because the database refuses an id sent again with other content. Before the part a dialog's key was the JSON of the whole action, whose work items the dialog makes afresh each time it opens, so a correction whose answer was lost, sent again after its dialog was closed and opened again, took a new id and was refused as changed. A guard found it; it is fixed, as are a copy, a rename and a draft recorded.
- **The stand-ins** of the UI tests learned the lost answer (`losing(request)`) and the replay of a known request id, as the database does, for six saves; the note's and the correction's ask what the database asks (`replayed`: the row's last request, with the same content).
- **A note's photo keeps its path** (F6 changed by the review): the photo is staged under an id kept with the note's, so the same file written again after a lost answer is the same request; an edit after a lost answer stages it again under a new id, so at most one file goes unused.

The review of the part (18 December; four readers, each finding checked by a second reader) found seven problems, all confirmed, which came to five fixes, made on the same branch, each code fix from a failing test:

- **A refusal drops its ids.** Kept until a success, a request's ids outlived a refusal, which wrote nothing and can never be replayed: a copy whose answer was lost, its draft edited since, was refused as changed on every later copy with the same name until a reload. Now only a save that may have been written keeps them (`mayHaveWritten`: no answer, or a gateway's answer with no code).
- **A note with a photo is replayed.** The key named the chosen file, but each form staged it at a new random path, which the database hashes, so a note written again after a lost answer was refused as a request already used, in that form for good.
- **A note form frees words it no longer owns.** It pinned its note id on every send, so words whose first send never arrived, followed by an edit that saved, kept the saved note's id: a new note with those words was refused as changed. It now pins only after a lost answer and forgets what it sent before once it saves (`forget(input)` on `useSave`).
- **Two stand-ins were kinder than the database**: the correction's replayed a refused attempt as a success, the note's replayed by id whatever it carried; and the transplant revision spent a lost answer meant for work done.
- **A line reference** of the workspace item named a line that had moved.


### Part 6g, done: the workspace's drafts through a query

On the branch `stage/6g-workspace-drafts` (18 December), each new behaviour and each new check from a failing test. It brought the counts down: raw setters on `workspaceTypes.ts` 13 to 6, and two hooks fewer on the setter hooks list (`useDraftList`, `useDraftSelection`); components over the props budget 23 to 22 (lint 279 warnings to 278). What it built, and where it is described:

| Built | Described in |
| --- | --- |
| The garden's drafts are a query (`draftsQuery`), read while the workspace is shown, on focus once a minute old and with each refresh; a save, a rename, a copy, a close and a removal put what they answered in its copy (`draftListed`, `draftUnlisted`); its failure is a `DataError`, worded where it shows; the draft the tab or the address names opens on the list's first answer, whoever read it | [Loaded data](architecture.md#loaded-data) |
| The open draft is held once, as opened and as last saved, with `draftOpened`, `openDraftSaved`, `openDraftGone` (the removal, the close in the list, the reload that finds it closed) and `bedOpened`; a ref only for the reads after an `await` | [Loaded data](architecture.md#loaded-data) |
| The garden's history is marked by the workspace when the events it shows change, and the draft editor's History panel reads it with the advice and the amendments, itself, while it is open and its editor shows; `useGardenRecords` takes no revision, only when the reader's records were last marked | [Loaded data](architecture.md#loaded-data) |
| One picker: `DraftPicker` calls its view hook and shows the choices, and `GardenDraftPage` takes whether the picker or a correction shows, and the picker as children | [Follow the code](architecture.md#follow-the-code) |

Choices made on the way, which stay:

- **A read of the list the store makes on its own** (question 6g-1) is as the work's: quiet, the list stays, and a failure shows only with nothing to show.
- **A draft closed or removed in another tab** (question 6g-2) shows so in the list after a focus; the editor stays open until its next save, which is refused as closed, as before, so a read on focus never takes the editor away mid-edit.
- **The history is marked by the events shown** (question 6g-3, changed twice): `eventSaved`, `eventRemoved`, and any read whose work shows other events (ids, versions and deletions compared with those last marked for), a refresh or the store's own read on a focus once the day has followed it (`showStoredWork`). The upcoming work of the Advice panel reads its review through `draftReviewQuery`, keyed by the events (`historyRevision`) since part 6zf.
- **The History panel reads the shared records** (question 6g-4); its own counter and effect went, and so did the workspace's request for them: the panel reads them while it is open and its editor shows. It says a read failed when its layouts were marked out of date since they were read, as the old panel did after a correction or a deletion; a read the store makes on its own fails quietly.
- **One picker** (question 6g-5): `DraftPickerChoices` folded into `DraftPicker`, so the user, the busy flag and the actions pass down two components, not three.
- **The list's named updates live in its own hook**, `useDraftList`, with the asked-read helpers shared with the work's in `utils/askedReads.ts` (G4 changed); `draftSaved` already named the editor's update, so the list's are `draftListed` and `draftUnlisted`.

The browser check of the part found that a draft's address, reloaded while the list could not be read, stayed on the list once Try again answered: a failed read ended the restore, as before the part, though the plan said the restore waits for the first answer. Fixed on the branch from two failing tests: the restore follows the list's first answer, whoever read it, so Try again and the store's own read on a focus both open the draft. It also found a planner bug that predates Stage 6 (Back from the planner asked about unsaved edits while a record's review was read), fixed in part 6l.

The review of the part (7 readers and checkers) confirmed 12 problems: 5 that changed what the person sees, and 7 small ones in comments and the guides. Each code fix came from a failing test, on the branch:

- **A copy made while the list's first read runs** was lost: the copy was not put in a list with no answer yet, and the refresh after it joined the first read, since the store replaces a read in flight only once there is data. A later read now stops a read in flight first (`readNow`).
- **Try again on the list** kept the alert and the button while it read. The asked failure goes while it reads again, and with no list to show the picker says Loading drafts…, as before the part.
- **The address while a draft waits to open** stayed on the last other page once the person came back to Drafts. It keeps naming the waiting draft only until the person opens the picker or another page; coming back to Drafts opens the picker, behind which the draft opens on the list's first answer, so the address now says Drafts, as before the part. The red test first asked for the waiting draft's address; tracing it showed the picker, so the test asks for the picker's.
- **The History panel's layouts** were not read again when the store's own read on a focus brought a record made elsewhere, a failed read after a correction or a deletion said nothing, and once History had been opened the layouts were read on every focus a minute apart, the panel closed or its page hidden. The marks, the failure and the panel's own read are the choices above.
- **Small ones:** a comment left from the removed `readDraftList`, four stale lines here, and no test for a draft closed in another tab (question 6g-2), whose first test had been swapped for a rename; two tests now check it.

### Part 6h, done: Actual state and the phone screens read values of their own

On the branch `stage/6h-workspace-screens-1` (18 December), each new behaviour and each new check from a failing test. It brought the counts down: raw setters on `workspaceTypes.ts` 6 to 3, two hooks fewer on the setter hooks list (`useWorkspaceRequests`, `useWorkspaceNotes`), one file fewer writing a save guard by hand (`useInspectionMoves`), inline object props 143 to 138 (lint 278 warnings to 273), and files that name `userId` 28 to 24, none of them a component's props. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| Hidden screens are kept in one place, `shared/ui/KeptScreen.tsx` (hidden, inert, the ids of their fields prefixed); React's `<Activity>` was tried and not taken | [Hidden screens](architecture.md#hidden-screens) |
| One today: every value drawn takes the shared clock's day (`useToday`), `latestRecorded(events, today)` has no default; a request works its day out when it starts | [Follow the code](architecture.md#follow-the-code) |
| `sameRecord(a, b)`, id and version, wherever "is this the latest record" is asked | [Follow the code](architecture.md#follow-the-code) |
| The day Actual state shows is read through one runner the inspection moves own (`useDayRead`): only the newest read's answer shows, and the refresh, the follow and the saves ask it whether the day moved on | [Follow the code](architecture.md#follow-the-code) |
| Actual state with its calendar, the phone recap and a phone's selection in the full calendar read values of their own (`types/workspaceScreens.ts`, built in `utils/workspaceScreens.ts`): the model's raw events and the refresh modes become commands named for what they do, the notes offer `closeNotes` and `noteChanged`, and `renderPlantStatistics` takes `{ value, loaded, incomplete }` | [Follow the code](architecture.md#follow-the-code) |
| The signed-in person is read where it is used: the draft picker, the planner's controller, the calendar beside Actual state, the gardens picker and the work calendar | [Follow the code](architecture.md#follow-the-code) |

Choices made on the way, which stay:

- **`<Activity>`** (question 6h-1) stops a hidden screen's effects; with Drafts and Actual state in it, four workspace tests failed, two of them because a hidden draft editor's checks stopped. The workspace needs that editor's bridge and its unload, sign-out and leave checks, so screens stay mounted, hidden by `KeptScreen`; the catalogue's sections still hide themselves by hand, each a labelled section.
- **One today** (question 6h-2): no visible disagreement was found before the change, since the clock's redraw already reached every part; the change is a clean-up, guarded by three midnight tests. A request still works the day out when it starts, and a form opened before midnight keeps its own date.
- **The latest record** (question 6h-3) is compared by id and version; a record replaced or selected by id stays by id. A correction now puts the record it saved into the work on screen at once (see the review below).
- **The day's read** (question 6h-4) is a runner, not a query per day: the day's reads are of four kinds.
- **The phone merge** (question 6h-5): only the recap's recent work joined `PhoneGardenWorkspace.tsx`. `PhoneRetry` has two users; `PhoneNoteSaved` there would put the workspace's file on the kit's list of status lines written by hand, and `StatusText` would change its colour.
- **The screens' values are built in `utils/workspaceScreens.ts`** from the controller's parts, not in `useWorkspaceScreens` (smaller choice H3): their commands come from hooks the controller calls after it.

The review of the part (18 December; four readers, each finding checked by a second reader; the reader of the day's read found nothing) confirmed 7 problems: 1 that changed what the person sees, and 6 small ones. All were fixed on the branch, each code fix from a failing test:

- **Right after Correct record on today's record**, Actual state took away its note and composter actions until the work was read again: the record shown had its new version, the work on screen the old one. The correction now puts its record into the work at once, as the plant outcome and composter saves do (`tests/ui/actual-state/corrections.test.mjs`); the plant outcome is offered on it at once too, which before the part waited for the read.
- **The midnight tests** read the actions with the calendar open, where the day's actions never show, and took a completed day's mark, already there before midnight, for the calendar's today. They now read the day the calendar marks as today and the actions with the calendar closed, and the garden opened after midnight must offer what the garden left open does.
- **Small ones:** the planner's `ReviewSchedule` still took the user as a prop (its controller reads it now); three guide sentences (which screens `KeptScreen` hides, when `ScreenShownScope` is false, which parts each screen's value has) and `KeptScreen`'s comment on what reads a screen's name.

### Part 6i, done: every workspace screen reads a value of its own

On the branch `stage/6i-workspace-screens-2` (18 December), each new check from a failing test; the moves are guarded by the tests that were there. It brought the counts down: raw setters on `workspaceTypes.ts` 3 to 0 (the file left the list), two hooks fewer on the setter hooks list (`useCorrection`, `useFullCalendar`), two files fewer drawing a button by hand (`PlanDraftPrompt` and `TimelineFeedback`, merged into the page), inline object props 138 to 134 (lint 273 warnings to 269), screens that take the whole workspace 8 to 0, and hooks that take it 11 to 0. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| The correction and the full calendar offer named updates: `correctionOpened(event)`, which makes the editor's key, `fullWorkChanged()`, `fullSelectionShows(value)` and `fullSelectionClosed()` | [Follow the code](architecture.md#follow-the-code) |
| `pickerOpen` is gone: `active` alone says another page covers the garden, which it always mirrored | [Follow the code](architecture.md#follow-the-code) |
| The drafts screens (`types/draftScreens.ts`, built in `utils/draftScreens.ts`), the full calendar with its overlay, the planner alone, the open dialog and the page read values of their own; `WorkspaceScreen` is gone, and the controller returns what the page draws itself, the screens' values and the page the headers read (`{ page, screens, header }`) | [Follow the code](architecture.md#follow-the-code) |
| `GardenTimelinePage.tsx` holds the error banner, the prompt to choose a draft to plan in and the discard sheet; the banner's and the prompt's buttons are the kit's links | [Follow the code](architecture.md#follow-the-code) |
| `Workspace` is gone: the steps, each action hook and `useWorkspaceScreens` take a `Parts` type of their own, so each file says what it reads | [Follow the code](architecture.md#follow-the-code) |

Choices made on the way, which stay:

- **What takes `Workspace`'s place** (question 6i-1): a `Parts` type per hook, picked from the state's and the steps' types; the controller still builds one value, so nothing in behaviour or in the hooks' order changed. The state-only hooks were not folded into the owners of their rules (the item below).
- **The page** (question 6i-2) draws `{ page, screens, header }`; the headers still read `header` through a page context, with the banner and the prompt the page adds (part 6j replaced it with a value).
- **`pickerOpen`** (question 6i-3) was removed, not renamed `covered`: every screen already read `active`.
- **The full selection** (question 6i-4): `fullSelectionShows(value)` changes the selected activity only while one is selected, as the update it replaces did.
- **Named parts.** The props budget counts the members of a part typed in place, so a larger screen's data and commands are named types (as 6h's `InspectionData`). The planner's heading is a part of its own: the React Compiler takes an object a ref is read from for a ref, and refused the planner with the heading among its commands.
- **The kit's links** in the banner and the prompt look a little different from the buttons they replace: the kit's underline offset, rounded corners, a minimum width, half opacity and a not-allowed cursor while Refresh is disabled, and the kit's green focus outline. The banner's alert is still written by hand, since a test reads its button inside the alert, so `GardenTimelinePage.tsx` took `TimelineFeedback.tsx`'s place on the list of status lines.

The review of the part (18 December; four readers, each finding checked by a second reader; the readers of the named updates and of the full calendar and page found no behaviour change) confirmed 3 small problems, all sentences: the drafts types' header claimed four parts for every screen, the planner's Back comment said it closes only once saved, and the guide said every hook of the controller takes a `Parts`. All were fixed. The browser check (drafts opened, renamed, copied, closed and reopened; a correction through the discard sheet; a record from the full calendar; the catalogue and back; a phone's sheet of draft actions and its planner) found one gap that predates the part: the item "A record made in the full calendar does not reach Actual state" below.

### Part 6j, done: the workspace header, one hook and two layouts

On the branch `stage/6j-workspace-header` (18 December); the moves are guarded by the tests that were there, and no list grew. It brought the counts down: components over the props budget 22 to 20 (`PhoneWorkspaceHeader`, `DesktopWorkspaceHeader`), non-null assertions 47 to 46 (the phone inspection header's `context.back!`), inline object props 134 to 125 (lint 269 warnings to 257), the files that write the theme chip and the menu side by side 11 to 2 (besides `HeaderMenu` itself), and the places that hand the menu the workspace's calendar 7 to 0. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `hooks/useWorkspaceHeader.ts` works out the header's view (title, the line under it, the way back, the controls) from the workspace's page and what the screen asks; `PhoneWorkspaceHeader.tsx` and `WideWorkspaceHeader.tsx` place it, and a bed opened from a phone's recap is the phone layout without controls. `WorkspaceHeader.tsx` and `DesktopWorkspaceHeader.tsx` are gone | [Follow the code](architecture.md#follow-the-code) |
| The page context is gone: the workspace builds `HeaderPage` (data, commands, notices; `types/workspaceHeader.ts`), and the four screens that draw a header hand it on; `WorkspaceError.tsx` and `PlanDraftPrompt.tsx` draw the notices wherever they show | [Follow the code](architecture.md#follow-the-code) |
| `shared/navigation/HeaderMenu.tsx`: the theme chip and the menu, at the end of the page headers that have both (three place them themselves, named in the guide) | [Code style](code-style.md) |
| The menu finds the garden's way to the calendar in `shared/navigation/CalendarOpenerScope.ts`, which the garden's page provides; `onOpenCalendar` left the menu's options, the headers, the planner and the phone screens | [Follow the code](architecture.md#follow-the-code) |

Choices made on the way, which stay:

- **Where the menu finds the calendar** (question 6j-1): a scope the garden's page provides. Every menu inside a garden now opens the calendar through the workspace's steps (save the open draft, close the dialog, end a correction); the notes screen's menu, which went to the calendar at once, is the one that changed, and nothing a person sees did.
- **How the header reaches the page** (question 6j-2): a value, handed by the screens; `renderHeader` is a closure each screen makes on each render, as its other values are.
- **The phone's recap-bed header** (question 6j-3): the phone layout without controls, with the line under its title and no focus key, as before; it still leaves the menu's Calendar on while the workspace is busy, as it always did.
- **The wide header's compact actions** keep the theme chip inside the menu on a narrow window, so that header does not use `HeaderMenu`; the authentication shell, which draws its own actions or the menu, does not either.
- **The shell's `onOpenCalendar`** still reaches the workspace; part 6k named it among the shell's actions (`ShellActions`).

The review of the part (18 December; four readers, each finding checked by a second reader; the readers of the header's view, of the two layouts and of the page and the calendar's scope found no behaviour change) confirmed 6 small problems, all sentences: the hook's header and the `plain` type said the recap's header goes back to a bed (it goes back to the recap or to the garden), the Tools-sheet comment said every control closes the sheet (the screen's own actions leave it open), the wide header's comment left out the correction over a bed, the guide still said the page's own value holds the banner and the prompt, and the style guide's `HeaderMenu` rule named no exception. All were fixed. The browser check (Actual state, a draft, a bed in a draft and a correction, each header with its Back and the menu's Calendar; on a phone the recap's bed, the drafts list, a draft's Tools sheet, the notes screen's menu) found one gap that predates the part: the item "On a phone, Calendar from the notes screen leaves the notes open" below.

### Part 6k, done: gardens and Back

On the branch `stage/6k-gardens-and-back` (19 December); each new behaviour started from a failing test, the moves are guarded by the tests that were there, and no list grew. It brought the counts down: components over the props budget 20 to 18 (`GardenTimelinePage`, from 14 props to 4; `GardensPicker`, from 9 to 8), non-null assertions 46 to 45 (the shell's `store.active!`), inline object props 125 to 123 (lint 257 warnings to 252), files left out of the compiler 36 to 34 (`useGardens`, `WorkspaceNavigation`), hooks that hand out a setter 32 to 31 (`useWorkspaceDestination`'s `setPicking`) and save guards written by hand 25 to 22 (the picker, `useGardens`, `WorkspaceNavigation`). What it built, and where it is described:

| Built | Described in |
| --- | --- |
| The garden picker draws its own Sheet (title, full height on the form, not closable while busy) and owns both saves, choosing and creating; `GardenCreateForm` takes the creation's `Save`. Its list read is one value, read through an effect event; its failure is kept as a `DataError` and worded while rendering | [Follow the code](architecture.md#follow-the-code) |
| The shell's list is one value (`closed`, `gardens`, `newGarden`) with `openList` and `closeList`; the workspace takes `{ garden, active, shell, fullCalendar }`, with `ShellActions` and `FullCalendarFrame` named in `workspaceTypes.ts` | [Follow the code](architecture.md#follow-the-code) |
| The leave prompt answers through `useSave`, its pending and failure one value; `useGardens` loads without `finally` | [Follow the code](architecture.md#follow-the-code) |
| `DeleteGardenDialog` keeps one value, the offer (`delete` or `reload`), with its words in a table | [Saved gardens](saved-gardens.md) |
| Back between gardens: choosing or creating a garden while one is open adds an entry; a Back or Forward to another garden's entry takes the open garden's steps first (the `browserGarden` row: the prompt for the forms, the draft save, the correction) and then opens that garden as on a reload, on its calendar for a calendar entry. `useGardens` hears the move from the store (`useAddressChange`), not from an effect | [Addresses](architecture.md#addresses), [Saved gardens](saved-gardens.md) |
| The address store keeps a move let through while it undoes a held one, drops one let through after the person went on to a new entry, and puts a place asked for while it asks or on the way back on the entry the held move left | [Addresses](architecture.md#addresses) |
| From the catalogue kept over the open garden, a Back or Forward to another garden's entry, and the catalogue's own Back when the entry before it is another garden's, show the open garden again in the catalogue's entry: its steps could not ask behind the catalogue | [Addresses](architecture.md#addresses), [Saved gardens](saved-gardens.md) |

Choices made on the way, which stay:

- **Back between gardens** (question 6k-1): choosing or creating adds an entry; Back and Forward switch gardens after the open garden's checks; pages inside a garden keep replacing; another garden's calendar entry shows that garden's calendar.
- **How the other garden opens on Back** (question 6k-2): as on a reload of its address, with a moment of "Loading your gardens"; a garden gone or not shared says so, and a failed read offers Retry.
- **Where the creation's pending lives** (question 6k-3): the picker owns the creation's save and hands it to the form.
- **Choosing with no garden open** (after a delete, or a missing garden) takes the entry's place, as before: there is nothing behind it to return to.
- **The steps of a Back to another garden** are the list's row without the forms (the prompt asked first): the draft save, then the correction.
- **A garden opened again by Back** reads its data afresh, as one chosen again from the list does.
- **The reference tests of the create form** render it through a small owner of the save in their modules file.
- **The delete dialog still reports its pending** to the settings section: that is the settings flag of part 6d (item "Children copy their state up" below).
- **Back reopens the list as it was left**: the list or the new garden's form, through the one remembered value.
- **From the catalogue, Back to another garden's entry shows the open garden again** (from the review): the garden then holds the catalogue's entry and its own, so one more Back stays in it before the other garden opens.
- **A step the workspace refuses while another change is saved says so** (from the review): "Another change is still being saved. Try again in a moment.", with the Refresh every workspace error offers.

The review of the part (19 December; four readers, each finding checked by a second reader, 8 agents) confirmed 11 problems, each fixed from a failing test. From the catalogue kept over the open garden, a Back or Forward to another garden's entry, and the catalogue's own Back when the entry before it was another garden's, switched gardens without the open garden's steps, so a changed correction or an unsaved draft was lost, and the guides said the steps always ran. A garden chosen from the list while a Back's read ran was replaced when that read answered; while it ran, the garden left still counted as open, so the menu's Gardens opened it again; after it failed, a garden chosen from the list opened nothing. A held move let through after the person had chosen another garden went from the new entry. A Back refused while another change was saved was dropped without a word. A second Back while the leave prompt saved reset its save: Stay came back on, and a refused save said nothing. In the garden list, a failed choice outlived Refresh and hid a newer failure, an old failure stayed when a choice or a new garden started (a failed creation said it twice), and the list turned into the form by itself when a read found no garden. And the test of a Back after a failed draft save did not check that the Back saved.

The browser check (two gardens: choose, Back, Forward and a jump to the other garden's calendar; a changed form, Stay and Discard; a correction; the catalogue over a correction; the list open on a typed new garden; a draft save failing offline; on a phone, Back from the catalogue to the list) found two bugs the tests had missed, each fixed from a failing test of the store. Back from a correction to another garden left the person on the second garden, because the correction's own address change was written into the first garden's entry while the store was undoing the held move; and, after the review's fixes, the address the open garden asks for as it holds a move from the catalogue went on the other garden's entry, not the catalogue's. The store now makes both on the entry the move left. It also showed that the garden list stays open over the garden a Back opens; that stays, and is in Stage 5, "Back and the open garden".

### Part 6l, done: the planner's requests through one runner

On the branch `stage/6l-planner-runner` (19 December); each new behaviour started from a failing test, the moves are guarded by the tests that were there, and no list grew. It brought the counts down: area pairs on a circle 20 to 19 (move M3), files left out of the compiler 34 to 29 (`useDraftSave`, `useRecording`, `useScheduledEdits`, `useScheduling`, `useUnplan`), save guards written by hand 22 to 16 (those five and `PlanDraftStatus`), raw setters in `plannerContext.ts` 4 to 0 and in `planDraftTypes.ts` 17 to 15, and hooks that hand out a setter 31 to 30 (`usePlanCards`). What it built, and where it is described:

| Built | Described in |
| --- | --- |
| Move M3: `ReviewSchedule` draws the record dialog of Record done through `recordDialog`, which `WorkspaceActionForm` fills with `TimelineDialog`; planning imports nothing of Actual state, and the layers test says so | [Follow the code](architecture.md#follow-the-code) |
| `usePlanRunner`: the planner's requests one at a time on one `useSave`, each save's id kept with the person's store until it succeeds or is refused (`sendWithKeptIds`, shared with `useSave`), the failure kept as a `DataError` and worded while rendering; the eight request blocks and the two Refresh buttons go through it | [Follow the code](architecture.md#follow-the-code), [State](code-style.md#state) |
| The review read after Record done is a read: the plan waits for it, Back to draft asks nothing for it, and with other rows changed the leave prompt's Save waits for it | [Follow the code](architecture.md#follow-the-code) |
| `loadOwnPlannedTask` and `loadOwnPlannedTransplant` (`planning/api/plannedTaskRepository.ts`) read a planned activity again before the plan changes it, in place of four copies of the check | [Follow the code](architecture.md#follow-the-code) |
| The planner's statuses ("was scheduled", "was recorded") are a key and a title, worded while rendering, as its failures are | |
| The cards change what they show through named actions (`showSowing`, `showTransplantDay`, `changeScheduledBatch`, `clearScheduledEdit`, `fail`) in place of four setters | [Follow the code](architecture.md#follow-the-code) |

Choices made on the way, which stay:

- **The record dialog** (question 6l-1): handed down as a function from the workspace, not moved into planning.
- **The planner's request ids** (question 6l-2): kept with the person's store, as `useSave` keeps them, and dropped after a refusal; a planner closed after a lost answer and opened again sends the same request for the same key.
- **The review read after Record done** (question 6l-3): the planner stays disabled while it runs, but it leaves nothing to save.
- **The planner's statuses** (question 6l-4) follow a language switch, as its errors do.
- **A press while a request runs** is still ignored without a message (the buttons are disabled once the screen draws); the runner answers it as busy.
- **The planned-task read** is a repository of the planning area, beside the records it reads through, as each feature keeps its reads in `api`.
- **One baseline helper**, the last piece of the runner's follow-up, goes with the plan reducer below (part 6n), where save, refresh, Unplan and adopt become commands.

The review of the part (19 December; four readers, each finding checked by a second reader, 8 agents) confirmed two problems, both in the read after Record done, each fixed from a failing test: with other rows changed, the leave prompt opened during that read offered Save, which could not start and said "Unable to leave"; and the read cleared the failure the record had just left, so "This browser could not save your Plan edits" no longer showed. It also corrected two sentences of the code style guide (where the planner's request ids come from, and an example of a ref written through a returned function that no longer exists). A finding that Record done could open while a schedule ran was refuted: the store tells the screen of a running request in a microtask, before a second press can land.

The browser check (a double click on Schedule, a schedule whose answer was lost sent again, an error then a switch to Italian, Back to draft at once after Record done) found nothing more.

### Part 6m, done: the planner view in one call

On the branch `stage/6m-planner-view` (19 December); each new behaviour started from a failing test, the moves are guarded by the tests that were there, and no list grew. It brought the counts down: non-null assertions 45 to 43 (`planPositions.ts`, `planReview.ts`), and the planner's two view hooks to one. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `planView(input)` in `domain/activities/planView.ts`: the rows with the seedbed changes on them, the hidden rows under a focus, the position plans, the list and its groups, the calendar, the sowings and transplants they supply, and the timings, in one call; `usePlanView` calls it once, then loads the amendment data its scopes ask for, and the list and the calendar read what it returns | [Follow the code](architecture.md#follow-the-code), [Layers](architecture.md#layers) |
| `tests/architecture/deep-modules.test.mjs`: the 19 functions of eight files that only `planView.ts` calls, and a failure when another file under `src` imports one, by name, by namespace, by a star export or by a dynamic import | [Layers](architecture.md#layers) |
| The rows this browser keeps are read as they stand on each draw (`useSavedDraftPlan`, on `useSyncExternalStore`), and a write draws the planner again; part 6p took the rows out of the browser, and this hook with them | [Follow the code](architecture.md#follow-the-code) |
| Unit tests of `planView` for the hidden rows under a focus, the counts and a green manure cut in the list and on the calendar | |

Choices made on the way, which stay:

- **The parts' unit tests** (question 6m-1) stay on their parts, where a small input pins each edge case, and the new tests call `planView`; the check above, not the exports, keeps the app on the one entry. The row helpers of `plannerRows.ts` and the keys stay shared with the hooks.
- **The groups and the calendar** (question 6m-2) come from `planView`; the list and the calendar only draw them.
- **The rows kept in the browser** (question 6m-3) are read by the hook and passed in, until part 6p; the domain stays without storage.
- **The seedbed's transplant options** (question 6m-4) are worked out by the hook from the beds, once per change of the beds, and passed in.
- **One hook**: `usePlanRowsView` and `usePlanTransplantView` are one `usePlanView`, and their two view types one `PlanViewState`. The amendment scopes come out of `planView`, so the two loads they decide follow the call.
- **The two `!`** became guards that return nothing for a row with no place or no crop, which the rows never reach.

The review of the part (19 December; four readers, each finding checked by a second reader, 7 agents) confirmed one bug, fixed from a failing test: under a focus, the hidden rows read the browser's saved rows inside the call the React Compiler caches, so an Unplan that wrote storage and then failed left them with their old days until another input changed. It also confirmed that the deep-module check missed namespace, star, dynamic and suffixed imports and names after a comment, that `planView.ts`'s header and the guide claimed more than the check covers, and that a test named for the list did not check it; each is fixed. Findings that the hidden-row and schedule assertions miss mutations were refuted as coverage already missing before the part.

The browser check (a plan opened from an advice article, focused on one crop; its planting method switched to Transplant; the whole draft) gave the same rows, options and timings as part 6l.

### Part 6n, done: the plan's model and its reducer

On the branch `stage/6n-planner-reducer` (19 December); each new behaviour started from a failing test, the moves are guarded by the tests that were there, and no list grew. It brought the counts down: setter members 15 fewer (`planDraftTypes.ts` leaves the list), hooks that hand out a setter 3 fewer (`usePlanRows`, `usePlanStatus`, `usePlanProgress`), functions inside a component over 50 lines 9 to 5, non-null assertions 43 to 41, and one compiler opt-out fewer. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `planReducer(model, event)` in `planning/utils/planReducer.ts`, over one `PlanModel` (`types/planModel.ts`), with unit tests for every event; `usePlanModel` holds it, and the three state hooks are gone | [Follow the code](architecture.md#follow-the-code) |
| Save, refresh, unplan and adopt as commands: each works out the rebuilt plan and sends one event with it; the refresh's rebuild is a pure function, `refreshedPlan` in `planning/utils`; the two `!` are guards | [Follow the code](architecture.md#follow-the-code) |
| `activityKey` names a proposal's type, place and crops, and for each change the bed and area it touches, whether it adds or removes them, and the crops or mulch materials it puts in place, never their values; a refreshed row still compares the values and takes the new ones | |
| The planting-method select: a round trip through "Direct sowing" keeps a crop's sowing managed in the planner when the plan sows it by hand for that area (`plannedEstablishment`) | |

Choices made on the way, which stay:

- **The reducer** (question 6n-1) lives in `planning/utils`: it holds screen state (the notices, the record dialog), so it is not domain.
- **The cards' state** (question 6n-2) stays a hook of its own, `usePlanCards`: what a card shows is not the plan.
- **Rows kept under the old key** (question 6n-3) are dropped, not read once and written again: part 6p moves the rows to the database and does not carry browser rows over, so what is lost is the day and notes of an unscheduled row, in one browser.
- **The planting-method select** (question 6n-4) still saves on change; the mark follows from the plan's sowings made by hand.
- **Three changes from before**, each where the code said it meant them: adding a row clears "saved"; the draft kept as it was clears the refused rows; and after a record, the position rows that no row plans go into the rows and the baseline as the same rows, so Record done leaves nothing to save (on 6m the baseline took copies with new ids, and Save showed).

The review of the part (19 December; four readers, each finding checked by a second reader, 8 agents) confirmed that the stable key went too far: a basil planting, a green manure and a clearing of one area shared a key, and so did mulch laid and removed and the beds of a whole-garden layout, so a row kept in the browser for one could open on another; and a refreshed sowing kept its old seed count, which the database refuses on Schedule. It also confirmed that the planting-method fix marked an area's link for a sowing made by hand for another area, and a stale comment. Each is fixed, from a failing test where it is behaviour. The shared position rows after a record were confirmed as a change from 6m and are the third change above. Findings that the hook's call of `plannedEstablishment` has no UI test and that a fixture had the wrong shape were refuted as gaps, not faults; the fixture is corrected.

The browser check (a plan opened from an advice article, focused on one crop; its planting method switched to Transplant; the whole draft) gave the same plan as part 6m, and Transplant, Direct sowing and Transplant again gives the plan of one switch. The order of the list after the switch follows the areas' random ids, on 6m as well.

### Part 6o, done: the planner screen's values

On the branch `stage/6o-planner-screen` (19 December); each new behaviour started from a failing test, the moves are guarded by the tests that were there, and no list grew. It brought the counts down: components over the props budget 18 to 15 (`ReviewSchedule`, `DraftActivityPlanner`, `DraftActivityGroups`), object literals passed as props 123 to 121, non-null assertions 41 to 40, files left out of the compiler 2 fewer (`ReviewSchedule`, `usePlannerFocus`) and files with raw buttons 1 fewer (`DraftCalendar`). What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `usePlanDraftController` returns the planner the cards read and one part for each component of `ReviewSchedule` (`types/planScreen.ts`): the status, the list, the actions, the calendar, the seedbed and the record dialog; the planner's props are what it is opened for and what it tells (`PlanOpenedFor`, `PlanDraftEvents`) | [Follow the code](architecture.md#follow-the-code) |
| Two contexts, what the planner shows and what it does (`PlannerView`, `PlannerActions`), read with `usePlannerView` and `usePlannerActions`; the two cards that only act read only the actions | [Follow the code](architecture.md#follow-the-code) |
| The card a moved or first activity opens is worked out where the change is made (`utils/cardOpening.ts`) and turns in the same update; the focus follows in that commit's layout effect, and the two effects are gone | [Follow the code](architecture.md#follow-the-code) |
| `entriesByDate` (`shared/units/days.ts`) groups the entries of every planner calendar, and `useShownMonth` keeps the month of the date advice and of a transplant card | [Follow the code](architecture.md#follow-the-code) |

Choices made on the way, which stay:

- **Object props:** the screen's parts took them only 123 to 121; 7 are left in planning, and the rest are in the layout editor (54), the workspace (32) and Actual state (21), which their own steps rebuild.
- **The two contexts change together for now:** both are built in the render that builds the scope edits, which are new on each render, so a card renders as often as before; the split pays off once those edits are stable (the plan reducer's commands, step 16).
- **One change from before, on purpose:** a transplant card stays on its month when its day is cleared; before, it went back to the month of its suggested day, or of today.
- **The Unplan test** compares the whole seed plan again, seed counts included, as Stage 2's fix allows.

The review of the part (19 December; four readers, each finding checked by a second reader, 8 agents) confirmed that the list's bed groups and the calendar's place names read the review the planner opened with, so after Record done they kept a bed the new record no longer has until the plan opened again; and that the agenda's activity link, now the kit's link, did not shrink, so a long title ran out of its day. Both are fixed from failing tests, the second with a browser smoke test. It also confirmed that this document still named one context value and `usePlanner`; the rename rows below are corrected. A finding that the effects item below still listed the focus was refuted as early, since this section is where it is corrected.

The browser check (a new activity focused, and still focused when moved to another bed; the calendar's month kept through notes and a new day; typing in a row's notes) gave the same as part 6n: typing costs 6.5 ms a key on both, and choosing another type takes the calendar to the month of the activity's date on both.

### Part 6p, done: the plan's rows saved with the draft

On the branch `stage/6p-planner-rows` (19 December); each new behaviour started from a failing test, the moves are guarded by the tests that were there, and no list grew. It brought the counts down: browser storage modules 3 to 2 (`draftPlanStorage.ts` is gone, with `useSavedDraftPlan`), values built ahead 2 to 0, components that import data 1 fewer (`DraftActivityPlanner`), casts 57 to 55, and the circle of areas 8 to 6, with 19 pairs on a cycle to 10. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `useDraftPlanReading` reads the draft's review and the rows saved with it together, with one retry for both, and keeps the draft it read for; the planner draws what it returns | [Follow the code](architecture.md#follow-the-code) |
| The rows as last saved (`stored: { version, rows }`) are part of the plan's model, set at the opening and by each save's answer; the opening, the refresh, Unplan, adoption and the hidden rows of a focus read them there, so nothing reads storage while drawing | [Follow the code](architecture.md#follow-the-code) |
| Each of the four writes saves the whole list with `saveDraftActivities`, through the plan's runner, at the list's version; a list another tab or member saved since says "Someone changed this plan" and offers **Reload plan**, which reads the review and the rows again for the draft the plan shows now and opens it anew | [Schedule a draft](activities.md#schedule-a-draft), [The workflow guide](data-lifecycle.md) |
| Recording the whole draft empties the list and removing the draft removes it, in the database; the two clears of the workspace are gone | [History](history.md) |
| Move M4: `DraftHistoryButton` and `DraftHistoryScope` in `layout-editor/garden`; `drafts` and `actual-state` left the `knot` list | [Layers](architecture.md#layers) |

Choices made on the way, which stay:

- **The stored list** (question 6p-1) lives in the plan's model, not in a query: the commands already rebuild the model, and the follow-up asked that nothing read storage while drawing.
- **The read at the opening** (question 6p-2) is one hook for the review and the list, so the two belong to the same moment; a query could read the list again while the plan is open.
- **A rows save that fails after the draft saved** (question 6p-3) leaves the draft saved and shows the failure; the next save sends the rows again with the same request id.
- **A stale list** (question 6p-4) offers Reload plan, which loses the unsaved row edits, as a stale draft does; the two lists are not merged.
- **Old browser rows** (question 6p-5) are dropped, and their key is left in the browsers that had it.
- **The two conflicts apart:** the database refuses a stale list and a draft saved elsewhere with the same code; the plan reads the list's version to tell them apart, and only a moved list offers Reload plan.

The review of the part (19 December; four readers, each finding checked by a second reader, 8 agents) confirmed two bugs, each fixed from a failing test: Reload plan read the draft the plan opened with, so after the plan had saved the draft it was refused, or opened an old version whose every save was refused; and a draft saved elsewhere since the plan opened was reported as a changed plan, with a Reload plan that could not help. It also confirmed that the Reload test passed with a broken reload (the other member's list was empty and nothing was saved after it), and that four docs, nine comments, the storage check's header and this document still said the rows stay in the browser; each is corrected. A finding that the stand-in for the rows save does not replay a request id was refuted as older than the part: the stand-in did not replay before it either.

The browser check (the rows after a reload and for a second member, with no plan keys in the browser; two tabs, the conflict and Reload plan; the whole draft recorded; and after the review, a seedbed sowing saved from the plan while another tab saved the rows, then Reload plan, and a draft saved elsewhere) passed on the branch. On 6o the second member sees no rows, and on the branch before the review's fixes Reload plan ended in "Someone changed this. Reload and try again." It found the sowing dialog above, under "Planner and calendars".

### Part 6q, done: Actual state's panels in one reducer

On the branch `stage/6q-actual-state` (19 December); each new behaviour started from a failing test, the moves are guarded by the tests that were there, and no list grew. It brought the counts down: object literals passed as props 121 to 116, files left out of the compiler 2 fewer and hand-written save guards 2 fewer (`PlantOutcomeForm`, `useDialogSave`), files typing a raw setter 1 fewer and hooks handing out setters 2 fewer (`useInspectionPanels`, `useDialogSave`). What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `useInspectionPage` holds the page's panels in one reducer of named events (`utils/inspectionPanels.ts`, unit tested in `tests/unit/actual-state`) and builds, in each render, what the page shows (`InspectionShown`) and what it does (`InspectionCommands`, `utils/inspectionCommands.ts`); `useInspectionScene`, `useInspectionPanels`, `useBedTool` and `inspectionActions.ts` are gone, and so is the new composter's ref | [Follow the code](architecture.md#follow-the-code) |
| Two contexts, what the page shows and what it does, read with `useInspectionShown` and `useInspectionCommands`, which throw without a page above; the 11 parts that took the page's whole value read what they draw | [Follow the code](architecture.md#follow-the-code) |
| The timeline dialog and the plant outcome form save through `useSave`, the failure a value worded while drawing; a second press while one saves is answered busy; `DialogButtons` and `DoneConfirmation` are private parts of `TimelineDialog.tsx`, and `useDialogSave` is gone | [Follow the code](architecture.md#follow-the-code) |
| `OpenItemNotes` and `SavePlantOutcome` left the domain for `actual-state/types/inspectionPage.ts` | [Layers](architecture.md#layers) |

Choices made on the way, which stay:

- **The reducer's tests** (question 6q-1) are in `tests/unit/actual-state`, as the plan reducer's are in `tests/unit/planning`.
- **The reset on another inspection** (question 6q-2) stays during drawing, on the record or activity, its kind, the day, the view and a composter opened from the phone's recap, through one `sceneChanged` event; keying the page on them would draw the canvas afresh. The bed's tool and its note area start afresh with another bed, area or record (`bedChanged`), so A, B and A again starts afresh.
- **The parts read two contexts** (question 6q-3), as the planner's do; both change together for now, because the page builds its commands again when its props change.
- **`TimelineSelectionActions`' `variant` prop, the planned sowing and the outcome hook** (questions 6q-4 and 6q-5) go with the read-only body of part 6r, which changes their callers.

The review of the part (19 December; four readers, each finding checked by a second reader, 8 agents) confirmed that the architecture guide's new row said every panel starts afresh on another day or view, and that each command is one event or one call, neither of which is so; that two rows below still named the dialog's deleted save hook and its merged parts; and that one assertion of the reducer's tests could not fail. Each is corrected; the assertion now runs on the refusal, and fails on a reducer that keeps a refusal through a retry. It also found a refusal kept from before the part: after a removal was refused, Add composter showed it; it is fixed from a failing test. Findings that a reducer test does not see a panel left open, that the double-press test counts the workspace's guard, and that `InspectionCommands` is a new doubled name were refuted: a UI test sees the panel, the test fails on the dialog's own guard, and the name is the plan's, while a doubled name of the same list went with `inspectionActions.ts` (the table below is corrected).

The browser check (a bed selected and its summary; Garden settings, More and Escape; the day's calendar, refresh and a note; a record deleted with two presses; a composter added, opened, edited, moved and removed; the phone's recap opening a composter; planned work rescheduled, moved back and recorded done with two presses) gave the same page, step by step, as part 6p, and the work was recorded once.

### Part 6r, done: one read-only inspection body

On the branch `stage/6r-inspection-body` (19 December); each new behaviour started from a failing test, the moves are guarded by the tests that were there, and no list grew. It brought the counts down: object literals passed as props 116 to 108, hooks handing out setters 2 fewer (`useOutcomeMode`, `usePlantPicking`, both gone), areas in the import circle 6 to 5 (`composters` left it) and area pairs on a cycle 10 to 8. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `InspectionBody` draws one day read-only for the page and the calendar's preview: completed work, a planned sowing's seedbed lines (the preview's), what a transplant placed, a planned transplant's positions, then the bed, the garden or why neither can be drawn, as three slots the page and the preview fill with their own; the rules come from `inspectionWork` (`utils/inspectionFocus.ts`), `plannedSowing` and `missingMessage` (`utils/gardenInspection.ts`) | [Follow the code](architecture.md#follow-the-code) |
| A recorded bed is one core, `useRecordedBed` (camera, plan, the area picked and its counts), and two shells: the page's `InspectedBed` with its panel, `InspectedBedPanel`, and the preview's `ReadOnlyBed` with its aside | [Follow the code](architecture.md#follow-the-code) |
| The plant outcome is one hook, `usePlantOutcome`, over `outcomeReducer` (`utils/plantOutcome.ts`, unit tested in `tests/unit/actual-state`), with named actions; the outcome parts take it whole | [Follow the code](architecture.md#follow-the-code) |
| `TimelineSelectionActions` takes one `variant` (`calendar`, `panel`, `phone`, `sheet`) and `canEditLayout` | [Follow the code](architecture.md#follow-the-code) |
| Move M6: the camera and the garden viewport are the area `canvas`, which imports no other area | [Layers](architecture.md#layers) |
| The area canvas is one file again: its overlays and prop groups are in `AreaPlanCanvas.tsx`, its edit handlers optional, so read-only callers pass none; `BedInspectorPanel` is `InspectorPanel` | [Follow the code](architecture.md#follow-the-code) |

Choices made on the way, which stay:

- **The planned sowing is one rule** (question 6r-1): `plannedSowing`, read in the four places; the union stays, since a `sowing` kind would join 23 checks of `planned` in 14 files, and a missed one would drop Done or Reschedule from a sowing.
- **The preview says what the page says** (question 6r-2): a recorded transplant says its positions are the planned arrangement in both.
- **The body takes slots, not options** (question 6r-3): the bed, the garden and the page's frame for the missing message, since the page's bed and garden carry notes, outcomes and composters the preview has not; the body holds only what both draw.
- **The outcome is a reducer behind one hook** (question 6r-4): `outcomeReducer` in `utils`, unit tested, as in parts 6n and 6q. Its mode lives in the page's shell only: the preview never records, so `useRecordedBed` has no outcome and `useInspectedBed` adds it.
- **The camera is the area `canvas`** (question 6r-5): `features/canvas`, which imports no other area.
- Besides the questions: the flag is `canEditLayout`, the name the renames table below gives, not the plan's `ownGarden`; and the page and the preview say the same of a day with nothing to draw, the preview's wording (a bed read on a day before any record no longer says the bed is not in the layout).

The review of the part (19 December; four readers, each finding checked by a second reader, 7 agents) confirmed that the page drew a planned sowing's seedbed lines in the garden view, where it had said the day was being read and, after a failed read, offered the drafts; and that the React Compiler no longer kept a bed's planting while the camera or the area picked changed, nor the outcome's picked area while the form was typed in, though the comments said it did (drawing a bed's plants takes about 18 ms for 20,000). Each is fixed from a failing test; the compiler's tests compile each hook with the app's settings and read the cache check in front of the call. A finding that the architecture guide's row ended in a bare file name was refuted: the fragment was older than the part.

The browser check (the full calendar's preview of a record, its garden and its bed, of a planned seedbed sowing and of a planned transplant; the phone's activity detail and its preview; each canvas's zoom, Fit, Focus and pan, in Actual state, the preview and the garden and bed editors) gave the same page and the same camera, step by step, as part 6q. It could not reach a picking: a transplant of twelve plants recorded today leaves the bed unplanted in Actual state, on part 6q too (see "A transplant recorded today leaves the bed unplanted" below).

### Part 6s, done: one camera handle

On the branch `stage/6s-camera-handle` (19 December); each new behaviour started from a failing test, the moves are guarded by the tests that were there, and no list grew. It brought the counts down: object literals passed as props 108 to 104, and hooks handing out setters 1 fewer (`useBedCamera`, gone). What it built, and where it is described:

| Built | Described in |
| --- | --- |
| A camera handle (`features/canvas/utils/cameraHandle.ts`): `fit()`, `focus(id)`, `zoomIn()`, `zoomOut()`, and `attach`, which the canvas drawn calls; a move goes to the canvas attached at that moment, so a canvas drawn again starts fitted and nothing replays | [Follow the code](architecture.md#follow-the-code) |
| The five owners (Actual state's garden, the recorded bed of the page and of the preview, the preview's garden, the garden editor and the bed editor) each make one handle (`useCameraHandle`, or `useCanvasCamera` with a plain pan flag) and hand `CanvasNavigation` the camera and the id Focus centres on; the command with its revision, `useBedCamera` and the Actual state reducer's `command` and `cameraMoved` are gone | [Follow the code](architecture.md#follow-the-code) |
| `usePlanCamera` returns `PlanCameraState`, whose `canInteract()` and `canCommit()` replace two refs and the rule for reading them; the click window is `CLICK_WINDOW_MS`, written once | [Follow the code](architecture.md#follow-the-code) |
| The stand-in canvases attach to the handle they are given, and `cameraMoves()` lists the moves the drawing on screen took since it was drawn | [Verify changes](architecture.md#verify-changes) |

Choices made on the way, which stay:

- **The screen makes the handle and the canvas attaches** (question 6s-1): the camera buttons and a double tap are calls on the handle, so nothing is kept for a canvas drawn later.
- **The pan flag stays with the owners** (question 6s-2), bundled with the handle as `CanvasCamera`: their rules differ (Add area and Resize stop the bed editor's pan, Pan stops resizing, picking plants stops the recorded bed's, another inspection resets Actual state's). The owners with no rule of their own use `useCanvasCamera`.
- **The camera hook answers two questions** (question 6s-3): `canInteract()` before a click, `canCommit()` before a drag is saved.
- **The stand-ins attach a recorder** (question 6s-4), and the tests read the moves; the tests of the real canvases drive a handle.
- **The garden editor keeps `setPanning`** (question 6s-5) until its view reducer (part 6u).
- Besides the questions: a move pressed before the canvas has a size, or with no canvas attached, is dropped, since every move is a press; Actual state's handle is carried in its commands; the garden editor's Focus centres on the bed shown or the composter, as before.

The review of the part (19 December; four readers, each finding checked by a second reader, 8 agents) found nothing the app does differently. It confirmed that the stand-in canvases of the tests kept every move in one list, never cleared and shared with hidden drawings, so a check could pass on another test's move (the suite runs in random order), on a hidden drawing's, or after the owner was drawn again; and that no test said where Actual state's Focus centres, once the reducer's camera went. Each is fixed from a failing test: a stand-in keeps the moves since it was drawn on its own element, and the checks compare the whole list; a guard test presses Focus on a bed and on a composter. Refuted: that the code-style rule names a check the wrong way (other rules name their model's test too), that a tap after a mouse pan needs a guard (a mouse pan needs Pan on, which already refuses a click), and two comments.

The browser check (the preview of a record's garden and of a transplant's bed, Actual state's garden and bed, and the garden and bed editors, each with zoom, Fit, Focus, the wheel, a pan with a click during it, a double tap after Fit, leaving and coming back; a composter dragged on Actual state's garden) gave the same page and the same camera, step by step, on part 6r and on this part: 624 lines and 90 camera readings. A canvas left and opened again starts fitted on both. Desktop Chromium cannot pinch; the UI tests cover the pinch and the click after it.

### Part 6t, done: one garden document session

On the branch `stage/6t-garden-document` (19 December); each new behaviour started from a failing test, the moves are guarded by the tests that were there, and no list grew. It brought the counts down: non-null assertions 40 to 38, unchecked casts 55 to 54 (both in the Undo history). What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `editGarden(document, change, { t, newId })` (`domain/gardens/gardenEdits.ts`): the 13 edits of the layout as one `GardenChange` union, each checked against the document it is made on; it gives the new document, with the id of a bed or composter it added, or the reason it is refused, worded with the translator until the domain's errors become keys (question S11). The rules of `useGardenLayout.ts` and `gardenLayoutEdits.ts`, both gone, are here, with unit tests | [Follow the code](architecture.md#follow-the-code) |
| One Undo history as plain data (`shared/undo/undoHistory.ts`), read by `useUndoState` and by the session: the two `!` and the cast go | [Follow the code](architecture.md#follow-the-code) |
| `GardenDocumentSession` (`gardens/utils`): the document, its history and the save queue in one place, read with `useSyncExternalStore`; every change it takes is saved, Undo and Redo too. `useGardenDocument` gives the editor its `layout` and `persistence`, reads the callbacks through `useLatest` and keeps the unload warning; `useGardenPersistence.ts` is gone | [Follow the code](architecture.md#follow-the-code) |
| The save status is `{ state: 'saved' } \| { state: 'saving' } \| { state: 'error'; error }`, and `conflicted(status)` reads the conflict from the error | [State](code-style.md#state) |
| The save banner is drawn only while the save is in error: the failure from the status, Retry the session's, Reload through `useSave` with its own failure; its own error state and `useChanged` are gone | [Autosave and access](saved-gardens.md#autosave-and-access) |
| "Can edit" comes from the document (`!conflict && !busy`); the garden editor adds its pending settings, the bed page its leaving | [Autosave and access](saved-gardens.md#autosave-and-access) |

Choices made on the way, which stay:

- **One edit function with a change union** (question 6t-1), in `domain/gardens`, worded with the translator until the domain's errors become keys.
- **The session is a class read through `useSyncExternalStore`** (question 6t-2), as the save queue already was; the model keeps `layout` and `persistence`, so the parts read what they read before.
- **The status is a union** (question 6t-3): no flag can disagree with the error.
- **The banner is drawn only in error** (question 6t-4): it goes with the failure it showed, so it keeps nothing to reset.
- **"Can edit" comes from the document** (question 6t-5), and each screen adds its own hold.
- **One pure history for both Undo lists** (question 6t-6); the garden's and the bed's lists stay two, as `docs/planting.md` says.
- Besides the questions: the history lives in `shared/undo`, as `shared` holds no `utils` folder; a paste that finds no room is refused with the same text as a new bed's, which the clipboard words as before; the session takes its callbacks once and `useGardenDocument` forwards them to the latest render; the bed plan's autosave effect stays for the bed editor (the item "Bed editor: one page hook" below), and the view state for part 6u.

The review of the part (19 December; four readers, each finding checked by a second reader, 8 agents) found nothing the app does differently. It confirmed that `editGarden` gave a new document for a bed drag that went nowhere, against its header (the session compares the text, so nothing was saved), and that four tests did not check what their names said: a drag "stopping beside" a neighbour that no drag makes, a paste whose place was not checked and whose refusal had no test, and a conflict whose Retry was never pressed. Each is fixed: a red test and a fix for the drag, guard tests for the rest, and a guard that a bed may not grow onto a composter, which no test checked before this part either. It also found a header on the banner, which the style guide keeps off components; it is gone.

The browser check (a draft's bed dragged, resized with its handle and given a size in the bed's settings, each undone and redone with the buttons and the keys, and the page reloaded; a bed deleted and brought back from the message, then deleted with the Delete key; a drag offline, Retry offline, a second drag while failed, Retry online and a reload; a garden changed in another tab, Undo and Add bed read while it is locked, and Reload; the tab closed while a save had failed) gave the same page and the same beds, step by step, on part 6s and on this part: 1013 lines and 60 readings, with no step failing on either.

### Part 6u, done: the garden editor's view in one reducer

On the branch `stage/6u-garden-view` (19 December); each new behaviour started from a failing test, the moves are guarded by the tests that were there, and no list grew. The setter lists lost seven entries (four files, three hooks), and the props written in place went from 104 to 103. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `gardenViewReducer` (`layout-editor/garden/utils/gardenView.ts`): the selection, the bed being resized, the bed open with the advice it was opened for, the advice panel's selection, the open panel, the history, the pan and the refused resize's message, changed by 17 named events; a change of the selection or of the bed being resized drops the message, and an event that changes nothing gives the same state back. `useGardenView.ts` and `useGardenCanvasState.ts` are gone, and no part gets a setter | [Follow the code](architecture.md#follow-the-code), [State](code-style.md#state) |
| `gardenViewActions.ts` keeps only the six actions that change the layout too or read it to name the event (`select`, `editBed`, `undo`, `redo`, `removeBed`, `restoreBed`); every other control sends its event | [Follow the code](architecture.md#follow-the-code) |
| `GardenSession` is a draft (settings, history, advice, the bed to open, the save's failure) or a correction (the bed in scope, its two actions, Reload, validity, local changes); one input type, and `renderHeader` arrives once | [Follow the code](architecture.md#follow-the-code) |
| The document session tells its owner each status of the save as it changes (`onStatus`), and `useGardenDocument` tells it the garden is saved once the editor goes; the workspace keeps a draft's failure as a `DataError` and words it where it is shown, so the effect that copied translated text goes | [Follow the code](architecture.md#follow-the-code) |
| The saved garden with its place, the advice planning value and the selected bed are built once, in `useGardenEditor` and the scene; the More sheet takes the selected bed and a close | [Follow the code](architecture.md#follow-the-code) |

Choices made on the way, which stay:

- **One reducer with named events, the layout's changes kept as handlers beside `send`** (question 6u-1): an event cannot change the document.
- **The advice selection is in the reducer** (question 6u-2): a bed opened with advice sets it, opening Advice clears it, closing the bed keeps it.
- **The session is a union** (question 6u-3), the draft's fields optional where the test page leaves them out.
- **The session reports the status and the workspace words the failure** (question 6u-4): no effect, and no translated text kept for it.
- **The editor context and the bed's validity go with the bed page, the fill readings with the other loads (done in part 6zf), the shell's calendar opener with the small rows** (question 6u-5): the bed editor's item below, "Move every other load onto queries" and a row of "Logic and smaller structure".
- Besides the questions: taking a removal back selects the bed and leaves the panels as they are, Undo and Redo drop the selection as a click on nothing does, and the refused resize's message stays a sentence until the domain returns keys (part 6w).

The review of the part (19 December; four readers, each finding checked by a second reader, 7 agents) found nothing the app does differently. It confirmed that five of the reducer's tests and the session's new test did not check what their names said: a resize ended, or a panel closed, by an earlier event of the test, so taking the rule out of opening a bed, a panel or the history, out of Resize, or out of a removal left every test green, and the session's "nothing while it stays" was never reached. Each has a guard now, checked by taking its rule out. It also found the architecture row naming four of the six actions; it names all six. Refuted: that the reducer keeps translated text against the style guide (the refused resize's sentence comes from the domain, as before, until part 6w).

The browser check (a draft's summary, bed summary, settings and advice, a bed opened from crop ideas and closed again, the history open and closed, a second bed added; Resize, Pan and Resize again, a resize past a neighbour refused and its message gone at the next selection; a drag offline, the planner and Notes while the save failed, Retry online; a correction limited to one bed, its garden, summary and More) gave the same page and the same shapes, step by step, on part 6t and on this part: 1125 lines and 35 snapshots. A composter cannot be added in a correction of one bed, and the record a draft's layout makes is one; the UI tests cover the composters.

### Part 6v, done: one geometry module, and the row maths split from the plants

On the branch `stage/6v-layout-geometry` (19 December); each new behaviour started from a failing test, the moves are guarded by the tests that were there and by the plan corpus, whose records did not change, and no list grew. One non-null assertion went with the advice's copy of the rectangle maths. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `domain/layout/geometry.ts`: `PointCm`, `RectCm`, `overlaps`, `intersect`, `subtract`, `contains(size, rect)`, `areaCm2`, `facing(rect, other, side)`, `rowFrame(area)` and `framePoint(frame, along, across)`. Beds, areas, mulch, composters, the gaps between beds and between areas, the measurements, the drawing of the rows, the advice, the preparation amendments and the draft history use it; `bedsOverlap`, `isInsideGarden`, the mulch plan's `overlap`, the advice's `intersection`, `subtract` and `groundArea`, `areaFrame`, both `coords` and the private point and rectangle types are gone. `BedBounds` and `LayoutFootprint` are names of `RectCm` until Stage 7 | [Layers](architecture.md#layers) |
| `rowPositions(area)` (where the rows lie and the planted stretch of a row, with no crop, the clearances worked out once), `spread(spacing, stretch)` and `rowFitError` in `balancedAreaLayout.ts`; `balancedAreaLayout` is one crop spread over the rows, with the same value | [Areas](areas.md) |
| `layoutPatternRows` spreads each crop over the same rows, with no made-up crop; `PatternRowLayout` carries only `frame`, `rows`, `rowPosition`, `bands`, `inRowBand`, `candidates` and `error`, and the check that could not be true went | [Areas](areas.md) |

Choices made on the way, which stay:

- **Stage 7's names now** (question 6v-1): `PointCm` and `RectCm`, with `BedBounds` and `LayoutFootprint` kept as their names until the rename.
- **The fit test subtracts** (question 6v-2): `x <= width - w`, as two of the three did; the corpus gave the same records for `areasFit`, which added.
- **No made-up crop for the mixed-row fit** (question 6v-3): one crop reads its own plants; a mixed row fits when one grid position does, as the made-up crop counted. The first crop's spread, the answer first taken, differs only when its spacing rounds to 0 (the review).
- **The row maths stay in `balancedAreaLayout.ts`** (question 6v-4), beside the single-crop layout built from them; the bands stay in `patternLayout.ts`.
- Besides the questions: `rowFitError` takes the row count, the clearances and the crop's name only, so a mixed pattern names its first crop as before; the planted stretch is a start and a length, measured as the single-crop layout always did.

The review of the part (19 December; four readers, each finding checked by a second reader, 8 agents) confirmed two inputs where the layout no longer gave what it gave before, both outside what a saved plan can hold. A draft's clearances off the grid, while they are typed (15.3 and 84.7 on a 100 cm row), measured from the far end of the row came out just below nothing and refused the row. And a first crop spacing so small it rounds to 0 (5e-324 cm) gave the fit message in place of the component message. Each has a test written first: the planted stretch is the row's length less its clearances again, and a mixed row fits when one grid position fits along it (`maxColumns`, the twin of `maxRows`), which is what the made-up crop counted. It also confirmed that the test meant to pin the subtracting fit could not tell the two forms apart, that the top edge of `contains` and rectangles touching top to bottom in `intersect` had no test, and that the single-crop test compared the layout with its own parts; each has a guard now, checked by taking its rule out, and the single-crop test compares values recorded before the split. The architecture said every folder uses `geometry.ts`; it names the four, and the draft history. Found likely, and done: two new private lists named in capitals, and part 6u's `viewKeys`, are in camelCase as the code style asks. Refuted: that the row test needs an area without a crop's fields (the type has none, and 14 tests fail if the rows read one), and that a single row's step, left untested, shows anywhere (the warning needs two rows).

The browser check (a row of one crop with fixed and automatic rows both ways, alternating rows and plants within rows the same way, 60 rows refused, a plant spacing too wide refused, the summary; an area split, its clearances, moved onto its neighbour and past the bed's edge and refused, shortened to leave a gap, its handles dragged past the edge and into its neighbour, dragged onto its neighbour; two beds and the gaps between them) gave the same page and the same shapes, step by step, on part 6u and on this part: 35 steps, each with every shape the canvas draws.

### Part 6w, done: the layout's checks say why with a message, and no mulch plan format

On the branch `stage/6w-layout-messages` (19 to 22 December); each new behaviour started from a failing test, the plan corpus kept its records but the one question 17 changes, and no list grew. One unsafe cast went, and seven messages only the removed code used. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `Message` (`{ key, values }`, a value being a string, a number or another message), `messageText(t, message)` and `sameMessage` in `shared/i18n/i18n.ts`; `invalidError(message)` in `shared/errors/dataError.ts`, and `errorText` words a nested value in the reader's language | [Text stays in the catalogs](localization.md#text-stays-in-the-catalogs) |
| Every check and edit of `domain/layout` and `domain/gardens` that took a translator only to word its failure returns a `Message` and takes none; the screens word it where they show it, the repositories return it with `invalidError`. `getResizedBed` returns the bed or the error, and the garden view keeps a refused resize as a message | [Text stays in the catalogs](localization.md#text-stays-in-the-catalogs), [State](code-style.md#state) |
| No mulch plan format: `validateMulchLayers(layers, taken)` checks an area's layers with today's messages, and `mulchedAreas(plan)` gives the canvas, the estimates, the recaps, the work, the harvest and the draft history the areas that have layers; the estimate names each with the catalogue's label. `BedMulchPlan`, `MulchArea`, `validateMulchPlan`, `areaMulchPlan`, `savedMulchPlan` and `areaLabel` are gone | [Mulch](mulch.md#layers-attached-to-an-area) |

Choices made on the way, which stay:

- **One message type, nested** (question 6w-1): no new keys; the fit holds its rows, a refused resize or split holds why it failed, and every part is worded in the reader's language.
- **The layout and the garden only** (question 6w-2): `copyName` and `seedLabel` are labels and keep their translator; the catalogue's, the activities' and the records' checks are a row of "Logic and smaller structure" (part 6zl).
- **Today's layer messages** (question 6w-3): a layer's own problem first, a duplicate inside the area says "choose a mulch", one an earlier area took "layer ids".
- **`getResizedBed` returns its error** (question 6w-4); the handles report it to the view, which gives the same state back for the same refusal.
- **Mulch outside the bed is refused as an area outside the bed** (round 3, question 17), at the place the mulch's own fit check had: after its layers, before the rest of the plan.
- Besides the questions: a pasted bed's copy is still named in the reader's language, through an optional translator in the edit context; the work text's "mulch area" location, which no saved plan could reach, went with its message.

The review of the part (22 December; four readers, each finding checked by a second reader, 7 agents) compared the refusals of part 6v and of this part over the plan corpus, two million pairs of its plans, a million resizes and a hundred thousand garden edits, in English and in Italian. It confirmed one change besides question 17: without the mulch plan's own fit check, mulch past the bed's edge was refused only at the end of the plan, so a plan with a second problem told that one (1,430 of the pairs). The test written first gives the old place back, and the comparisons now differ only in question 17's message. It also confirmed a line of the localization guide that still said the layout checks use the translator, and that no test read the garden's resize banner as a person does; the banner's test, written to pass, words a refused resize with the failure it holds in English, and again in Italian after a switch, and fails when the banner words it in English or by its key alone. Refuted: that the mulch guide's sentence needs a condition (it holds since the fix), and that `sameMessage` needs more tests than the reducer's (the function is correct, and the gap is a preference).

The browser check (in English and in Italian: a mulch layer on an area, drawn and in the bed's summary; 60 rows refused; 20 rows along the width and a split refused; a bed resized at its handle past what its rows can hold, and refused; the garden's bed summary with the mulch's label; a composter beside the garden) gave the same page and the same shapes, step by step, on part 6v and on this part, before and after the fix: 27 steps. The screens already worded the nested part in the reader's language; only a repository's refusal, which the editor does not reach, read it in English before. A composter is not refused there: one too big for the garden stands beside it.

### Part 6x, done: one plan preview, crop colours and plant totals

On the branch `stage/6x-plan-preview` (22 December); each new behaviour started from a failing test, the plan corpus kept its records (only its adapter changed, to rebuild the old flat points), and no list grew. Seven non-null assertions, two unsafe casts and one long function went. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `previewPlan(plan, bed, { planned })` in `domain/layout/planPreview.ts`: the rows alone, checked and drawn, each row area's points, guides, regions, warnings and counts under its id, and every point and guide in one list; kept for its plan object and bed size. `drawPatternRows` (`patternGeometry.ts`) draws checked rows. `plantingGeometry.ts`, `previewPlanting`, `previewAreaPlan`, `areaPlantCounts`, `PlantPoint` and the `areaIndex`, `colorKey` and `cropColorIndex` of points and guides are gone; guides carry their crop. Every caller reads areas by id, with no guard for a plan without rows | [Areas](areas.md) |
| The measurements take an area and a preview: `getAreaMeasurements`, `areaClearances` (of the planned preview), `getEditorAreaMeasurements` (with the obstacles) and `plantExtents` | [Areas](areas.md) |
| `useCropColor(beds)` in `planting/hooks/CropColorContext.tsx`: a crop's colour from the garden's, extended by the beds drawn, for the theme, or none for a crop not chosen yet; the summary, the pattern fields and both marks drawings use it. `patternComponentColors` and `plantingPlanColors` are gone; `createCropColorMap` takes the sorted keys (`cropColorKeys`), and the memo key is the keys joined, with no JSON round trip | [Mixed-crop planting](mixed-crop-planting.md) |
| `plantTotalsByType(preview, label)`: plants and areas by crop, in the plan's order; the bed recap and the garden recap use it, and `addPlantCounts` is gone | [Areas](areas.md) |

Choices made on the way, which stay:

- **Lenient everywhere** (question 6x-1): every caller reads the rows alone, so the advice of a mixed area and its crop swap work while a broadcast area or the plan's own fields are invalid; whether a plan can be saved stays `validateAreaPlan`'s question, and the editor still shows that error and does not save.
- **Measurements are functions of an area and a preview** (question 6x-2), not fields of the preview.
- **Previews are kept per plan object and bed size** (question 6x-3), the shown one and the planned one: the app never changes a plan in place, and the tests that did now build a new one.
- **Every colour stays** (question 6x-4): `useCropColor(beds)` extends the garden's colours by the beds a screen draws.
- Besides the questions: the transplant positions and a removed planting's positions read the planned preview of their one area, where they took its planted positions out by hand.

The review of the part (22 December; four readers, each finding checked by a second reader, 6 agents) compared the previews caller by caller, the measurements, totals and advice, the colours and the drawing, and the tests and guides. It confirmed one problem, found by two readers: an advice test changed its plan in place after previewing it, so with previews kept it checked the old three-row strips, and passed only because its history covered the whole bed. The test now builds the five-row plan anew and reads history over half the bed (50%, where the kept preview gave 100%); it fails with the plan changed in place, and with the advice reading only one strip of a crop. A copy of `previewPlan` that flags a plan changed after its preview was kept, run over the unit, UI and database tests, found no other.

The browser check (a bed with an area of one crop, one of alternating rows and one alternating within rows, a plant spacing too wide refused, its clearances; the planting summary, the garden, the bed and garden summaries, the planner and its planting cards, the layout work recorded, Actual state's recorded bed, and the phone recap; every shape with its fill and stroke, and every coloured swatch) gave the same lines, step by step, on part 6w and on this part: 30 steps, and the planting cards in a third run. The order of the three areas once the draft is saved, in the planner's lists and on the recorded canvas, changes from run to run on both parts alike. A bed partly planted and the seedbed's counts are left to the unit tests and the plan corpus.

### Part 6y, done: advice takes a narrow value, its notices come grouped, and crops are picked as crops

On the branch `stage/6y-advice-and-picking` (22 December); each new behaviour started from a failing test, the plan corpus kept its records, and no list grew. One non-null assertion went, and one pair of areas left the circle (8 to 7). What it built, and where it is described:

| Built | Described in |
| --- | --- |
| Move M5: `BedAdvice` in `features/advice/types/bedAdvice.ts`, the one value the advice parts take (`{ suggestions, location, componentId, selectComponent, selected, areas, busy, apply, applyToArea, addArea }`), which `useBedEditor` returns as `bedAdvice` in place of six members; advice imports only `catalogue`, `planning` and `records` | [Architecture](architecture.md) |
| The suggestion reasons take what they read: a season check (calendar, month, activities), a rotation check (references, target, date, history, preceding crops) and a fit check (area, mixed, bed size), each built once in `evaluatePlants` | [Suggestions](suggestions.md) |
| `suggest()` returns its notices grouped, `{ location, ground: { observations, rotation }, other }` (`AdviceNotices`); each of the four screens reads its groups, and no component compares message codes | [Suggestions](suggestions.md) |
| The pickers hand back the crop itself: the area draft's `chooseCrop(snapshot)` and `chooseMixture(id)`, built by `cropChoice` and `mixtureChoice` in `areaChanges.ts` with one `areaBase` and one `mixtureEdit`; `snapshotSeedMixture` returns `{ mixture }` or `{ error }`, `splitPlanArea` returns `{ plan, selectedId }`, `{ error }` or null, and the re-spread is gone | [Code style](code-style.md) |
| `rowSpacingFor(plant, area)` in `plantingPlan.ts`: the crop's row spacing, else the area's own when it has one, else 5 cm, for the three builders | [Planting](planting.md) |

Choices made on the way, which stay:

- **`useBedEditor` returns `bedAdvice`** (question 6y-1), the one value the advice parts take.
- **Three groups of notes** (question 6y-2): the garden's location, the ground (the crops recorded on it and the rotation notes) and the rest.
- **The pickers hand back the crop** (question 6y-3), found by `snapshotFromPickerKey`; a picker key is only a select's value.
- **A mixture that can no longer be built is a result** (question 6y-4): `snapshotSeedMixture` returns `{ error: Message }`, worded where it is shown; the suggestions leave such a mixture out, as before.
- **A chosen crop with no row spacing keeps the area's** (question 16), else 5 cm: in automatic rows it used to get 0, and the plan stopped saving until a spacing was typed. A suggestion applied to rows whose spacing is 0 now gives 5 cm. A missing plant spacing still has to be typed.

The review of the part (22 December; four readers, each finding checked by a second reader, 7 agents) compared the advice and its notes before and after, the area builders over about 21,500 inputs, the move's rules, and the tests and guides. It confirmed three problems. The architecture guide still gave 8 pairs on a circle. The planting guide said a crop with no row spacing never leaves the plan unsaved, when a missing plant spacing still does. And the rewired screens had no tests: a lost group of notes, Apply left enabled while the catalogue is read again, or a mixture error gone silent all passed. Four guard tests now cover them (the bed's Suggestions with the region and pattern notes; Apply disabled while the catalogue is read again; the garden's crop ideas with all three groups; a mixture naming a removed crop refused with its reason), each failing on the change it guards, and both guides are corrected.

The browser check (one area and its crop ideas, their second page and an idea used; a crop from the list and one from the search; automatic rows; alternating rows, their mixed advice and a crop replaced in the pattern; a split; the bed's advice and an idea for the second area; green manure and its advice) gave the same 19 steps on part 6x and on this part. The local catalogue has no varieties, one seed mixture and a row spacing for every crop, so a variety, a second mixture and the new row-spacing rule are left to the UI tests.

### Part 6z, done: the bed editor's side panel and editing core, each one reducer

On the branch `stage/6z-bed-reducers` (22 December); each new behaviour started from a failing test, and no list grew. Three hooks left the list of hooks that hand out a setter, and three raw setter types went. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| The side panel in `layout-editor/bed/utils/bedPanel.ts`: `{ tool, shown: open, closed or width, adviceView }` with named events (`toolPressed`, `areaSelected`, `deselected`, `areaAdded`, `backToBed`, `closed`, `adviceViewChosen`) and `bedPanelView(panel, screen)`, which gives the tool shown, the inspector's open state, advice, the phone's area fields, the settings, the Edit area button, the pressed tool and the advice view. `useBedPageTools` runs on `useReducer`, with `showAdviceView` for the setter it handed out; the page and the toolbar read the view; `BedEditorTool` left the toolbar's file for the panel's, and the names rows for `controlsOpen`, `[selectedTool, setTool]` and that type went | [Areas](areas.md) |
| The editing core in `layout-editor/bed/utils/bedPlanState.ts`: the plan's Undo history, the selected area, the area with handles, the action's problem and the bed size on each side of a resize, one event per operation. `useBedEditor` runs on `useReducer`; `useAreaSelection` and `useUndoState` (whose only user it was) are gone; the draft offers `selectArea` and `pasteArea`, not `setPlan`, `setError` or `setSelectedId` (its names row went); the autosave and the leave take `showError` | [Areas](areas.md), [Architecture](architecture.md) |

Choices made on the way, which stay:

- **The editing core is used at once** (question 6z-1), not built ahead for the page hook: the reachability check refuses a file no screen imports, and the resets each operation repeated went with it.
- **A deselection reaches the panel as an event sent while rendering** (question 6z-2), as the Stage 2 fix did, until the page hook sends it with each action.
- **The bed sizes sit in the reducer's state** (question 6z-3), a map kept to the plans Undo and Redo can reach.
- **`useUndoState` is deleted** (question 6z-4); the reducer's tests hold its two cases (a reset forgets the history; 20 steps).

The review of the part (22 December; four readers, each finding checked by a second reader, 7 agents) compared the panel and the editing core with the old hooks event by event, the types and lists, and the tests and guides. It found no change in behaviour. It confirmed five problems: removing with nothing selected, or removing all from an empty plan, gave a new state where the project's rule asks for the same one; the Undo test checked the handles and the problem only where they could not show; the test of replacing the plan from the bed could not fail on the Redo steps or the sizes; the guide and the panel's header said every value comes from `bedPanelView`, which lacked the advice view, and the guide left the draft history out of when selecting opens an area's fields; and the build's commit did not list the tests it deleted. A red test and the fix for the first two code points, guard tests checked against each change the review made, the two sentences, and a commit recording the deleted tests followed.

The browser check (two areas; Summary, Settings and Advice each pressed twice; an area chosen by the arrow keys with Advice open, Edit area over it, Escape and the arrows again, a click on the canvas, Delete with the fields open; Undo and Redo across a delete, a split and a bed resize; copy and paste; at a phone's width the area's fields, Back to bed, Summary and Advice) gave the same 39 steps on part 6y and on this part.

### Part 6za, done: the bed page in one hook, its plan saved in the handlers

On the branch `stage/6za-bed-page` (22 December); each new behaviour started from a failing test, and no list grew. `useBedLeave` left the compiler opt-outs, the hand-written save guards and the hooks that hand out a setter, and two raw setter types went (`useBedEditor`, `useBedLeave`). What it built, and where it is described:

| Built | Described in |
| --- | --- |
| The editing core keeps the plan the garden last took (`saved`): a `saved` event marks it, replacing from the bed and a resize take theirs, and a plan with its text is that plan itself, so `planUnsaved` is an identity check with no text made in render. `useBedEditor` saves the plan an action makes, at once, when it fits the bed (at its own size across a resize), each change starting from the one before in the same action; `usePlanAutoSave`, its counter, its ref and `forgetAttempt` are gone (with their names row), and the test Stage 1 could not write, of a plan the garden refuses, is in the suite | [Areas](areas.md), [Architecture](architecture.md) |
| `useBedPage` puts the page together (the editor, the side panel, the shortcuts, when the bed may change, the way back, the details save), stops a resize while rendering once the editor is hidden, covered or left, and answers whether the plan is unsaved through a handle (`BedPageHandle`); `useBedWorkspaceSync` is gone. Leaving runs through `useSave`, with named actions for its question in place of the setter | [Areas](areas.md) |
| The garden editor, signing out and a correction ask the bed page's handle: `bedDraftValid`, `onBedValidityChange`, `onValidityChange` (with its names row) and `setCorrectionValid` are gone. The garden editor alone names the bed or the garden as the editor context. The copied area is state, and `hasCopy` a value | [Architecture](architecture.md) |

Choices made on the way, which stay:

- **The saved plan sits in the reducer** (question 6za-1), as the plan object the garden took, not its JSON text beside it.
- **A new plan is saved once, by the action that makes it** (question 6za-2); a refused one waits for the next change, or Undo and Redo. Remove all on a refused plan with no areas no longer tries it again.
- **A refused save at a plan's own size** (Undo across a resize, question 6za-3) shows why and saves nothing else; no screen reaches it, since the plan fitted that size when it was made.
- **The garden asks the bed page** (question 6za-4) whether its plan is unsaved, when it needs to know: every reader is a handler.
- **The editor context's last hops wait** (question 6za-5) for "Effects that set state, or lift it to a parent": the bed page stopped reporting it, and the garden editor's effect names the bed or the garden.
- **A deselection still reaches the side panel while rendering** (question 6z-2), until the slices give each action one handler.

The review of the part (22 December; four readers, each finding checked by a second reader, 7 agents) compared the saves with the old effect operation by operation, the page's wiring, the types and lists, and the tests and guides. It confirmed two problems: an edit back to the saved content counted as unsaved, so the plan was sent again (the garden dropped it) and its "saved" cleared the problem shown; and the plan a second change in one action sent was worked out without the first (no handler makes two today). Each is fixed from a failing test: a plan with the saved plan's text is the saved plan, and each event of one action starts from the state the one before left. It found four paths no test held: a draft move refused while a bed's plan is unsaved, the resize stop when Actual state hides the editor, the bed held while leaving, and Discard when leaving then fails; each now has a guard test. It found nothing wrong in the page's wiring.

The browser check (an area added and changed, each saved and read again after a reload; an unfinished field, where closing the tab and Back ask, then Keep editing and Discard and return; Undo and Redo across a bed resize; Copy area then Paste area at once, then a paste into a second bed with the keys, Undo and Redo; a second tab's save locking the bed's tools) gave the same 24 steps on part 6z and on this part.

### Part 6zb, done: each part of the bed editor its slice

On the branch `stage/6zb-bed-slices` (22 December); each new behaviour started from a failing test, and no list grew. It brought the lint baseline down from 202 to 163: object literals as props 103 to 71, parts over eight props 15 to 11, functions over the line budget 4 to 3, non-null assertions 29 to 27. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `useBedEditor` returns six slices (the plan as shown, the catalogues, the advice, Undo and Redo, leaving, the changes), and `useBedPage` adds the side panel, the message a copy or paste left, and named groups for the canvas, the inspector, the bed settings and the area tools; `BedEditor` and `AreaPlanDraft` are gone. Every part takes the slices it reads, none builds a group in its JSX, and the leave prompt is drawn inside `BedPageNotices` (`BedLeavePrompt.tsx` is gone, with its row of the shallow parts) | [Areas](areas.md) |
| The spacing rules in `rowPattern.ts`: `widestRowSpacingCm` (Reset row spacing and a chosen crop) and `inRowGapCm` (the in-row hint); the mulch rules in `mulchPlan.ts`: `availableMaterials` and `catalogueLayerUpdate`, with one layer's fields in `MulchLayerFields`; the limits written as `MAX_MULCH_LAYERS` and `MAX_ROW_COMPONENTS` (with the two rows of "Smaller repeated code") | [Mixed-crop planting](mixed-crop-planting.md), [Mulch](mulch.md) |
| The canvas scene applies a move or resize in progress once, for the drawing, the plants and the measurements: the drawing takes the resized areas (`BedEdits.resized`), `canResize` asks `resizePlanAreas` alone, and the bed editor's canvas draws the page's preview while nothing is in progress (with the live resize row of "Smaller repeated code") | [Areas](areas.md) |

Choices made on the way, which stay:

- **The core's slices come from `useBedEditor`** (question 6zb-1), the page's from `useBedPage`: the tests that drive the core keep one hook.
- **Reset row spacing takes the widest spacing only when every entry has a crop that names one** (question 6zb-2), and otherwise leaves the field for a value, as choosing a crop does. **Visible**: an entry with no crop yet no longer lends Reset the first crop's spacing, copied when the entry was added.
- **The live resize is applied once, in the scene** (question 6zb-3), and the drawing draws the areas it is given.
- **The notices read the slices the page returns** (question 6zb-4), with no list of messages.
- **Parts over eight values take named groups the page hook builds** (question 6zb-5), not a frame with a part per tool.

The review of the part (22 December; four readers, each finding checked by a second reader, 5 agents) compared every value the parts read with the old one, the spacing and mulch rules over their inputs, the live resize and the canvas's other callers, and the types, lists, tests and guides. It found no change in behaviour beyond question 6zb-2. It confirmed one problem: three comments and the guide said the scene's resized areas were empty outside a resize, while a move drag fills them too, and only the drawing's own resize preview kept a move from being drawn as a resize, a line no test held. The comments and the guide now say so, and a guard test, checked against removing that line, holds it.

The browser check (every area field: the three row patterns with an entry's crop, spacing, order and removal, a clearance, broadcast sowing with a mixture; two mulch layers with their material, depth, weight, order and removal; the notices of a copy, a refused area and the leave prompt; Summary, Settings and Advice; a resize drag read while the handle was held, then dropped and undone) gave the same 50 steps on part 6za and on this part but one: Reset row spacing with an entry that has no crop leaves the field empty, as question 6zb-2 chose.

### Part 6zc, done: the circle untied

On the branch `stage/6zc-untie-circle` (22 December); each new check started from a failing test, and no list grew. It brought the counts down: area pairs 46 to 43; the `knot` list 5 areas to none; pairs on a circle 7 to 0. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| Move M7: `CropCultivarFields` and `CropSearchField` in `catalogue/plants/components`; the seedbed no longer imports the layout editor | [Layers](architecture.md#layers) |
| Move M8: `TaskWorkPreview` in `calendar/components`; the calendar no longer imports the planner | [Layers](architecture.md#layers) |
| Move M9: `usePlanningReferences` in `planning/hooks`; the planner no longer imports advice | [Layers](architecture.md#layers) |
| The layers test without the `knot` list and its count: one test fails on any import cycle and names its pairs, and every allowed pair carries its reason, which the test asks for | [Layers](architecture.md#layers) |

Choices made on the way, which stay:

- **The crop fields sit with the crop parts** (question 6zc-1), in `catalogue/plants/components`: they read the plant catalogue only.
- **A task's work preview is the calendar's** (question 6zc-2): its other users import the calendar already, and `shared` may not import its domain type.
- **Each pair's reason is a sentence beside it in the test** (question 6zc-3), so a pair cannot join without one.
- **One test that no area lies on a circle** (question 6zc-4) in place of the `knot` list and the count, its message naming the pairs.

The review of the part (22 December; four readers, each finding checked by a second reader, 7 agents) compared the moved files with the old ones and every importer, the layers test with the old one by mutation, each of the 43 reasons with what the area imports, and the guide with the import graph. It found no change in behaviour and no broken import. It confirmed four reasons wrong about the code (composters to records is the day's record of a change, not the fills; the workspace saves the composters, and reads a garden only for an entry of another garden in the full calendar; Actual state's note actions are not in a header), the guide's rule for a part several areas draw, which its first example broke, a comment that drew the list's shrinking from the check, and a test whose name said it checked where the files live. Each is corrected, with three reasons found incomplete.

The browser check (an area's crop search, family filter, crop and cultivar; the seedbed's manual sowing with its family filter, crop and seeds, saved; the planner; the full calendar's sowing and transplant; Actual state's transplant done today; a phone's record and planned transplant) gave the same 32 steps on part 6zb and on this part. The planner's soil amendments were not reached: the plan has no preparation row.

### Part 6zd, done: the small data modules

On the branch `stage/6zd-data-modules-small` (22 December); each new behaviour started from a failing test, and no list grew. It brought the counts down: component files that import a data module 23 to 20 (`FillHistory`, `CalendarSync`, `CalendarSyncFilters`); casts 51 to 50; compiler opt-outs, hand-written save guards and hooks that hand out a setter each one fewer (the feed). What it built, and where it is described:

| Built | Described in |
| --- | --- |
| A garden is created without its owner, which the database sets; a stored location that fails its check is left out | [Saved gardens](saved-gardens.md) |
| The notes' photo downloads through the photo module; `downloadNoteImage` is gone | |
| The composters' fill readings and layouts in `composters/types/fillReadings.ts`; the feed's types in `calendar/types/calendarFeed.ts` | |
| The calendar feed read as a query (`calendar/api/queries.ts`), its three changes through `useSave`, its filters a draft held with the feed they were edited from, named filter actions in place of a setter | [Loaded data](architecture.md#loaded-data) |
| The feed's refusals in true words: a feed changed after it was loaded, read again before the sheet says so; a garden gone reads as no longer available | [Calendar sync](activities.md#calendar-sync), [Error codes](database.md#error-codes) |

Choices made on the way, which stay:

- **The feed's refusals say what happened** (question 6zd-1), in the words the review made true: the sheet opens for the owner only, so a refusal is a garden gone, and a conflict also follows an earlier press whose answer was lost, so it says the feed changed, not who changed it.
- **The feed's load is a query** (question 6zd-2), read again on a focus by the garden policy; that read fails quietly once the sheet has loaded, and a change's answer stands over a read that started before it.
- **The photo's upload key stays `notes.uploadFailed`** (question 6zd-3, answer b): all four photo keys are the notes', so renaming one would split them; they move together with the message renames of Stage 7.
- **`calendarFeedUrl` stays in the repository**, so the UI tests' stand-in still gives the fixture's address; the hook hands the sheet the link.

The review of the part (22 December; four readers, each finding checked by a second reader, 8 agents) found the feed's new query reading on its own where the old sheet did not: a failed focus read showed the full alert over a feed on screen, a late read could put the old feed back over a save's answer, Reload no longer held the sheet, and a conflict said the feed showed as it is when the read again had failed. It also found the refusal's words wrong (no one but the owner opens the sheet, and a conflict follows a lost answer too) and the database guide's list of error tables without the feed. Each is fixed, from a failing test where it is behaviour.

The browser check (a garden created, renamed and moved; a note with a photo, shown and deleted; a composter's fill level and its history; the calendar feed turned on, filters saved, the link copied, reset and turned off; a save after another tab reset the link) gave the same 39 steps on part 6zc and on this part but for the change it makes: after the reset elsewhere, part 6zc says "Could not load or update this subscription" and keeps the ticked box, this part says the feed changed after it was loaded and shows it as it is. A cultivar photo was not tried: it needs an administrator. The local functions' runtime had stopped six days before; it was served again for the check with a key of its own.

### Part 6ze, done: the records and work modules

On the branch `stage/6ze-data-modules-records` (22 December); each new behaviour started from a failing test, and no list grew. It brought the counts down: casts 50 to 35; one read of the record fewer after each completion from the calendar, and one pass fewer over the activities on each read of the work. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| Completing and recording answer `{ task, record }` from their one call; the workspace shows the record it was given, and a retry answered after the record was deleted shows the work done | [Architecture](architecture.md) (the Records row), [Functions the app calls](database.md#functions-the-app-calls) |
| A record's version and kind are required, and the defaults that stood in for them are gone; a correction starts from the record itself, and `HistoryDraft` is gone | |
| The work of gardens read in one pass in `taskRepository.ts` (`loadGardensWork`), each task with its draft and the plants its transplant set | [Architecture](architecture.md) (the Records row) |
| Activity, draft and record rows read by column: statuses and types by their lists; work lists, changes, cuts, transplant batches, seedbed plans and plan rows by their shape; a draft's document and a snapshot by the shape of a garden document; a record's scene validated whole | [Architecture](architecture.md) (the Records row) |

Choices made on the way, which stay:

- **A stored list or document is checked as far as its shape is cheap to check** (question 6ze-1): the fields the app reads and their types. A draft or a plan snapshot is checked by its shape only, so a draft saved under older rules still opens.
- **The draft review keeps its one cast** (question 6ze-2), switched off with its reason: the database composes it and the planner reads it whole, so a guard would be a second model of it.
- **A completion without a record shows as work done** (question 6ze-3), as a work-only completion does; the second read and its error path are gone.

The review of the part (22 December; four readers, each finding checked by a second reader, 8 agents) found that a retry answered after its record was deleted failed as gone though the work was done. It also found two new tests that did not test what they named (the record shown, the columns asked for), and headers and the guide claiming every column checked while the seedbed plan, the calendar read's changes and a draft's own columns were not. Three smaller points came up: the review's cast had no reason beside it, the UI tests' stand-in replayed a lost recording as a new one, and a check of a missing version was left in the harvest calendar. Two comments were wrong: a draft's version stays after the draft is deleted, and a deletion raises a record's version too. Each is fixed, from a failing test where it is behaviour.

The browser check (a task scheduled today and done from the calendar; a draft's activity recorded in the planner; a record corrected and deleted; the full calendar's work) gave the same pages on part 6zd and on this part. Only the requests differ: after the completion, part 6zd reads the record again and reads the activities twice, and opening the full calendar reads the activities four times there and twice here.

### Part 6zf, done: the other loads onto queries

On the branch `stage/6zf-loads-on-queries` (22 December); each new behaviour started from a failing test, and no list grew. It brought the counts down: components that import a data module 20 to 10, the functions the compiler leaves out one fewer (`useFillReadings`), save guards written by hand two fewer (`useFillReadings`, `useGardenMembers`), and the notes' revisions handed between screens gone. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| The notes list on a query of pages keyed by garden and filters (`notes/api/queries.ts`, `useNotesList`); a save or a delete reads every list of the garden again, so a note added from the recap shows in a notes tab opened before | [Loaded data](architecture.md#loaded-data), [Saved gardens](saved-gardens.md) (Garden Notes) |
| Sharing in one hook, `useGardenSharing`, on a query of the members; the panel only draws, and the list stays on screen while it is read again | [Sharing](sharing.md), [Loaded data](architecture.md#loaded-data) |
| A photo read by `usePhotoUrl` of `shared/photos`; no form hands a download function any more | [Loaded data](architecture.md#loaded-data) |
| The upcoming work reads the draft review through `draftReviewQuery`; the seedbed preview reads the seedbed through its query when it is not handed the events | [Architecture](architecture.md) (the Advice and Seedbed rows), [Activities](activities.md) |
| The fill readings on a query of pages keyed by garden, composter and day: **Load older readings** reads the next page, a saved reading goes on top, a conflict reads the first page again | [Loaded data](architecture.md#loaded-data) |
| The planner's opening read and the fill readings keep their failure and word it while rendering, so a language switch reads neither again; the full calendar reads its gardens' work itself (`useWorkLoad`) | [Loaded data](architecture.md#loaded-data) |
| Every garden query waits while its garden is behind the catalogue | [Loaded data](architecture.md#loaded-data) ("Hidden screens") |

Choices made on the way, which stay:

- **The members list stays on screen while it is read again** (question 6zf-1) and changes when the answer comes; the email field and the buttons wait meanwhile.
- **A photo is read by a hook, not a query** (question 6zf-2): a photo never changes under its path, and the garden policy would download it again on a focus.
- **The planner's opening read stays a read made once in its hook** (question 6zf-3): the plan's model takes what it opened with, and a read on a focus would change it under the edits.
- **A note saved or deleted reads every notes list of the garden again** (question 6zf-4), as many pages as each shows. The notes hook asks for it (`noteSaved`), so the form shows the save at once and the list says if its read fails.
- Besides the questions: after a change of access whose read fails, the list read before stays with the failure under it and the controls on; a change asked again writes the same, and a screen with something to show keeps it.

The review of the part (22 December; four readers, each finding checked by a second reader, 8 agents) found that a reading saved after a lost answer could show twice, and that the notes, the members and the review showed a read the store makes on its own (on a focus) as a failure or as loading. The notes, the fill readings, the review and the seedbed preview were read behind the catalogue, and a sharing failure outlived a later answer. Older and Refresh of the fill readings and the seedbed preview had no test, and the tests' stand-in did not page the readings. Three guides (activities, the data lifecycle, suggestions) and two button names in the architecture guide were out of step. Each is fixed, from a failing test where it is behaviour.

The browser check (22 notes on a computer: Load more, a note added with a photo, edited and deleted, a filter, every category and Refresh notes; a note from the recap on a phone; an editor added and removed; a composter with 22 readings, Load older readings and a second level; the planner with its review refused, then the language switched and back) gave the same pages on part 6ze and on this part, but for one: back on every category this part shows the 22 notes read before, where part 6ze shows 20 and Load more. The requests differ: part 6ze reads the notes, the members and the fill readings twice on opening, this part once; a filter reads twice there and once here, and a filter read before reads nothing here; a language switch reads the refused review again there and not here. The seedbed preview was not reached in the browser; its UI tests cover it.

### Part 6zg, done: the catalogue forms

On the branch `stage/6zg-catalogue-forms` (22 December); each new behaviour started from a failing test, and no list grew. It brought the counts down: components that import a data module 10 to 0 (the list now names `src/main.tsx`, which picks the account service), the functions the compiler leaves out ten fewer, save guards written by hand six fewer, casts held by the lint baseline 35 to 32, and one state setter handed out fewer (`useEntrySave`, which went). What it built, and where it is described:

| Built | Described in |
| --- | --- |
| The family and crop, mulch material, product and seed mixture forms on one hook, `useCatalogueForm`, on `useSave`; `useEntrySave` folded in, the product's archive a named `archive` that saves only its flag | [Loaded data](architecture.md#loaded-data), [Catalogues](catalogues.md) |
| A new entry under an id its form names when it opens: the nine tables the forms create take an inserted id, `saveRow` takes it, and a press again after a lost answer writes what this press holds over the row the first press made while that row is at its first version; a row changed since is a conflict. `save_seed_mixture` does the same | [Database](database.md), [Catalogues](catalogues.md) |
| A save whose read fails leaves the form saved and says so (`utils/saveWords.ts`); what it wrote waits in the store until a read succeeds, and a form opened on it again starts from it; the mixture form no longer locks | [Loaded data](architecture.md#loaded-data), [Catalogues](catalogues.md) |
| A removal on one hook (`useCatalogueRemoval`): the dialog closes and says the lists could not be read again; a Refresh that reads takes those words away | [Loaded data](architecture.md#loaded-data), [Catalogues](catalogues.md) |
| The reference form's save and the export on `useSave`; the product saves take the domain's values | [Loaded data](architecture.md#loaded-data) |
| The account service picked by `src/main.tsx` and handed to `AuthServiceProvider` | [Architecture](architecture.md) (the Startup row), [Authentication](authentication.md), [Code style](code-style.md) (Server data) |

Choices made on the way, which stay:

- **A save whose read fails counts as saved** (question 6zg-1): the form is no longer unsaved, keeps the saved version for its next save, and says the catalogue could not be read again; the mixture form no longer locks.
- **A new entry's id is the app's** (question 6zg-2), with no new column; the review changed how: the id belongs to the form, not to what a press sends, and a press again writes over the row the first press made while nobody has changed it, so a press again after a correction keeps the correction and a new form is a new entry.
- **A refused field's message is kept as a refusal and worded while rendering** (question 6zg-3); it stays until the next Save.
- **The entry picks the account service** (question 6zg-4) and hands it to `AuthServiceProvider`; the server-reads test names it beside the query set-up and the clock.
- **A removal whose read fails closes its dialog** (question 6zg-5) and says the lists could not be read again.
- Besides the questions: an entry saved while the catalogue cannot be read again is kept apart in the store until a read succeeds, so the family page and Next and Previous show it as saved.

The review of the part (22 December; four readers, each finding checked by a second reader, 8 agents) found that a press again after a lost answer and a change wrote a second entry or said "already exists", dropped a new photo, or took over an entry someone had renamed since; that the family page showed the old name after a save whose read failed, and Next and Previous brought the old version back; that a product's archive let an earlier failure come back, a Refresh that read left "could not be read again", and a failed export hid a file's refusal. Two guides (the architecture and the catalogue guide) overstated what the forms do, the code-style rule did not name `src/main.tsx`, and a repository test did not check the lookup it named. Each is fixed, from a failing test where it is behaviour.

The browser check (a family, a mulch material, a mixture, a product category and a product as an administrator; a save after a lost answer and again; a save, a removal and an archive with the catalogue's read refused, then Back and Refresh; the export) on part 6zf showed "already exists" after a lost answer and a leave prompt after a save whose read failed. On this part every step passed after two fixes from failing tests: back on the list after such a save, the list says it was not read again, and an archive says only its own words. After the review the check pressed again with the form changed: one family under the corrected name, one mulch material with the new depth, each at version 2. The variety and the crop editor were not tried in the browser; their UI tests cover them.

### Part 6zh, done: the crop editor

On the branch `stage/6zh-crop-editor` (22 December); each new behaviour started from a failing test, and no list grew. It brought the counts down: raw buttons six fewer (the crop editor's link buttons and its ⇄ and × on the kit; the search results stay raw), the functions the compiler leaves out one fewer and save guards written by hand one fewer (`useCropSave`, which went), state setters three fewer (`useCropLoad` and `draftEdits`, and the `setDraft` handed out), and four files fewer: `useCropLoad`, `useCropSave`, `draftEdits`, `ChoiceSelect`, `MoonPreferenceSelect` and `cropFieldText` went, `useCropEditor` and `cropDraftReducer` came. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| The crop editor on one hook, `useCropEditor`: the read, the draft, the photo, the leave prompt, the focus once and the save on `useSave`, which reads the catalogue again as the other forms do | [Loaded data](architecture.md#loaded-data), [Catalogues](catalogues.md) |
| The draft changed through one reducer of named actions (`cropDraftReducer`), each action carrying any key it adds | [Loaded data](architecture.md#loaded-data) |
| One `rowStatus(row, initial)` for the dirty check, the row badges and the changes saved | [Loaded data](architecture.md#loaded-data) |
| A save whose read fails counts as saved: Back asks nothing, the words name **Refresh saved entry**, the editor shows the entry as it saved it and stays locked until that read | [Catalogues](catalogues.md) |
| The sections take their rows and the named actions; one field component for the selects and the moon preference | [Catalogues](catalogues.md) |

Choices made on the way, which stay:

- **A crop saved while the catalogue cannot be read again counts as saved** (question 6zh-1), with no database change: the editor shows what it wrote and saves again only after **Refresh saved entry**, since `save_crop` answers no versions.
- **One reducer of named actions** (question 6zh-2); a relationship's link and removal are actions, so no change is built from the render's copy.
- **The sections take their rows and the actions** (question 6zh-3), the fields one read-only view of the entry.
- **The editor focuses its heading once** (question 6zh-4); its host only brings it into view, and focuses the heading itself only for a family.
- **The small buttons on the kit** (question 6zh-5): the link `Button` and `IconButton`; the search results stay raw.
- Besides the questions: the words after such a save are the editor's own, "Saved, but the catalogue could not be read again. Refresh saved entry before saving again.", as the other forms' words send the person to **Refresh catalogue**, which the editor's page does not show (found in the browser).

The review of the part (22 December; four readers, each finding checked by a second reader, 8 agents) found that after a save whose read fails the photo showed its old version again, an override read "Inherited" again and a removed row still said it would be removed; that a **Refresh saved entry** that failed hid why Save was off; that the reducer made a linked row's key itself, so it was not pure; and that no test checked the lock any more (the draft is clean after such a save, so Save was off either way), nor that an emptied depth stays empty. Each is fixed, from a failing test, or covered by a test checked against a mutation.

The browser check (a crop from the list and from the growing calendar; its details, care, a depth, a companion and a rotation link, a calendar activity with two windows, Discard, Save; a save with the reference read refused, then Back and **Refresh saved entry**; a reader's view) on part 6zg said "Saved successfully, but refresh failed" and asked to leave unsaved changes after such a save. On this part Back asks nothing, after one fix from a failing test (the words named a button the page does not show). The cultivar's photo was not tried in the browser; its UI tests cover it. The leave prompt's row of "Smaller catalogue problems" was already true before this part (the prompt says why it cannot save and offers no Save and leave), so it went too.

### Part 6zi, done: the reference editor, the growing calendar and the language dialog

On the branch `stage/6zi-catalogue-reference` (22 December); each new behaviour started from a failing test, and no list grew. It brought the counts down: hooks handing out state setters one fewer (`useCalendarFilters`), status lines written by hand three fewer (`GrowingCalendar`, `CatalogueLanguageDialog` and `LanguageForm` on the kit's `ErrorText`), unchecked casts one fewer (32 to 31), and four files fewer: `useCalendarFilters`, `CalendarConfiguration`, `CalendarProfileSelect` and `CalendarSettings` went. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| The reference rows ask `isTranslatableCatalogueField` which fields have a translation, instead of keeping a list of their own; a coverage row is no longer read under the profile table's name | [Content languages](catalogues.md#content-languages) |
| The growing calendar in its own folder, `features/catalogue/growing-calendar`, its filters one state value with one change; the month field among the catalogue's shared components; `docs/catalogues.md` names the reference editor's four tables | [Architecture](architecture.md), [Catalogues](catalogues.md) |
| **Refresh calendar** is the catalogue sections' Refresh: it reads every catalogue part on screen again, the translated names too, says when it failed above the calendar it keeps, and a read the store makes on its own fails quietly | [Navigation and growing calendar](catalogues.md#navigation-and-growing-calendar), [Loaded data](architecture.md#loaded-data) |
| The language dialog's draft in a keyed editor that also holds the dialog's sheet, so no effect copies a running save up; the form's Close with changes on the shared leave prompt | [Editing catalogue translations](localization.md#editing-catalogue-translations) |

Choices made on the way, which stay:

- **A refused Refresh of the growing calendar says so again** (question 6zi-1), above the calendar it keeps, until Refresh is pressed again, as before Stage 5; the words are one sentence, "Could not load calendar guidance. Use Refresh calendar to try again." (found in the browser: they said "try again" twice).
- **The growing calendar's own folder** (question 6zi-2), so `reference` holds the reference editor only.
- **A keyed editor holds the language draft and the sheet** (question 6zi-3); a reload opens the form afresh, as before.
- **The language form's Close with changes opens the shared leave prompt** (question 6zi-4), as Escape, the X and a press outside already did.
- Besides the questions: the shared leave prompt still calls a form's submit with a stand-in event (`useFormLeave`, for every form), so the draft's submit takes an optional event rather than none.

The review of the part (22 December; four readers, each reader's findings checked by a second reader, 7 agents) found that a read the store made on its own and that failed put the words over the calendar, against "Loaded data"; that **Refresh calendar** did not read the translated names again; that the guide said it read "the catalogue" and that its words stayed until a read succeeded; that the architecture guide counted `growing-calendar` among the parts with their own repository; and that the guide did not yet name the reference editor's four tables. Each is fixed, the first two from failing tests; the Refresh is also off while it reads, so an earlier read's failure cannot arrive after a later one.

The browser check (the growing calendar by month and by year, Previous and Next, a search and an activity, the garden's crops, a crop and back with the scroll kept, the calendars and coverage of the settings, a Refresh refused and one that reads; a crop name's languages: a change and Close, Stay, Save and leave, Escape while a save runs, a conflict from a second tab and Reload; a reader's view) on part 6zh said nothing after a refused Refresh, and the form's Close showed its own copy of the leave prompt inside "Catalogue languages". On this part the refused Refresh says so above the calendar and the next one takes the words away, and Close opens "Unsaved changes" over the dialog; everything else is as on part 6zh.

### Part 6zj, done: the work calendar and the crop ideas

On the branch `stage/6zj-work-calendar-and-ideas` (22 December); each new behaviour started from a failing test, and no list grew. It brought the counts down: compiler opt-outs two fewer (10 to 8: `useWorkLoad`, `useOpenEntry`), save guards written by hand two fewer (3 to 1, the same two), files that hold a raw state setter two fewer (4 to 2) and setters handed out one fewer (11 to 10: the load's `setError`), status lines written by hand three fewer (52 to 49: `WorkCalendar`, `AreaCropIdeas`, `BedSuggestions`). The files stay 888: `useWorkLoad`, `useOpenEntry`, `useWorkFilters` and `useCalendarRange` went, `useWorkCalendar`, `workCalendarState`, `useCropIdeas` and `SuggestionStatus` came, and `usePlanRequest` stays. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| The full calendar on the store's queries: the list of gardens (`gardenListQuery`, kept in step by `useGardens`) and one `workQuery` per covered garden, the copy the workspace reads for its own; what is shown stays while it is read again, shown again within a minute it reads nothing, and a read the store makes on its own fails quietly; **Refresh calendar** reads the list and the covered work whatever their age and says when it failed over the agenda it keeps | [Loaded data](architecture.md#loaded-data), [Inspect and edit](activities.md#inspect-and-edit) |
| One hook, `useWorkCalendar`, so `WorkCalendar` only draws; the dates and the filters in one reducer of named events (`workCalendarState`, the agenda's range one of a day, the month or all dates, overdue opening all dates); opening an entry on `useSave`; the workspace's `fullRevision` gone: a save made from the calendar reaches the open garden's copy, and one in another garden reads that garden's work again (`otherWorkChanged`) | [Architecture](architecture.md) (the Calendar row), [Loaded data](architecture.md#loaded-data) |
| The crop ideas in one hook, `useCropIdeas`, on the bed editor's `mixedPattern` and `ComponentPicker`; one `SuggestionStatus` for both editors: each failure an alert of its own, a catalogue that cannot load said once, Retry as wide as its words | [Care and reliability](suggestions.md#care-and-reliability), [Architecture](architecture.md) (the Advice row) |

Choices made on the way, which stay:

- **One work query per garden** (question 6zj-1), the copy the workspace reads, and the list of gardens on a query, under the store's rules; all gardens is one read per garden.
- **One reducer for the dates and the filters** (question 6zj-2), with the range a union and the overdue rule inside it; the callback between the two hooks went.
- **The filter sheet and the shared fields are left for part 6zl** (question 6zj-3), with the notes and Actual state (the item in "Other deep modules" below).
- **One status component for both editors** (question 6zj-4): failures as alerts, Retry as wide as its words; in the garden's crop ideas Retry no longer spans the panel.
- Besides the questions: `usePlanRequest` stays a small hook beside the read, as the plan waits for a running read and is dropped by a failed one; a save made from the full calendar in another garden still tells the calendar (`otherWorkChanged`), as a save's answer reaches only the open garden's copy; the UI stand-in of `loadGardensWork` answers only the gardens it is asked for, tasks and records alike.

The review of the part (22 December; four readers, each reader's findings checked by a second reader, 8 agents) found that a change saved from the full calendar in another garden (a record, a plan, a cancel) did not reach the calendar until it was read again; that the list of gardens, read before a garden was made or shared, kept that garden out of the calendar, and could leave the open garden itself out; that a comment and a sentence of the architecture guide still said no save tells the calendar; that the stand-in listed a record once per covered garden; that the bed editor said a catalogue that could not load twice; and that five paths had no test (an entry that cannot be opened, a plan waiting for a running read, a list read that fails quietly, overdue chosen anew, the crop ideas' component kept while the date changes and their Retry). Each is fixed, the bugs from failing tests, the five paths by guard tests checked against mutations; a plausible one, a joined alert that repeated its first failure, went with the alerts of their own. One finding was refuted (the plan's count of files).

The browser check (two gardens with planned and recorded work: the full calendar for this garden, all gardens and a chosen one, a day, the whole month, all dates, overdue, the phone sheet's filters at 390 px, Refresh refused and again, an entry opened, an activity planned from the seasonal guidance, the calendar closed and shown again; the garden's crop ideas for a mixed row area with a failed read and Retry, and the bed editor's) on part 6zi emptied the agenda after a refused Refresh, read again each time the calendar was shown, and said a crop ideas failure in a status line with a Retry as wide as the panel. On this part a refused Refresh keeps the agenda and says so, the calendar shown again within a minute reads nothing, and both editors say a failure in an alert with a Retry as wide as its words; everything else is as on part 6zi.

### Part 6zk, done: the catalogue lists

On the branch `stage/6zk-catalogue-lists` (22 December); each new behaviour started from a failing test, and no list grew. It brought the counts down: status lines written by hand seven fewer (49 to 42: the plant, mulch, product and seed mixture panels, a family's page, `CropLoading` and `ReferenceLoadState`), hooks that hand out setters one fewer (10 to 9: `useReferenceListState`), and the files four fewer (888 to 884: nine went; `CatalogueLoadState`, `AdminCheckAlert`, `catalogueList` and `catalogueView` came, and `mulchEditing` became `mulchGroup`). What it built, and where it is described:

| Built | Described in |
| --- | --- |
| The administrator flag beside the data: `isAdmin` out of the five catalogue data types and `withAdministrator` gone; a section shows its list once its read and the flag are both known; a failed check shows every list as to a reader, is said over the page and over the seasonal guidance with Try again (`AdminCheckAlert`), stays known while it is read again and fails no reload; the bed editor reads no flag | [Loaded data](architecture.md#loaded-data), [Using the catalogue](catalogues.md#using-the-catalogue) |
| One first-read state, `CatalogueLoadState`, for every section, the crop editor, a family's page and the seasonal guidance: what it loads, the failure in an alert, Try again, Back where the page has one; products say "Loading products…" | [Navigation and growing calendar](catalogues.md#navigation-and-growing-calendar) |
| One search (`searchEntries`, each entry's texts read as one line, sorted by the shown names in the reader's language) and one Previous and Next (`entriesBeside`) for the lists, one detail type (`CatalogueDetail`) and one view per panel (`CatalogueListView`: the list, a form or a plant's page); `PlantCatalogueEditor`, `PlantDetailNavigator`, `CatalogueSectionPanel`, `useReferenceListState` and `languageNameKey` folded into their callers | [Navigation and growing calendar](catalogues.md#navigation-and-growing-calendar), [Linked browsing](catalogues.md#linked-browsing) |

Choices made on the way, which stay:

- **The flag goes out of the data types** (question 6zk-1), and a failed check shows the lists read-only, as the page already said it would.
- **One load state** (question 6zk-2), with "Loading products…" and Try again in every section.
- **One view type for the five panels** (question 6zk-3), the removal, the search and the message beside it.
- **`PlantDetailNavigator` goes** (question 6zk-4): every caller is under the page's provider; `useWorkspaceNavigation()` throwing without one waits for part 6zl.
- Besides the questions: the reference rows keep their own search, as their sections without names keep their stored order; `mulchEditing.ts` became `mulchGroup.ts`, holding the group type only; the seed mixtures' message line is the kit's `SuccessText`; a family's page says "Loading plant catalogue…"; the products' search reads its texts as one line, as the other lists do, where each text was read on its own.

The review of the part (22 December; four readers, each reader's findings checked by a second reader, 8 agents) found that with the administrator check failing, opening an entry read the check again and again and never showed the page, and that any read of the check again (Try again, a Refresh, a section shown for the first time, the languages dialog) hid what the sections showed, the alert and its Try again, which the browser check had also found; that a Refresh then said the catalogue or the calendar guidance could not be read while only the check had failed, and the seasonal guidance did not say why its settings were gone; that the search no longer ran from one text into the next, as the lists searched before; that no test could tell the order in the reader's language from a plain one, or saw the calendar wait for the flag; that the guide said too little of the reference search and too much of the crop search; that `useDetailFocus` called the form's key an entry id; that two test helpers were copied; and that two components had file headers. Each is fixed, the bugs from failing tests, the paths without a test by guard tests checked against mutations. One finding was refuted (the plan's count of files).

The browser check (as an administrator and as a reader: each section's list, a search, the order, an entry opened, Previous and Next, Back; a family's page from a crop; a family added, found and removed; first reads refused and Try again in each section; products while they are read; a refused administrator check; a crop whose guidance cannot be read; products seeded under two categories; the phone at 412 px with its section picker) on part 6zj showed a connection error in every section under a refused check, said "Loading reference guidance…" while products loaded, said a refused products read in words of its own with no Try again, and offered no Try again for a crop whose guidance could not be read. On this part a refused check lists each section's entries to view under the page's alert and Try again makes them editable, each refused first read says why with Try again, and products say "Loading products…". It also found that opening an entry under a refused check read the check in a loop, fixed from a failing test before the review. Everything else is as on part 6zj.

### Part 6zl, done: the screen rows, first half

On the branch `stage/6zl-screen-rows` (22 December); each new behaviour started from a failing test, and no list grew. Part 6zl is in two (question 6zl-1): this half took the three bugs, the navigation, the filter sheets, the notes, the garden settings' dialogs, the workspace header's rows and Actual state's names; parts 6zl-2 and 6zl-3 take the messages (`validationError`, the translated text), the planner and domain logic rows, the small files, the account rows and the workspace values worked out twice. It brought the counts down: hooks that hand out setters one fewer (9 to 8: `useCalendarFilters`), compiler opt-outs two fewer (8 to 6: `GardenNotes` and `PhoneNotesPage`), non-null assertions one fewer (27 to 26: `CatalogueContent`), the lint baseline 143 to 142; the files three more (884 to 887: `filterDraft`, `Chevron`, `focusIfShown` and `activityPlace` came, `HeaderChevron` went). What it built, and where it is described:

| Built | Described in |
| --- | --- |
| Three bugs, each from a failing test: a record made in the full calendar is in Actual state on the way back; on a phone, Calendar from the notes closes them, and Back returns to the draft (the notes screen provides a `ScreenNavigationScope`, as a sheet does); a day shown as its latest record is read again as the day, so work recorded on a day already recorded shows, and a transplant recorded today on today's layout draws its plants (the bug of part 6r: the database held them, Actual state kept the day's earlier record) | [Inspect and edit](activities.md#inspect-and-edit) |
| One navigation for every screen: `useWorkspaceNavigation()` fails with no provider above; the pages before the workspace (the session check, its failure, the sign-in and the password change) sit in one with no destination and under one store of loaded data, so their sheets and Help work as the workspace's; every menu entry asks or acts in one shape; `onOpenCalendar` is gone from the shell; the tests mount screens through `tests/support/ui/navigation.mjs` | [Addresses](architecture.md#addresses) |
| One rule for a filter sheet's draft (`filterDraft`: started, changed, cleared, closed, applied) for the work calendar, the notes and Actual state; `useCalendarFilters` hands out no setter | [Follow the code](architecture.md#follow-the-code), [Inspect and edit](activities.md#inspect-and-edit) |
| The notes' parts each read a narrow value, and the notes screen compiles; the garden settings section holds a delete, a reload or a leave through `useSave`, and the dialogs no longer copy their busy state up | the code |
| The header's rows: one `Chevron` with a size, `PhoneRetry` in the activity detail, one place line (`activityPlaceLabel`), `focusIfShown` in eight places; Actual state's two tasks named apart (`activity`, `focusTask`) | the code |

Choices made on the way, which stay:

- **Two halves** (question 6zl-1), the split above.
- **No fallback provider** (question 6zl-2): the pages before the workspace get a navigation with no destination, not a default, because their sheets and Help need one.
- **One draft rule, two fields components** (question 6zl-3): the calendar's and Actual state's fields differ on purpose (the calendar's empty status means cancelled work hidden; it names gardens and has a scope select).
- **Each bug from a failing test** (question 6zl-4).
- Besides the questions: the module is `filterDraft.ts`, not `filterSheet.ts`, as the disk does not tell it from `FilterSheet.tsx`; the pages before the workspace share one store from the session check to the sign-in, as their navigation's leave prompt saves through `useSave` (found by the browser check: the sign-in page was blank, and the UI tests' root, which puts a store over every screen, had hidden it); the row of `recordedSeedbed.ts` is dropped, as the type has two users.

The review of the part (22 December; four readers, each reader's findings checked by a second reader, 7 agents) found that every save from the full calendar now read Actual state's day again, which put the day in place of finished work with no record of the garden; that Actual state's inline filters wrote into the draft of a phone sheet left open when the layout became a computer's, so they stopped applying; that the comments of the screen scope and of the menu still said only a sheet gives the menu its way out; that the account tests drew the sign-in and password pages with no navigation, unlike the app and the guide; and that a test passed two screens without keys. Each is fixed, the two bugs from failing tests; with the first, a refresh reads finished work again as itself, and a record shown as its day keeps its scene only for a newer record of the day, so a correction made elsewhere still starts it afresh. One finding was refuted: the page alone's guard on the full calendar, left without a caller, had never failed a test (an assertion in a click handler is only printed); its leftovers are gone. The reader of the notes, the settings and the rows found nothing.

The browser check (a record made in the full calendar, then Actual state; a transplant recorded today, read in the database and drawn before and after a reload; the menu's Calendar from the draft, a bed and the notes, and Back; a garden delete held while it runs and let go when it fails; on a phone, the sign-in page's menu, the notes of a draft with Calendar and Back, the notes' and the work calendar's filter sheets started, changed, closed, applied and cleared, and the chevrons drawn) on part 6zk showed Actual state empty after the full calendar's record, the transplant's area with no plant until a reload, and on a phone the calendar's Back returning to the notes. On this part each shows the record, the plants and the draft. It also found the sign-in page blank on this part before the fix above. Everything else is as on part 6zk, the chevrons the same pixels. Actual state's agenda sheet was not reached on a phone: its garden map shows a calendar only once a revise opens it.

### Part 6zl-2, done: the messages, the small files and the account rows

On the branch `stage/6zl2-messages-and-logic` (22 December); each new behaviour started from a failing test, and no list grew. The second half of part 6zl is in two again (question 6zl2-1): this part took the messages, the small files and moves, the account rows, the small resets and the workspace values worked out twice; part 6zl-3 takes the planner and domain logic rows left in "Repeated code" and "Logic and smaller structure" below. It brought the counts down: setters given translated text 17 to 0, `validationError` and the `DataError`'s `text` option gone, the lint baseline 142 to 141 (an object literal prop: the notes' garden), the files five fewer (887 to 882: seven small files went, `NewPasswordFields` and the draft history's `utils` file came). The architecture check now reads each setter's whole argument, and found more than the 17: the bed editor's state, the leave and sign-out checks, the composters' saves, the Undo message, the workspace model and the garden form. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| Every domain check (the catalogue's, the mulch types', the seed mixtures', the activities' and the records') returns a `Message` and takes no translator; the repositories use `invalidError`, and the screens word a refusal while they draw | [Text stays in the catalogs](localization.md#text-stays-in-the-catalogs) |
| A screen keeps a key, a `Message` or a `DataError` in its state, never the worded text: a refusal, a saved line, the bed's copy message, the sign-up notice, the catalogue import's report and the Undo message are worded again after a language switch; the leave and sign-out checks answer with a `DataError`, which holds no text | [Text stays in the catalogs](localization.md#text-stays-in-the-catalogs) |
| The small files folded (`useDarkMode` into `useTheme.ts`, `CropName` into its caller, `seedbedLineKey` and `mixedPattern` into the domain, the three one-constant files) and the exports moved to their folders (`focusDraftActivity`, the plan calendar's entry type, `ActualFields`, the advice ids, the draft history's helpers) | the code |
| One `NewPasswordFields` for sign-up and the password change, with the minimum length once, which its hint is worded with; one CSS rule for the phone's top row; the account's language options from the list of interface languages; the language provider resets on its stored language alone | the code |
| Each workspace value worked out once: whether the drafts show their list (`WorkspaceShown.choosingDraft`), the inline dialog, Open drafts (through the page change, which answers the open forms and dialog first), owner status (the settings panel, which draws the sharing section), a phone detail's subject and the notes' garden | the code |

Choices made on the way, which stay:

- **Two parts** (question 6zl2-1), the split above.
- **The checks return a `Message`** (question 6zl2-2), as the layout's do.
- **Keys or failures everywhere** (question 6zl2-3), not only in the long-lived states.
- **The garden editor's type files stay** (question 6zl2-4): each holds one concern with its own readers; the row is dropped.
- Besides the questions: `mixedPattern` went to `domain/layout/areaPlan.ts`, not `rowPattern.ts`, which would have made a type cycle; the amendment fields take `plainInput`, so they look as every other field (a darker border and the focus ring); `planColumns` is written in its two screens, which the styling check allows; the catalogue import's hook words its own report from what it keeps; of the small resets three were done by earlier parts (the bed page stops resizing while it draws, the bed editor's references no longer reset by hand) and the bed tool's stays; `CropGuidancePanel` and `PageBackLabel` stay, as they do more than forward.

The review of the part (22 December; four readers, each reader's findings checked by a second reader, 7 agents) found that the open draft's failed save now reached the garden settings' dialogs as a conflict, so Delete garden offered Reload garden, whose reload saves the draft first and fails the same way; that the comment on `english` still called it the default of validators; that three catalogue panels' comments said a save writes their line; that the messages check's self-test left out three of the patterns it relies on, its header did not name the rule, and the guide claimed more than the check reads; and that the amendment fields' new look was not recorded as untested. Each is fixed, the bug from a failing test: the save's failure is a refusal again, in its own words. The reader of the small files, the account rows and the workspace values found nothing.

The browser check (a bed's copied area, a mulch type refused and saved, and a planned activity refused in the full calendar, each before a switch to Italian; the dark theme on the area and garden canvases; the advice's crop names; sign-up and the password change with a short password and a mismatch; the garden settings and sharing as owner and as member; Open drafts from Actual state; on a phone, a bed's notes and Back, the notes tab and the recap's drafts) on part 6zl showed the copied area's message, the saved line and the planned activity's refusal still in English after the switch. On this part each is in Italian. Everything else is as on part 6zl, the canvases the same pixels. The amendment fields were not reached: they show on a soil preparation activity, which the check's garden has none of.

### Part 6zl-3, done: the planner and domain logic rows

On the branch `stage/6zl3-planner-logic` (22 December); no list grew, and each rewritten case has a test, which held before the change as well. It took the rows parts 6zl and 6zl-2 left in "Repeated code" and "Logic and smaller structure", and found five of them done or never true: the ground catalogue was already a query, `useWorkspaceRequests` had no assertion left, `EditorSidebar` registers no Back, the change facets were already a typed list read at the boundary, `pendingCropKeys` was never a name in the code, and the seedbed's date field already used the kit's. It brought the counts down: the lint baseline 141 to 138 (non-null assertions 26 to 24, the month titles; unsafe casts 31 to 30, the region code), clock reads in the domain 2 to 0 and JSON text compared there 2 to 0, each now held by `layers.test.mjs`. The files are four more (882 to 886): `PageBack`, `sameData`, the plan calendar's agenda and the look it shares with the month. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| `formatMonth` and `formatInstantDay` beside `formatDay`, for the month titles and the drafts' dates; the drawn lists' React keys through `plantSelectionKey` and `areaKey` (nine lists) | [Code style](code-style.md#values) |
| One rule each for a cut's green manure draft, the seedbed links by key and the crops sown by hand; the plant outcome form given the picked crops; the remaining-crop type exported once | the code |
| A planting removal checks first that its beds and areas exist; the undo returns its beds; a proposal's instructions stay a list until the recap; the plan calendar's items take one case at a time | the code |
| The domain is given the day (`combineWork`, the catalogue export's file name) and compares data with `sameData`, never as JSON text | [Code style](code-style.md#functions-and-types), [Architecture](architecture.md#layers) |
| The work calendar's scopes, the filters' status and activity, a related activity's status, the outcomes' and the removal review's activity, a location's region and the mass units typed from their lists, the filters' selects through `values` and `onChoose`; the green manure profiles named from a table; the plan calendar's agenda a component | [Code style](code-style.md#values) |
| One `PageBack`: Back in the header, or a button here, asking first | the code |

Choices made on the way, which stay:

- **Ids stay** (question 6zl3-1): a new thing's id comes from `crypto.randomUUID()` where it is made; the rule is written beside the clock's.
- **No single crop rule** (question 6zl3-2): the batch-first rule the plan asked for is not safe, as the checks compare a row's chosen batch with the crop its positions are planned for. `positionCropKey` keeps the row's own crop first and `companionCrop` the batch; they share the crop of an only seedbed line.
- **One `PageBack` for three** (question 6zl3-3); `SettingsBack` stays, as its button sits inside a panel and asks only in a sheet.
- **The two effects that lift state stay** (question 6zl3-4), each with a comment that says why; their item stays for Stage 8 (below).
- **The harvest days' order is a rule in the comment** (question 6zl3-5): sorting inside would change the matches.
- Besides the questions: `massUnits` is in `shared/units/mass.ts`, beside the grams, not in the domain; the work calendar's scopes are beside the one screen that offers them; the agenda's look is a file of its own, as the lint budget refuses a second component of 43 lines in the calendar's file. **Visible**: a planner row or a garden whose fields only come in another order no longer counts as changed, so a correction changed back to the saved garden closes without asking.

The review of the part (22 December; four readers, each finding checked by a second reader, 8 agents) compared every rewritten function with the old one case by case, the month titles and the drafts' dates in two languages and in time zones behind and ahead of UTC, the React keys, each typed value against where it arrives at runtime, the three Backs, and the tests, checks and guides. It confirmed five problems. The plant outcome form listed its crops by each crop's first plant in the area, not its first picked plant, which changed the order of the weight fields and of the saved groups: fixed from a failing test, with `pickedCrops` beside the outcome's reducer. A sowing batch's seed counts still keyed each line by its crop alone, so two varieties of one crop shared a key, while the guide now said every drawn list used the key functions. The guide's new sentence on a select's choice contradicted its rule for a select of the app's values (`values` and `onChoose`), which the filters now follow, so `oneOfOrAny` went. A comment named the catalogue's last Back label "Cancel". The two new checks read comments, and misread code: the JSON one paired a key with a later, unrelated compare of the same statement, and the clock one missed `Date.now` passed on; each now reads the code alone, with a self-test of each case. It found the document compare's new indifference to the order of fields intended: a correction changed back to the saved garden no longer asks before closing.

The browser check (the planner's layout work, its work item and the plan calendar's agenda, dated and scheduled; the full calendar's scope options, all gardens, overdue work, one activity and the next month; Back from the calendar to a bed, through the seasonal guidance's calendar profiles and back; the catalogue's Back from a new mulch type, and the export's file name; the gardens' create form and its Back; the draft's header and the drafts' dates; on a phone, a note started from the notes tab, which hides the header and the tabs) gave the same 29 steps on part 6zl-2 and on this part. It did not reach the plant outcome form, a planting removed and undone, or the green manure options; the unit and UI tests hold those.

### Part 6zm, done: the memos and the lint baseline

On the branch `stage/6zm-memos-and-baseline` (22 December); each new check started from a failing test, and no list grew. It brought the lint baseline down from 138 to 69 in two rules: unsafe casts 30 to 0 and non-null assertions 24 to 0, both rules now errors; functions over 50 lines 3 to 0, an error too; parts over eight props 11 to 6 and objects built as props 70 to 63, the 12 outside the five screens (question 6zm-1). Hand-written memos went from 42 to 29. Eight casts stay, each switched off with its reason: six at the database's edge (question 6zm-3), the area plan's check and the bed editor's area edit; the draft review's, from part 6ze, makes nine. The files are four more (886 to 890): `formControl.ts` and the three rows of the long forms. What it built, and where it is described:

| Built | Described in |
| --- | --- |
| Saved data read through guards (`isObject`, `isOneOf`, a private guard for the catalogue file), lists read by their index or `find`, records spelled out, and the casts that stay switched off with their reason | [Code style](code-style.md#functions-and-types) |
| `isFormControl` for the form controls the leave prompt and the plant form focus, as a test's window has no `HTMLInputElement`; a form's submit takes the event only when the form sends it, so the leave prompt calls it without one | [Code style](code-style.md#react) |
| One part per row of the seed mixture's components, a crop's depths and the seedbed's completed lines | the code |
| The work calendar's phone commands, its agenda (the harvest as its children), the notes' form and filters, the language field's target, the bed's look, access and handlers, each passed as one value of its own | the code |
| A reason after "Kept by hand:" above each memo that stays, and `memos.test.mjs`, which lists them; a callback an effect reads reaches it through an effect event | [Code style](code-style.md#react) |

Choices made on the way, which stay:

- **Two rules stay counted** (question 6zm-1): the 69 warnings left are the groups the five screens pack for their parts, and only their rebuild removes them; a switch-off on each file would guard less than the count does. Their item is in "The five screens" (below).
- **Every memo that stays says why** (question 6zm-2): a cost (a canvas, text measured, every record read, a plan laid out or checked, the crop ideas) or an identity an effect, a store or a context reads.
- **The database's edge keeps its casts** (question 6zm-3): where a select or a function names the columns and the domain reads the row whole, a guard would be a second model of the table.
- **Only the cheap memos went** (question 6zm-4), and those an effect event replaces or the compiler keeps by the same values, which a test of the compiled file shows where it matters; the profile of the bed canvas and the planner (below) found no difference.
- Besides the questions: a crop whose family is not in the catalogue now stops `snapshotPlant` with an error that says so, where it failed reading the family's name before; a plant outcome read from a record is the repository's (`storedOutcome`), not the domain's. **Visible**: nothing.

The review of the part (22 December; four readers, each finding checked by a second reader, 7 agents) compared each cast and `!` that went with the old code on the inputs they hid, each form that the leave prompt now saves without an event, the split rows and the regrouped props with every caller, each dropped memo with what the compiler keeps, and the tests, checks and guides. It found no change of behaviour and confirmed six problems. The memo check missed a memo written with its type (`useCallback<…>(`), so the page Back registry kept one with no reason, and the counts were 42 and 29, not 41 and 28; the check now reads it, with a self-test. Two memos dropped as ones the compiler keeps by the same values are not kept so: compiled, the calendar's records were sorted again on every render, and the crop ideas' plan was made again with the area choice's labels, so a new language worked the ideas out again. Both are kept by hand again with their reasons, each held by a test of the compiled file. The reason on the plan model's two kept memos was false, as the compiler keeps both: they went, with a test of what it keeps. The bed editor's switched-off cast and the lint config's comment overstated which casts stay and why, and Stage 6's table still said the baseline was dropped.

The browser check (a seed mixture's component added and removed; a crop's depth changed, its language buttons and their dialog, Discard, and the next crop brought into view; the mulch and product forms' language buttons; the planner's seedbed: a manual sowing saved, a count refused, a change saved from the leave prompt; a composter saved from the leave prompt; the garden's rename; the notes on a computer, with Cancel, the filters and a note saved from the leave prompt; on a phone, the notes' filter sheet, a note saved and one discarded, and the work calendar's filter sheet, its Tools sheet, Refresh and Calendar sync; the gardens list with a second garden, a failed read and Try again; and a profile of the bed canvas and the planner: three rounds of bed selections and of the planner opened, one of a bed opened with an area added) gave the same 82 steps on part 6zl-3 and on this part. The profile's slow events (the browser's Event Timing over 16 ms) did not change: about 210 ms over twelve bed selections, 760 ms for a bed opened with an area added, 1,100 ms for the planner opened; no long task in either. It did not reach the seedbed's completed lines, which need a sowing recorded; the UI tests hold those.

### The five screens

- **Workspace: the state hooks and their counters.** Parts 6d to 6i (above) gave the workspace one navigation model, queries for its reads, `useSave` for its changes, one open draft, values of their own for every screen and a `Parts` type for every hook; `Workspace`, `WorkspaceScreen` and the workspace's setters are gone. What stays: the state-only hooks (`useDraftList`, `useDraftSelection`, `useCorrection`, `useWorkspaceRequests` with `useFullCalendar` and `useWorkspaceHistory`, `useWorkspaceNotes`) hold state whose rules live in the action hooks, which own none, and the controller spreads them into one value; three "latest answer wins" counters stay (the refresh's, the follow's, the full calendar's). A confirmed bug of Stage 2 came from this shape (a remembered draft opened over a new one).
  Where: `src/features/garden-workspace/hooks/useWorkspaceController.ts:78`, `src/features/garden-workspace/hooks/useDraftState.ts:39`, `src/features/garden-workspace/hooks/useWorkspaceRequests.ts:91`, `src/features/garden-workspace/hooks/useWorkspaceRefresh.ts:71`.
  Action: fold each state-only hook into the hook that owns its rules, with the data modules (step 14); the counters go with the reads they guard. The model also takes over what is left of Back (Stage 5, "Back and the open garden").
  First test: the UI tests through `tests/support/ui/workspace.mjs` guard the move; the model's unit tests, among them "opening the full calendar during a correction asks first; Keep editing keeps the correction", the reads of `tests/ui/garden-workspace/workspace-reads.test.mjs`, the drafts of `tests/ui/garden-workspace/workspace-drafts.test.mjs` and the midnight tests of `tests/ui/garden-workspace/workspace-today.test.mjs` stay.
  Size: M.

- **The two lint budgets.** `react-budgets/max-props` and `react-budgets/no-object-literal-props` are the last rules `lint-baseline.json` counts: 6 parts over eight props and 63 objects built as props, all in the five screens (33 in the workspace, 21 in the garden editor, 8 in Actual state, 7 in the planner). Most are groups a screen packs for a part (`selection={{ … }}`, `handlers={{ … }}`) so that the part stays under eight props. Part 6zm (above) fixed the 12 outside the screens (question 6zm-1).
  Where: `src/features/garden-workspace/components/screens/WorkspaceInspection.tsx:26`, `src/features/layout-editor/garden/components/GardenCanvas.tsx:75`, `src/features/actual-state/components/GardenCalendar.tsx:117`, `src/features/planning/components/cards/TransplantCard.tsx:110`.
  Action: each rebuild gives its parts values of their own, from the screen's reducer or a hook, or a frame with slots; when both counts are zero, both rules become errors and `lint-baseline.json` goes.
  Size: with the rebuilds.

### Repeated code

- **The phone flag is still passed down beside the hook.** The workspace hands `phone` down as a prop and in a context to parts that can ask `usePhoneLayout()` themselves; since Stage 6 every reader of the hook shares one store, so asking costs nothing.
  Where: `src/features/garden-workspace/hooks/useWorkspaceController.ts:59`.
  Action: each rebuild drops its `phone` props.
  Size: with the rebuilds.

Smaller repeated code:

| Where | Today | Action |
| --- | --- | --- |
| `src/features/planning/utils/draftCalendarLook.ts:10`, `src/features/planning/components/PlanActivityList.tsx:18`, `src/features/planning/components/cards/PlanItemCard.tsx:12`, `src/features/planning/components/RecordedPlan.tsx:15`, `src/features/planning/components/cards/SowingDateCard.tsx:20`, `src/features/planning/utils/transplantDays.ts:10` | Six tables label the activity statuses, under four names. | After the Stage 7 name for planned/scheduled: one core table plus the extras each view needs. S |

### Shallow wrappers and small files

Every row is done; the last in part 6zl-2 (above). The garden editor's four type files stay (question 6zl2-4): each holds one concern with its own readers.

### Logic and smaller structure

Every row is done; the last in part 6zl-3 (above).

### Code that breaks the approved state rules

Every place the review found that breaks a rule of the State part of `docs/code-style.md`. Most are done inside a step above; the last column says where. Bugs found against these rules are in Stage 2.

| Rule | Place | Action | Done in |
| --- | --- | --- | --- |
| 1 Worked out | The language dialog's Close repeats its view; "changed" worked out twice | Lift the draft into the dialog | done in part 6zi |
| 2 Reads | Six components fetch in an effect; the fill readings not reset when their inputs change | Queries | done in part 6zf |
| 2 Reads | A language switch reloads data (the fill readings and the planner's review, part 6zf; the growing calendar and the gardens no longer take the translator, part 6zi checked) | Take `t` out of the load | done |
| 3 Saves | Five request-id schemes; components that save | `useSave`, built in Stage 5; saves into hooks | workspace step; the catalogue's done in parts 6zg and 6zh |
| 4 Drafts | The open draft held twice | One owner | workspace step |
| 4 Drafts | Edits accepted during a conflict | The lock, one "can edit" value | Stage 2; done in part 6t, from the document session |
| 6 Storage | Stored planner rows read while rendering | Rows saved with the draft | done (found so in part 6zl) |
| 7 Outside React | 19 phone-layout states | One media-query store | done (found so in part 6zl) |
| 8 Reducers | The workspace, planner, Actual state, garden editor and bed editor state | Reducers with named events | the five screens |
| 8 Reducers | Panel state and a ref of Actual state written by plain functions | A reducer in the page hook | done in part 6q |
| 9 Lifted | Children copy state up (the settings' delete and leave dialogs; the picker's went in part 6k) | One owner | done in part 6zl; Stage 3 deleted the recorded-garden copy |
| 9 Lifted | Effects copy state into a parent or another hook | Set it in the handler or while rendering | item below |
| 9 Lifted | `userId` in 24 files, in hook inputs only (part 6h); the shell's `onOpenCalendar` went in part 6zl | Read the session where it is needed | the five screens |
| 10 Context | The 64-member planner value with setters; the 29-member header value | Two contexts, named actions | done (found so in part 6zl) |
| 10 Context | Fallback providers that only tests reach | Mount tests in a provider | done in part 6zl |
| Refs | The Paste button reads the clipboard ref while rendering | Keep the copy in state | done (found so in part 6zl) |
| One status | 11 flags for 4 workspace loads; members | One status per load | workspace step; tables above |
| Keys, not text | 89 setter calls store translated text | Keep keys | done in part 6zl-2 |
| Small resets | Redundant, fragile or two-way resets | Tidy | done in part 6zl-2; the bed tool's stays |

- **Effects that set state, or lift it to a parent.** `react/set-state-in-effect` cannot see state set inside an effect event, through a local function or a callback prop. The old list: `CatalogueLanguageDialog.tsx` refreshes the shared translations (part 6zj took the work calendar's load, which reset itself in its effect: its reads are queries). Also: `useGardenEditor.ts` sets the editor context, which `garden-workspace/hooks/useEditorReturn.ts` copies on to the shell (part 6u took out the garden editor's copy of the queue status: the session reports it; part 6za took out the bed page's four: the plan saves in its actions, a resize stops while rendering, the garden asks whether the bed's plan is unsaved, and the garden editor alone names the bed); and one effect lifts state through an `on…Change` prop: `useGardenNotes.ts` (Stage 3 deleted the catalogue panels' `onEditingChange` chain; part 6zi the language draft's `onPending`). Effects that subscribe to media queries, the clock or a photo URL are allowed; only their redundant first update can go.
  Where: `src/features/garden-workspace/hooks/useEditorReturn.ts:19`, `src/features/notes/hooks/useGardenNotes.ts:136`, `src/features/layout-editor/garden/hooks/useGardenEditor.ts:128`.
  Action: work out what a parent needs while rendering, or lift the state to one owner. Part 6zl-3 tried both (question 6zl3-4); each needs more than a small change, so each stays for Stage 8 with a comment that says why: the notes' screen is the notes hook's own (focus and the browser's Back move it, and it can be open from the start), and held by the phone it would be passed down through the notes tab and kept in step on a computer too; the editor's context comes from the editor's own state (a click, an address or a bed asked for while drawing opens a bed), and the shell that names Back is beside the workspace.
  Size: M, in Stage 8.

- **Hand-written memos.** Done in part 6zm (above): 13 of the 42 went, and the 29 that stay say why, which `memos.test.mjs` holds.

## Stage 7. Names

The screens mostly use one word for each idea; the code often uses three to six, so a search finds only part of the code and an auto-import can pick the wrong one of two types that share a name. Names come after the rebuild because a module gets its names when it is written: do each area's renames in the same change as its rebuild in Stage 6, and the rest as one mechanical change per area. The SQL side of these names (tables, columns, functions, error codes, the version counter) is in Stage 4. When this stage is done, the code uses the words of the screen and the database, no exported name is defined twice, and each message key sits in the namespace of the place that shows it.

Skip any rename whose code Stage 3 deleted.

### The vocabulary

One word per idea, from the database to the screen. "Files" counts the files in `src` (and `tests` where given) that hold the words to change.

| Idea | Words in use today | Keep | Files |
| --- | --- | --- | --- |
| A dated state of the garden, one row of `garden_records` | record, event, history, snapshot, timeline | **record**; **scene** for its garden document (a draft's `document` is another shape and keeps its name) | about 40 src + 8 tests for the event names |
| What the Actual state screen shows on a day | Actual state, inspection, "Garden inspection" | **actual state** (`ActualState…`; `ShownState` for what is shown) | 60 src + 5 tests |
| Planned or completed work | activity, task, work, plan | **activity**; "work" only for an activity's instructions | about 35 src |
| The Plan draft screen | Plan draft, planner, Plan, review | **draft plan** in code; "review" only for the answer of `review_garden_draft`. (Default: the review's recommendation.) | about 60 src |
| What the draft review offers, and one line not yet scheduled | proposal, Suggestion, row, item | **proposal**, and **draft activity** for the line; "suggestion" then means crop ideas only. (Default: the review's recommendation.) | about 30 src |
| A kind of crop | crop, plant type, plant | **crop**; "plant" only for one plant in the ground. The tables and the saved `crop` key were renamed in Stage 4 | 38 src + 1 test for the types; the `.plant` key in 101 files |
| A product (compost, fertiliser) | product, ground | **product** | 18 src + 2 tests |
| The plan of a bed's areas | area plan, `BedPlans`, planting plan | **area plan**; "plan" keeps this meaning. (Default: the review's recommendation.) | 34 src |
| The totals panel of a garden or bed | Summary, Recap; Italian "Riepilogo" for both | **Summary** for the panel; **Recap** only for the phone home tab | 10 src + messages |
| "History" in Italian | storico (5 keys), cronologia (10 keys) | **cronologia**. (Default: the review's recommendation.) | 5 message keys |
| The photo of a note | photo, image | **photo** | 7 src + 5 tests |
| The version counter of a row | version, revision, `updated_at` | **version** (the SQL part was done in Stage 4) | notes and drafts repositories |
| A composter | composter, bin | **composter** in the client (SQL's "bins" is a matter of taste) | 26 src + 10 tests |
| The garden of the open workspace | garden, metadata | **garden** | 24 src |
| A rectangle, size or point in cm | `BedBounds`, `Rectangle`, `GardenDimensions`, `BedPosition` | **`RectCm`**, **`SizeCm`**, **`PointCm`** | 36 + 44 + 10 src |
| The pan and zoom of a canvas | viewport, camera, view | **camera** | about 23 src |
| One part of a row pattern | component (`RowComponent`), entry | **component** | about 6, in the planting folder |
| The list of drafts in the workspace | picker, chooser, `DraftChooser` | **draft list** | 20 src + 5 tests |
| The app frame around every garden | workspace (also one garden's page) | **shell** for the frame; **workspace** for one garden's page | 2 src + 6 tests |
| The tables of UI messages | catalogue (`Catalogues` in `i18n.ts`) | **message tables** | `i18n.ts` and 1 importer |
| Seasonal guidance | Seasonal guidance, `GrowingCalendar`, `seasonal.*` | **seasonal guidance** | 2 src + 5 tests |
| Deleting a row in SQL | delete, remove | `delete` (the SQL part was done in Stage 4) | the SQL functions and their repositories |

### Renames across areas

- **A stored record has five names in the code.** The database and the docs say record and scene; the client also says event (`GardenEvent`, `eventId`, `eventVersion`), history entry (`saveHistoricalEvent`, `deleteHistoryEntry`) and snapshot (`GardenEventSnapshot`), and reads the scene as `document`. One call passes `p_record_id: eventId`. "Inspection" and "actual state" name what the screen shows on a day, and "timeline" names a dialog and a list; they are renamed separately below. Where: `src/domain/records/gardenHistory.ts:17`, `src/features/records/api/recordCorrectionRepository.ts:33`, `src/features/records/api/recordRepository.ts:60`, `src/features/actual-state/utils/gardenInspection.ts:19`. Action: `GardenEvent` → `GardenRecord`, `GardenEventSnapshot` → `RecordWithScene`, `GardenEventDetails` → `RecordDetails`, `eventVersion` → `version`, `gardenHistory.ts` → `records.ts`, and `document` → `scene` on records. "Actual state" for the screen only: `Inspection*` → `ActualState*` (with `useInspectionMoves` → `useActualStateMoves`, `WorkspaceInspection` → `WorkspaceActualState`), `GardenInspection` → `ShownState` (with `inspectionDocument` → `shownScene` and `inspectionKey` → `shownStateKey`; 61 src + 10 test files). "History" stays only in UI text, for the list of records. Do it with the move of the record repositories into the `records` area (Stage 5). Size: L (about 40 src + 8 test files for the record names; about 140 src + 30 test files with the screen names).

- **Planned work is a "task", "work" or "plan" in the types.** The table is `garden_activities`; the client says `PlannedTask` (21 files, and it holds completed and cancelled rows too), `GardenTask` (5), `TaskDetails` (9), reads it in `taskRepository` and changes it with `revisePlan` and `completePlan`. The calendar page shows "Work" on its tab and "Activities" as the heading of the same list. Where: `src/domain/activities/gardenTimeline.ts:37`, `src/domain/activities/workModel.ts:51`, `src/domain/activities/workModel.ts:72`, `src/domain/activities/workModel.ts:83`, `src/domain/activities/taskWork.ts`, `src/features/records/api/taskRepository.ts:36`, `src/features/calendar/components/CalendarPage.tsx:59`, `src/features/calendar/components/WorkAgenda.tsx:32`. Action: `PlannedTask` and `GardenTask` → `Activity` (or `ActivityRow` for the bare row), `TaskDetails` → `ActivityDetails`, `taskStatuses`/`TaskStatus` → `activityStatuses`/`ActivityStatus`, `taskWork.ts` → `activityWork.ts`, `validateTask` → `validateActivity`, `TaskWork` → `ActivityWork`; merge `taskRepository` into `activityRepository`. Keep "work" only for an activity's instructions (`workItems`, `workRecap`). On the calendar page say "Activities" on the tab and the heading. Size: M (about 35 src files).

- **"Plan" names seven things, and the Plan draft screen has six code names.** "Plan" names the area plan (`BedAreaPlan`, 34 files), the planner's state (`Plan`), one activity (`revisePlan`), the drawing (`usePlanCamera`), seedbed lines, green manure, mulch and transplant positions. The screen is `DraftActivityPlanner`, `ReviewSchedule`, `PlanDraftController`, `Planner` (with `PlannerView`/`usePlannerView` and `PlannerActions`/`usePlannerActions`), `WorkspaceStandalonePlanner` and `RecordedPlan`. `docs/planting.md:29` ("Using the planner") describes the bed editor. Where: `src/domain/layout/areaPlan.ts:75`, `src/domain/layout/bed.ts:13`, `src/features/planning/types/planDraftTypes.ts:174`, `src/features/planning/components/ReviewSchedule.tsx:38`, `src/features/canvas/hooks/usePlanCamera.ts:2`. Action: the area plan keeps "plan" (`BedAreaPlan` → `AreaPlan`; drop `BedPlans`). The screen becomes "draft plan": `DraftActivityPlanner` → `DraftPlanPage`, `ReviewSchedule` → `DraftPlanEditor` (`ReviewScheduleProps` → `DraftPlanEditorProps`), `Plan` → `DraftPlanState`. `usePlanCamera` → `useCanvasCamera`. Retitle `docs/planting.md:29` "Using the bed editor". The activity functions are in the repository table below. Size: M (about 60 src files). (Default: the review's recommendation.)

- **A crop is `PlantType` in the code.** The screens say crop for the kind and plant for one plant in the ground. Stage 4 renamed the tables to `crops` and the saved key to `crop`; the code still says `PlantType`, `PlantSnapshot` and `CompanionPlant` for a crop, next to `plants++` counts of single plants. Where: `src/domain/layout/plantingPlan.ts:2`, `src/domain/catalogue/catalogue.ts:86` (`CompanionPlant`), `src/domain/layout/patternGeometry.ts:242`. Action: `PlantType` → `Crop`, `PlantSnapshot` → `CropSnapshot`, `CompanionPlant` → `CompanionCrop`. Size: M.

- **A crop of the catalogue is the target kind `plant`.** A family, a crop or a variety that a companion or rotation rule names is a `CompanionTarget` of kind `family`, `plant` or `cultivar`, while `PlantDetailTarget` says `crop`. The word is the database's too: `companion_rules.first_key` and `second_key` are written as `'plant:' || crop_id`, the table refuses a pair whose keys are out of order, and the client puts the two sides in order by the same text. `crop` sorts before `family` and `plant` after it, so renaming the client alone turns every family-and-crop pair around and the save is refused (found in Stage 6, where a test now pins the link). Where: `src/domain/catalogue/catalogue.ts` (`targetKinds`, `orderedTargets`), `db/migrations/202612130003_catalogue.sql:242`, `tests/unit/catalogue/catalogue-model.test.mjs`. Action: decide with the stored names: either rename in the migration (in place), the client and the catalogue export in one change, turning the family-and-crop pairs of an older export around on import, or keep `plant` and write it in the vocabulary. Size: S to keep, M to rename.

- **What the draft review offers is a `Suggestion`, and one line of the plan has four type names.** The review answers with `proposals` typed `Suggestion`, the word for crop ideas; one line is `PlannerRow`, `PlanItem`, `ScheduleRow` or `SavedPlanRow`. Where: `src/domain/activities/draftActivityPlan.ts:39`, `src/domain/activities/draftActivityPlan.ts:69`, `src/domain/activities/draftActivityPlan.ts:77`, `src/domain/activities/draftActivityPlan.ts:246`, `src/domain/activities/plannerRows.ts:25`. Action: `Suggestion` → `ActivityProposal` (field `suggestion` → `proposal`, `suggestionInstructions` → `proposalInstructions`), `PlannerRow` → `DraftActivity`, `ScheduleRow` → `ActivityToSchedule`; the other renames of these files are in the domain table below. Size: M (about 30 src files). (Default: the review's recommendation.)

- **The client and SQL name the same values differently.** A value followed from the screen to SQL is translated at almost every step. Action: rename the client side as below; Stage 4 renamed the SQL side. Size: M (about 15 src files).

  | Where | Client today | Rename to |
  | --- | --- | --- |
  | `src/features/records/api/recordingRepository.ts:72` | `requestId` (sent as `p_record_id`, the new record's id) | `recordId` |
  | `src/features/records/api/recordCorrectionRepository.ts:33` | `eventId`, `eventVersion` | `recordId`, `version` |
  | `src/features/records/api/recordRepository.ts:60` | `document` | `scene` |
  | `src/features/records/api/taskRepository.ts:86` | `completionEventId` | `completionRecordId` |
  | `src/features/notes/api/noteRepository.ts:66` | `imagePath`, `imageId`, `stageNoteImage` | `photoPath`, `photoId`, `stageNotePhoto` |
  | `src/features/notes/api/noteRepository.ts` | `note.date` (SQL `observed_on`) | `observedOn` |
  | `src/features/composters/types/fillReadings.ts`, `src/features/composters/api/composterRepository.ts` | `FillReading`, `recordFillReading` (SQL `garden_composter_readings`, `record_garden_composter_reading`) | "reading" everywhere: `ComposterReading`, `recordComposterReading`, `useComposterReadings` (today `src/features/composters/hooks/useFillReadings.ts`) |
  | `src/features/composters/api/composterRepository.ts:41` | `saveActualComposters` | `saveComposters` |
  | `src/features/records/api/draftRepository.ts:84` | `removeDraft` | `deleteDraft` |
  | `src/features/calendar/api/calendarSyncRepository.ts` | `subscriptionRequest(action)` | one function per action, as the SQL has since Stage 4 (`load_`, `save_`, `reset_` and `delete_garden_calendar_subscription`) |

- **Some words name two or more ideas.** "Scene" is a record's document, the derived state of a screen (`gardenEditorScene.ts`, `useAreaCanvasScene`, and the `scene` Actual state's parts read from `useInspectionShown`), what the camera frames (`CameraScene`) and the drawing context of a bed (`BedScene`). "Row" is a line of plants, an area kind, a plan line, a database row and a ground-work line. "Workspace" is the app frame and one garden's page. "Catalogue" is the plant catalogue and the message tables. "Summary" is the totals panel and a row without its document (`GardenSummary`, `GardenDraftSummary`). "Record" is a dated state, "Record done", `ActivityRecord` and `CatalogueRecord`. "Metadata" is the saved garden, extra activity columns, a block of JSX and auth metadata. `BedBounds` is any rectangle. Where: `src/features/actual-state/components/InspectedBed.tsx:33`, `src/features/canvas/hooks/usePlanCamera.ts:44`, `src/features/layout-editor/bed/components/drawing/BedDrawing.tsx:22`, `src/shared/i18n/i18n.ts:44`, `src/app/shell/GardensWorkspace.tsx:33`, `src/domain/layout/bed.ts:23`, `src/features/records/api/activityRepository.ts:68`. Action: "scene" only for a record's document: Actual state's parts name what they read `shown`, `CameraScene` → `CameraFrame`, `gardenEditorScene` → `editorSelection`, `BedScene` named for the drawing context it is (for example `BedDrawingContext`). "Row" only for a line of plants; "row area" for the area kind; the plan's lines as above; `DatabaseRow` for a database row. `GardensWorkspace` → `AppShell`; "workspace" stays for one garden. `Catalogues`/`catalogues` → `MessageTables`/`messageTables`. "Summary" only for the panel: rename `GardenSummary` and `GardenDraftSummary` (for example `GardenListItem`, `DraftListItem`). `BedBounds` → `RectCm` in `domain/layout` (since part 6v a name of `RectCm`, from `geometry.ts`, with the private copies gone; `LayoutFootprint` is `RectCm` plus an id and stays). Size: M.

- **Products are called "ground" in the code.** `groundRepository`, `useGroundCatalogue`, `GroundCatalogue`, `GroundEntry`, `GroundSection`, `GroundDetail`, `groundList`, `GroundCataloguePanel`, `GroundCatalogueForm`, `GroundEntryDetail` and the `ground.*` messages name products, while "ground work" is another idea. `groundSaveError` returns a message key, not an error. Where: `src/domain/catalogue/productCatalogue.ts:71`, `src/features/catalogue/products/api/groundRepository.ts:101`, `src/features/catalogue/products/components/GroundEntryDetail.tsx:22`. Action: `Ground*` → `Product*` (types, hooks, files and `ground.*` messages); `groundSaveError` → `productSaveMessage`. (Stage 3 deleted `rateSaveError` with the preparation-rate editor.) Size: M (18 src + 2 test files).

- **The screen uses two words for one idea.** One bed-editor button shows "Recap" on phones and "Summary" on wider screens; "Recap" is also the phone home tab, and Italian says "Riepilogo" for both. Italian says "storico" in 5 keys and "cronologia" in 10. Garden settings is "Impostazioni orto" and "Impostazioni dell'orto". Where: `src/features/layout-editor/bed/components/inspector/BedEditorToolbar.tsx:46`, `src/features/layout-editor/bed/components/inspector/BedEditorToolbar.tsx:71`, `src/shared/i18n/messages/phoneMessages.ts:8`, `src/shared/i18n/messages/uiMessages.ts:254`, `src/shared/i18n/messages/uiMessages.ts:310`, `src/shared/i18n/messages/uiMessages.ts:312`, `src/shared/i18n/messages/composterMessages.ts:128`, `src/shared/i18n/messages/groundMessages.ts:79`, `src/shared/i18n/messages/editorMessages.ts:414`, `src/shared/i18n/messages/gardenWorkspaceMessages.ts:139`. Action: show "Summary" on phones too and keep "Recap" only for the phone tab (give the Italian panel and tab two different words). Use "cronologia" in the 5 "storico" keys. Use "Impostazioni dell'orto" for garden settings. The calendar tab is in the activity item above. Only message files change. Size: S. (Default: the review's recommendation, for "cronologia".)

- **Repository names that still say something else.** A repository's exported names are the contract a backend rewrite keeps. The record repositories took their names when they moved into the `records` area (Stage 5): `loadActivity`, `loadGardensWork`, `reviseActivity` and `cancelActivity`, `completeActivity`, `loadRecord`, `loadRecords`, `saveRecord`, `deleteRecord`, `recordWithSceneFromRow`, and the files `recordRepository.ts`, `recordCorrectionRepository.ts` and `recordingRepository.ts`. Left: the rows below. Action: rename as in the table. Size: S to M (2 to 17 files per name).

  | Where | Today | Rename to |
  | --- | --- | --- |
  | `src/features/records/api/taskRepository.ts` | file `taskRepository.ts`, whose `activityFromRow` reads a listed activity; `activityRepository.ts` has a private `plannedActivityFromRow` on top of it | merged into `activityRepository` with one `activityFromRow`. Not done with the move, nor with the data modules (part 6ze): together the two files are 385 lines, past the 300-line budget |
  | `src/features/records/api/timelineErrors.ts:42` | `timelineError` | `activityError`, and the file `activityErrors.ts` (17 files import it) |
  | `src/features/records/api/recordingRepository.ts:17` | exported `Row` (again at `src/features/records/api/taskRepository.ts:26`, another shape at `src/features/gardens/api/gardenRepository.ts:26`) | one shared `DatabaseRow` |
  | `src/features/records/api/historyErrors.ts:21` | `historyError` | `recordError` |
  | `src/shared/units/days.ts:110` | `endOfInspectionDay`, which only the composter repository uses | `endOfDay` |
  | `src/features/calendar/types/calendarFeed.ts` | `Filters`, `Subscription`, `Action`, `Change` | `FeedFilters`, `FeedSubscription`, `FeedAction`, `FeedChange` |
  | `src/features/catalogue/products/api/groundRepository.ts:101` | `groundRepository`, `useGroundCatalogue` | `productRepository`; the hook, a query hook since Stage 5, becomes `useProductCatalogue`, after its result `ProductCatalogueState` |
  | `src/shared/photos/photoStorage.ts:14` | file `photoStorage.ts` (the words of a photo failure) | `photoErrors.ts` |

- **Thirteen exported names are defined twice for different things.** An import suggestion can pick the wrong one, and the type checker notices only when the shapes differ. Action: rename one of each pair by what it holds. Size: S (2 to 10 files each).

  | Name | First | Second | Rename |
  | --- | --- | --- | --- |
  | `SeedbedChange` | `src/domain/activities/plannerSeedbed.ts:17` (a count override or a hand-added link) | `src/domain/seedbed/recordedSeedbed.ts:37` (totals of one crop) | `SeedbedLinkChange`, `SeedbedCropTotals` |
  | `CalendarStatus` | `src/domain/activities/workModel.ts:58` | `src/features/actual-state/types/gardenCalendar.ts:21` (panel flags) | keep the first; `CalendarPanelState` |
  | `CalendarSource` | `src/domain/catalogue/plantingCalendar.ts:33` | `src/features/actual-state/types/gardenCalendar.ts:11` | keep the first; `CalendarPanelSource` |
  | `targetKey` | `src/domain/catalogue/catalogue.ts:106` | `src/domain/notes/noteModel.ts:62` | `companionTargetKey`, `noteTargetKey` |
  | `CalendarFilters` (two shapes) | `src/features/actual-state/hooks/useCalendarFilters.ts:15` | `src/features/calendar/types/workCalendar.ts:20` | follow the merge of the work filters (the catalogue's went in part 6zi) |
  | `CalendarFilterValues`, `CalendarFilterFields` | actual-state | `src/features/catalogue/growing-calendar/types/growingCalendar.ts:18`, `src/features/catalogue/growing-calendar/components/CalendarFilterFields.tsx:19` | `GrowingCalendarFilterValues` and so on |
  | `InspectionCommands` | `src/features/garden-workspace/types/workspaceScreens.ts:79` (what the workspace's Actual state screen does) | `src/features/actual-state/utils/inspectionCommands.ts:21` (what the page does) | `ActualStateCommands` for the page's, after the Stage 7 vocabulary |
  | `ComposterDetails` | `src/domain/layout/composter.ts:34` (a type) | `src/features/composters/components/ComposterDetails.tsx:9` (a component) | rename the component, for example `ComposterDetailsPanel` |
  | `SeedMixtureForm` | `src/features/catalogue/seed-mixtures/components/SeedMixtureForm.tsx:18` (a component) | `src/features/catalogue/seed-mixtures/hooks/useSeedMixtureForm.ts:23` (the hook's return type) | `SeedMixtureFormState` |
  | `calendarActivities` | `src/domain/catalogue/referenceOptions.ts:23` (the set) | `src/features/catalogue/growing-calendar/utils/growingCalendar.ts:32` (the set minus seedbed sowing) | `offeredCalendarActivities` |
  | `Removal` | `src/features/planning/types/planDraftTypes.ts:86` | local, `src/features/planning/components/PlantingRemovalReview.tsx:10` | `StagedRemoval`, `RemovalLine` |
  | file names | `growingCalendar.ts`, `recordedSeedbed.ts`, `transplantDays.ts` each exist twice (for example `src/features/planning/utils/transplantDays.ts` and `src/features/planning/types/transplantDays.ts`) | | rename one of each pair with its main export |

  `uniqueCrops` (`src/domain/activities/preparation.ts:66` and `src/domain/activities/preparationAmendments.ts:230`) went with `preparation.ts` in Stage 3; the work calendar's filter state is `WorkFilterState` since part 6zj. The exported `loadWork` became `loadGardensWork` in part 6ze, which left the private one alone, and the near copy of `eventFromRow` is gone: the calendar's records are read by `recordFromRow`.

- **A value of a fixed set is typed as plain text, in one more place.** Part 6zl-3 typed the work calendar's status, scope and filters, the region, a related activity's status, the removal review's activity and the agenda's filters by their sets. One place it did not name has the same fault: a misspelled activity compiles and never matches. Where: `src/features/catalogue/growing-calendar/types/growingCalendar.ts:25` (its select borrows the label `timeline.type`, `src/features/catalogue/growing-calendar/components/CalendarFilterFields.tsx:33`). Action: type it by its set, with the Stage 6 names after this stage's renames (`TaskStatus` becomes `ActivityStatus`), and give the catalogue's activity filter its own label. Size: S.

- **`dayKey` hides that it gives the local day, and `isoDay` that it gives the UTC day.** Near midnight the wrong one gives a day off by one. Where: `src/shared/units/days.ts:40`, `src/shared/units/days.ts:43`, `src/shared/units/days.ts:68`. Action: `dayKey` → `localDay`, `isoDay` → `utcDay`, `isoMonth` → `utcMonth`. Size: S (one file to define them since Stage 6; about 40 src files import them).

- **Files and hooks named after where they came from.** The workspace page was once a timeline page and records were once history events. Where: `src/features/garden-workspace/components/GardenTimelinePage.tsx:26`, `src/features/garden-workspace/components/WorkspaceError.tsx:8`, `src/features/actual-state/components/TimelineDialog.tsx:79`, `src/features/drafts/hooks/useDraftHistory.ts:19`, `src/domain/activities/gardenTimeline.ts:2`, `src/features/composters/api/composterRepository.ts:76`, `src/domain/layout/areaGapMeasurements.ts:32`, `src/features/layout-editor/garden/types/editorBridge.ts:11`, `tests/support/fixtures/timeline.mjs`. Action: `GardenTimelinePage` → `GardenWorkspacePage` (4 src + 3 test files); `TimelineDialog` → `GardenChangeDialog`, with `TimelineAction`/`TimelineSubmission`/`TimelineSubmit` → `ChangeAction`/`ChangeSubmission`/`SubmitChange`; `useDraftHistory` → `useRecordedGround`; split `gardenTimeline.ts` into drafts, activities and day helpers; `endOfInspectionDay` → `endOfDay` in `days.ts`; `getEditorAreaMeasurements` → `rowAreaGapGuides`; `HistoryDraftBridge` → `EditorBridge`; the fixture `timeline.mjs` after what it stands in for. `useDraftHistory` and `useAmendmentHistory` share only the load pattern: both read the one records query (`useGardenRecords`), and the ground derivation stays with the draft panel. Size: M.

- **Files named for none of their exports.** Some hook files hold several hooks under a name none of them has; other files carry a name their only export does not match. Where: `src/features/garden-workspace/hooks/useDraftState.ts:39` (`useDraftList`, `useDraftSelection`, `useCorrection`), `src/features/garden-workspace/hooks/useWorkspaceState.ts:12`, `src/features/garden-workspace/hooks/useWorkspaceRequests.ts:91`, `src/features/planning/hooks/usePlanView.ts`, `src/domain/layout/plantingPlan.ts:2` (65 importers), `src/domain/layout/summarizeGarden.ts:43`, `src/domain/layout/plantingAreas.ts:16`, `src/domain/layout/bedOperations.ts:14`, `src/domain/advice/plantingAdvice.ts:19`, `src/domain/activities/workModel.ts:2`, `src/features/drafts/utils/draftHistory.ts:18`. Action: name each hook file for its subject (a split is not required; the folder test accepts any hooks file that exports a `use…` function). Split `plantingPlan.ts` by subject, with `cropSnapshot.ts` for the snapshot. `summarizeGarden.ts` → `gardenRecap.ts`, `plantingAreas.ts`/`freeArea` → `newAreaRectangle`, `bedOperations.ts` → `bedClipboard.ts`, `planAdvice` → `areaCompanionAdvice`, `*Model.ts` → without "Model". Split `draftHistory.ts` into `hooks/useRecordedGround.ts` and `utils/groundSummary.ts`. The layer and folder tests catch broken paths. Most of these files are rewritten in Stage 6; name the new files this way. Size: M.

- **Garden-editor parts live in the bed editor's folder, and the two clipboards are built differently.** `layout-editor/bed` mixes the bed page with the garden canvas's bed tools; both keep their copy in state since part 6za, but each is built on its own, with its own feedback. Where: `src/features/layout-editor/bed/hooks/useBedClipboard.ts:2`, `src/features/layout-editor/bed/components/inspector/BedForm.tsx:19` (used by `src/features/layout-editor/garden/components/GardenEditorSidebars.tsx:56`), `src/features/layout-editor/area/hooks/useAreaClipboard.ts:23`, `src/features/layout-editor/bed/hooks/useBedClipboard.ts:38`. Action: move `useBedClipboard` and `BedTouchActions` to `layout-editor/garden` (`useBedDeletion` goes in Stage 2). Move `components/drawing` to the shared canvas area that Stage 6 makes to untie the circle (not into `garden/`, which `area/` would then import). Build both clipboards on one `useClipboard<T>` with state and the same feedback. Size: S.

- **Yes-or-no values named like nouns or verbs.** A yes-or-no value should read as a question. Where: `src/features/actual-state/hooks/usePlantOutcome.ts:34`, `src/features/actual-state/utils/plantOutcome.ts:33`, `src/domain/activities/planChecks.ts:32`, `src/features/actual-state/types/inspectionPage.ts:69`, `src/features/layout-editor/garden/types/gardenEditor.ts:66`, `src/features/garden-workspace/types/workspaceHeader.ts:99`. Action: `mode` → `outcomeModeOn`, `positionList` → `positionListOpen`, `record` → `recordingDone`, `error: boolean` → `loadFailed`, `phone` → `phoneLayout` (20 places), `activate` → `openDetails` (11 places), `mixture` → `isMixture`, `applyProduct` → `withProduct`, `chooseScope` → `scopeChoosable` (`manageLayout` became `canEditLayout` in part 6r). Keep the header view's flags (`phone`, `plain`, `correction`, `bed`, and the header's `draftPicker` prop), renamed as questions (`isPhone`, `isPlain`, `isCorrection`, `isBed`, `showsDraftPicker`): they combine, so one choice of four would lose behaviour. The `legacy` flag of `positionReservations` went with the older transplant form in Stage 3. Size: M.

- **Centimetre and pixel values carry no unit in their name.** The code style asks for `widthCm`. Where: `src/domain/layout/balancedAreaLayout.ts:60`, `src/domain/layout/balancedAreaLayout.ts:63`, `src/domain/layout/geometry.ts:24`, `src/domain/layout/resizeBedContents.ts:28`, `src/domain/layout/mulchEstimate.ts:90`, `src/features/canvas/utils/planCamera.ts:9`, `src/features/canvas/hooks/usePlanCamera.ts:25`, `src/domain/layout/areaGapMeasurements.ts:105`. Action: add `Cm` to the centimetre fields (`stepCm`, `plantStepCm`, `alongSizeCm`, `gapCm`, `oldSizeCm`), `missingDepth`/`missingWeight` → `layersWithoutDepth`/`layersWithoutWeight`, `CanvasSize`/`CanvasPoint` fields → `widthPx`, `heightPx`, `xPx`, `yPx`, `Gesture.distance` → `distancePx`. More cases are in the area tables. Size: S (about 10 files).

- **Generic names for specific things.** Where: `src/features/garden-workspace/types/workspaceTypes.ts:82` (`metadata`, 24 files; one hook writes `garden = metadata`), `src/domain/layout/patternGeometry.ts:106`, `src/domain/layout/patternGeometry.ts:115`, `src/features/records/api/recordingRepository.ts:17`, `src/domain/catalogue/referenceModel.ts:120`, `src/features/layout-editor/area/utils/areaCanvasKeyboard.ts:9`. Action: `metadata` → `garden`/`setGarden`; `item` → `rowLayout`, `entries` → `components`, `Canvas` → `Drawing`; `Row` → `DatabaseRow`; `ReferenceData` → `ReferenceTables`, `TranslationData` → `CatalogueTranslations`, `WorkData` → `CalendarWork`, each `setData` by what it sets; `handleAreaCanvasKey` → `selectAreaByKey`. Size: M.

- **Abbreviations beyond `t`.** The code style allows only `t`. Counted over `src`: `ws` about 190 uses in 12 hooks, `spec` 56 in 5 files, `n` 24 in 5, `boxW`/`boxH`/`midX`/`midY` 16 in 2, `i`/`j` 38 in 11; comparator `a`/`b` about 350 in 49 files and event `e` 61 in 19. Where: `src/features/garden-workspace/hooks/useActionSubmit.ts:51`, `src/features/garden-workspace/hooks/useWorkspaceRefresh.ts:65`, `src/features/planning/components/work/TaskWorkFields.tsx:35`, `src/features/layout-editor/planting/components/AreaRowDistanceGuides.tsx:35`, `src/features/catalogue/plants/components/CropField.tsx:178`, `src/features/catalogue/plants/components/CalendarEntryEditor.tsx:62`, `src/domain/advice/groundHistory.ts:39`. Action: `ws` → `workspace` (it goes away as the workspace value is split in Stage 6), `spec` → `field`, `boxW`/`boxH` → `labelWidthCm`/`labelHeightCm`, `c` → `component`, `i`/`j` → `entryIndex`. Write the exception for comparator `a`/`b` and event `e` into `docs/code-style.md` beside `t`. Size: S.

### Message files and keys

- **Italian messages are not always beside their English.** `src/shared/i18n/en.ts` holds 136 messages of its own, whose Italian is spread over `catalogueMessages.ts`, `editorMessages.ts` and `uiMessages.ts`. `referenceMessages.ts` has no Italian table. Four Italian tables accept keys their English lacks: `italianUiMessages` and `italianAdviceReferenceMessages` are untyped, and `italianEditorMessages` and `italianCatalogueMessages` use `Record<keyof X, string> & Record<string, string>`, which lets any key through because they also hold `en.ts`'s Italian. Only `tests/architecture/messages.test.mjs` checks them. Where: `src/shared/i18n/messages/editorMessages.ts:693`, `src/shared/i18n/messages/catalogueMessages.ts:398`, `src/shared/i18n/messages/uiMessages.ts:166`, `src/shared/i18n/messages/suggestionMessages.ts:144`, `src/shared/i18n/i18n.ts:34`. Action: move `en.ts`'s messages into their subject files, one file per subject with both languages; then type each Italian table by its English keys. This also makes true what `docs/localization.md:148` claims for `referenceMessages.ts`. Size: M.

- **Error tables are named like message files, and two namespaces are named for old ideas.** There are 16 error tables in 15 files; five carry the exact name of an export or file in `src/shared/i18n/messages`. Plant-catalogue errors live under `translation.*`, and mulch reuses one. `phase.*` (8 keys) names preparation rates and steps; `timeline.*` (182 keys, 103 src files) names activities and records. Where: `src/features/records/api/recordingRepository.ts:25`, `src/features/notes/api/noteRepository.ts:38`, `src/features/catalogue/mulch-materials/api/mulchCatalogueErrors.ts:10`, `src/features/catalogue/localization/api/translationRepository.ts:21`, `src/shared/i18n/messages/catalogueMessages.ts:7` (English exported as `translationMessages`), `src/features/catalogue/api/catalogueErrors.ts:14`, `src/shared/i18n/messages/groundMessages.ts:36`. Action: name every error table `<x>ErrorMessages`. Export the English catalogue messages as `catalogueMessages`. Move the plant-catalogue error keys (`translation.error*`) to `catalogue.*`. Rename `phase.*` to `preparation.*` now (6 files). Rename `timeline.*` area by area, in the same change as that area's activity and record renames. Size: S, then M spread over the areas. (Default: the review's recommendation.)

- **App-wide controls use keys of the catalogue, language, editor and phone namespaces.** Editing a `catalogue.` or `translation.` text silently changes the shell. Where: `src/app/shell/GardensWorkspace.tsx:131` (`catalogue.cancel` for "Back to catalogue"), `src/features/gardens/components/GardensPicker.tsx:112` (`catalogue.backToGardens`), `src/app/App.tsx:33` (the app-wide Retry is `translation.retry`, 12 callers, among them `src/features/garden-workspace/components/phone/PhoneRetry.tsx:20`), `src/shared/i18n/messages/catalogueMessages.ts:8` (the leave prompt), `src/features/account/components/PasswordChangeScreen.tsx:80` (`language.signOut`), `src/shared/ui/Sheet.tsx:106` (`editor.close` for every sheet), `src/features/account/components/AuthShell.tsx:34` (`phone.back`); also `workspace.mulchOrder` in the layout editor (`src/features/layout-editor/mulch/components/MulchEstimateSummary.tsx:62`), `timeline.type` in the catalogue, and `timeline.sowingRemovalRefreshFailed` after any plan save (`src/features/planning/hooks/useDraftRefresh.ts:66`). Action: move these keys to `common.` (retry, close, back), `leave.` (the prompt) and `account.` (sign out, account, help title), each in one file with both languages; `workspace.mulchOrder` → `mulch.layerOrder`; `timeline.sowingRemovalRefreshFailed` → `timeline.planRefreshFailed`. Size: M.

### Renames by area

Each table lists the remaining names the review found in that area; the names already listed above are not repeated. Do each table in the change named under its heading.

#### Domain: records, activities, calendar and notes

With the records area move (Stage 5) and the rebuild of the planner core (Stage 6).

| Where | Today | Rename to |
| --- | --- | --- |
| `src/domain/activities/workModel.ts:101` | `WorkEvent`, `WorkEntry` (line 104) | `ListedRecord`, `CalendarEntry` (a record as the calendar lists it; one calendar line) |
| `src/domain/activities/activitySuggestions.ts:26` | `activitySuggestions` | `draftProposals` (returns proposals) |
| `src/domain/activities/plannerRows.ts:42` | `PlanItem.row` | a separate `activity` field for a scheduled activity (can hold a planner row or a scheduled activity) |
| `src/domain/activities/plannerRows.ts:54` | `rowActivity` | `rowProposal` (returns a proposal) |
| `src/domain/activities/plannerRows.ts:88` | `isPositionSuggestion(row: Suggestion)` | `isPositionProposal(proposal)` (the parameter is a proposal) |
| `src/domain/activities/planRowFactory.ts:81` | file `planRowFactory.ts`, `newPlannerRow` | `draftActivities.ts`, `draftActivityFromProposal` (makes draft activities) |
| `src/domain/activities/planReview.ts:16` | `ReviewedWork.related` | `planned` (planned work only, unlike `ActivityReview.related`) |
| `src/domain/activities/removeDraftPlanting.ts:34` | `Removing` | `RemovalState` (a gerund for a state bag) |
| `src/domain/activities/planTransplants.ts:139` | `selections: chosen` | keep `selections` (renamed while destructuring) |
| `src/domain/activities/draftActivityTiming.ts:116` | `from: today` | keep `from` (renamed while destructuring) |
| `src/domain/records/plantOutcomes.ts:78` | `Totals` with a field `totals` | `Counts` with `overall` (reads as totals.totals) |
| `src/domain/records/plantOutcomes.ts:84` | `Records` | `Counting` (holds the day, the events and the tally) |
| `src/domain/records/plantOutcomes.ts:227` | `bucket()` | `emptyCounts()` (says what it returns) |
| `src/domain/records/plantOutcomes.ts:64` | `TransplantRecord` | `CompletedTransplant` (it is an activity, not a record) |
| `src/domain/calendar/harvestModel.ts:92` | `add` | `addMatch` (generic) |
| `src/domain/notes/noteModel.ts:47` | `MAX_NOTE_LENGTH` (5000) | `MAX_NOTE_BODY_LENGTH` (next to `MAX_NOTES_LENGTH` (2000) in `src/domain/fieldLimits.ts:17`) |
| `src/domain/notes/noteModel.ts:93` | `bin` | `composter` (a matter of taste: SQL also says bins) |

#### Domain: layout and advice

With the domain cores of Stage 6. Start with `BedBounds`, `GardenDimensions`, `BedPosition` and `canResizeBed`, which spread the most confusion; most of the rest is the editor's rename.

| Where | Today | Rename to |
| --- | --- | --- |
| `src/domain/layout/bed.ts:23` | `BedBounds` | `RectCm` (a name of it since part 6v; any rectangle: areas, regions, history, mulch) |
| `src/domain/layout/garden.ts:10` | `GardenDimensions` | `SizeCm` (used for bed sizes) |
| `src/domain/layout/bedMovement.ts:12` | `BedPosition` | `PointCm` (used for composters and pointers) |
| `src/domain/layout/bedResize.ts:45` | `canResizeBed` | `fitsWhereItStands` (also asked for areas (`src/domain/layout/resizeAreas.ts:30`)) |
| `src/domain/layout/bed.ts:37` | `findFreePosition(details, garden, beds)` | `findFreePosition(size, container, obstacles)` (also places an area in a bed) |
| `src/domain/layout/areaPlan.ts:30` | `MAX_SOWING_DENSITY` | `MAX_SOWING_DENSITY_G_PER_M2` (no unit) |
| `src/domain/layout/areaPlan.ts:123` | `patternMinimum` | `minimumBorderCm` (it is the border distance) |
| `src/domain/layout/summarizeGarden.ts:43` | file `summarizeGarden.ts`, `getGardenRecap` | `gardenRecap.ts`, `gardenRecap` (file and export disagree) |
| `src/domain/layout/plantingPlan.ts:20` | `MAX_PREVIEW_PLANTS` | `MAX_PLANTS_PER_BED` (a saving limit) |
| `src/domain/catalogue/catalogueTranslation.ts:170` | private `plantLabel` | `varietyOrCropName` (returns the variety only, while the exported `plantLabel` (`src/domain/layout/plantingPlan.ts:110`) returns "crop · variety") |
| `src/domain/layout/patternGeometry.ts` | `patternGeometry.ts`, `plantedPreview.ts` | names that say they are layers of `planPreview.ts`, or one file with it (two more names for one preview) |
| `src/domain/layout/plantedPreview.ts:23` | file `plantedPreview.ts`, export `withoutUnplanted` | one of the two names (file and export disagree) |
| `src/domain/layout/areaGapMeasurements.ts:105` | `gap`, `start`, `end` | `gapCm`, `startCm`, `endCm` (no unit) |
| `src/domain/layout/patternLayout.ts:19` | `Band.start`, `end`, `step` (from `Spread`), `intervalStart`, `intervalEnd` | `firstPlantCm`, `lastPlantCm`, `stepCm`, `rowStartCm`, `rowEndCm` (no unit; "interval" is the whole row) |
| `src/domain/layout/patternLayout.ts:34` | `candidates` | `plantCount` (a plant count) |
| `src/domain/layout/balancedAreaLayout.ts:63` | `alongStart`, `alongEnd`, `plantStep`, `rowStep`, `rowPosition()` | the same with `Cm` (no unit) |
| `src/domain/layout/geometry.ts:24` | `alongOrigin`, `acrossOrigin`, `alongSize`, `acrossSize` | the same with `Cm` (no unit) |
| `src/domain/layout/patternGeometry.ts:77` | `Canvas`, `item` | `AreaDrawing`, `layout` (not a canvas; an accumulator) |
| `src/domain/layout/plantClearances.ts:26` | `ClearanceArea` | `ClearanceSettings` (settings, not an area) |
| `src/domain/layout/plantClearances.ts` | `effectiveClearances`, `rowClearances`, `layoutClearances`, `actualClearances` | name each by what it returns (four "clearances" with different meanings) |
| `src/domain/layout/mulchPlan.ts:16` | `PLANT_CLEARANCE_RADIUS_CM` | `MULCH_OPENING_RADIUS_CM` (a mulch opening) |
| `src/domain/layout/mulchEstimate.ts:20` | `Settings`, `Unit`, `Estimate` | `MulchEstimateSettings`, `MulchUnit`, `MulchEstimate` (generic) |
| `src/domain/layout/composter.ts:149` | `totalAreaCm2` | `coveredAfterBedCm2` (shadows line 140 with another meaning) |
| `src/domain/layout/composter.ts:122` | `bin` beside `composter` | `composter` (two words for one thing) |
| `src/domain/layout/composter.ts:82` | `size` (also line 209) | `sizeCm` (no unit) |
| `src/domain/layout/areaPlanValidation.ts:174` | `holding`, `use` (line 176) | `rowError`, `useError` (they hold error messages) |
| `src/domain/layout/areaPlanValidation.ts:26` | two comments that say the same | keep one |
| `src/domain/catalogue/catalogue.ts:58` | `Catalogue` | `PlantCatalogue` (beside `MulchCatalogue` and `ProductCatalogue`) |
| `src/domain/catalogue/referenceModel.ts:120` | `ReferenceData` | `ReferenceTables` (generic) |
| `src/domain/catalogue/catalogueTranslation.ts:64` | `TranslationData` | `CatalogueTranslations` (generic) |
| `src/domain/layout` | `get…` prefix on 11 exports (`getPastedBed`, `getBedAlignments`, `getResizedBed`…) | drop `get` (almost no other module uses it) |
| `src/domain/gardens/gardenDocument.ts:63` | `n` | a name for what it counts (abbreviation) |
| `src/domain/advice/suggestionReasons.ts:42` | `unknownArea`, `overlap` | `unknownAreaCm2`, `overlapCm2` (no unit) |
| `src/domain/advice/suggestionReasons.ts:111` | option `mixture` | `isMixture` (a noun for a flag) |
| `src/domain/advice/plantingAdvice.ts:19` | file `plantingAdvice.ts`, `planAdvice`, `PlantingAdvice` | `bedCompanions.ts`, `areaCompanionAdvice`, `CompanionPair` (companion verdicts for pairs of areas) |

#### Planning

With the planner rebuild (Stage 6).

| Where | Today | Rename to |
| --- | --- | --- |
| `src/features/planning/types/planDraftTypes.ts:195` | `Plan` | `DraftPlanState` (the shared state of the hooks) |
| `src/features/planning/hooks/plannerContext.ts:132` | `Planner` | `DraftPlanner` (what the planner shows and does, the two contexts together; `PlannerView` and `PlannerActions` keep their names) |
| `src/features/planning/types/planScreen.ts:102` | `PlanDraftScreen` (with a `planner` field) | `PlanScreen` (five names for overlapping bags) |
| `src/features/planning/types/planDraftTypes.ts:87` | `ReviewContext` | `reviewed` (source, review and proposals) |
| `src/features/planning/types/planDraftTypes.ts:90` | `RefreshContext` | `pendingRefresh` (the data to retry a refresh) |
| `src/domain/activities/planRowFactory.ts` | `PlanContext` | `PlanInput` (the fourth "context") |
| `src/features/planning/types/planDraftTypes.ts:86` | `Removal`; local `Removal` in `src/features/planning/components/PlantingRemovalReview.tsx:10` | `StagedRemoval`, `RemovalLine` (two types, one name) |
| `src/features/planning/types/planModel.ts:28` | `rows`, `initialRows`, `editableRows`, `baseRows`, `allRows` | `editedRows`, `savedRows`, `projectedRows`, `plannedRows`, `plannedRowsWithCuts` ("initial" means "as last saved"; "base" clashes with `review.base`) |
| `src/features/planning/types/planModel.ts:31` | `overviewDefaults` | `hiddenDefaultRows` (the generated rows of hidden activities) |
| `src/features/planning/types/planModel.ts:39` | `removedLocalBatches` | `removedStoredRowKeys` (holds stored row keys, not batches) |
| `src/features/planning/hooks/usePlanRunner.ts:20` | `pending` | `busy` (`pending` covers every request and read of the runner, not only saves) |
| `src/features/planning/hooks/useScheduling.ts:51` | `recordRow`, `recordScheduled` (line 94) | `openRecordDialog`, `openRecordDialogForActivity` (they only open the dialog) |
| `src/features/planning/hooks/useCalendarRows.ts:44` | `useCalendarRows` | `useActivityAdoption` (about payloads, checks and adopting activities) |
| `src/features/planning/hooks/useCalendarRows.ts:28` | `invalidActivity` | `rowProblemKey` (returns a message key) |
| `src/features/planning/utils/transplantDays.ts:10` | `dayStatus` | `dayStatusLabel` (returns a message key) |
| `src/features/planning/hooks/plannerContext.ts:92` | `transplantDays`, `activeSowings` | `shownDayByCard`, `shownSowingByCard` (the shown day per card; `TransplantDay` means something else) |
| `src/features/planning/hooks/useUnplan.ts:93` | `savedRows` | `storedRows` (the rows as last saved with the draft) |
| `src/features/planning/components/cards/TransplantDaySowing.tsx:33` | `window` (also `src/features/planning/components/work/GreenManureCutAdvice.tsx:22`, a callback parameter in `src/features/planning/components/cards/TransplantSowing.tsx:36`) | `sowingWindow`, `cutWindow` (shadows the global `window`; the one in `TransplantSowing.tsx` went with the older transplant form in Stage 3) |
| `src/features/planning/components/work/TaskWorkFields.tsx:35` | `e` (also lines 62, 79) | `event` (abbreviation) |
| `src/features/planning/components/work/TransplantPositionPicker.tsx:11` | `PAGE_SIZE` | `POSITIONS_PER_PAGE` (no unit) |
| `src/features/planning/components/rows/AmendmentEntry.tsx:52` | `amountState` | `amount` (generic) |
| `src/features/planning/hooks/usePlanDraftController.ts:41` | `given` | `openingProps` (generic) |
| `src/features/planning/hooks/usePlanModel.ts:41` | `Opening`, `Opened` | `PlanOpening` (generic) |
| `src/features/planning` | `planColumns`, `amendmentField` | `planColumnsClass`, `amendmentFieldClass` (class strings named like values) |
| `src/features/planning/utils/planCalendarEntry.ts:19` | `t: Parameters<typeof scopeLabel>[3]` | `Translator` (the long way to write a known type) |
| `src/features/planning` | `reference.loaded`, `catalogue.loading`, `history.loading` | `loading` everywhere (opposite flags for the same thing) |

#### Garden workspace

With the workspace rebuild (Stage 6).

| Where | Today | Rename to |
| --- | --- | --- |
| `src/features/garden-workspace/hooks/useWorkspaceScreens.ts:60` | `WorkspaceScreens` | `WorkspaceDisplay` (the derived display flags) |
| `src/features/garden-workspace/types/workspaceTypes.ts:77` | `pickerBed` (and the model's `pickerBedId`) | `bedForNextDraft` (chosen in the draft list) |
| `src/features/garden-workspace/types/workspaceModel.ts:27` | surface `'picker' \| 'full'` | `'draftList' \| 'fullCalendar'` ("picker" is the draft list here) |
| `src/features/garden-workspace/components/screens/WorkspaceDrafts.tsx:37` | `chooserOpen`, `choosing` (`src/features/drafts/components/GardenDraftPage.tsx:10`), `choosingDraft`, `openDraftPicker` | `draftListOpen` (one list, three words) |
| `src/features/garden-workspace/types/workspaceTypes.ts:241` | `fullVisit`, `fullOpen`, `fullSelection` | `fullCalendarVisited`, `fullCalendarOpen`, `fullCalendarSelection` (line 63 says `phoneVisited`; `fullRevision` went in part 6zj) |
| `src/features/garden-workspace/components/phone/PhoneDetailScreen.tsx:22` | `nav` | `navigation` (abbreviation) |
| `src/features/garden-workspace/types/workspaceTypes.ts:181` | `editor`, `corrector` (line 182) | `draftEditor`, `correctionEditor` (the two editor bridges) |
| `src/features/garden-workspace/types/workspaceTypes.ts:183` | `selectedDraft()` beside `draft` (line 160) | `savedDraft()` (does not say which is current) |
| `src/features/garden-workspace/types/workspaceTypes.ts:281` | `guarded`, `request` (284), `run` (234), `fail` (227) | `saveDraftThen`, `whenLeaveAllowed`, `runExclusive`, `showFailure` (generic) |
| `src/features/garden-workspace/hooks/useDraftChoice.ts:57` | `beginDraft` | `openDraftDialog` (opens a dialog on the open draft) |
| `src/features/garden-workspace/hooks/useCorrectionFlow.ts:35` | `reloadDraft` | `reloadEditor` (also reloads a correction) |
| `src/features/garden-workspace/hooks/useWorkspaceRequests.ts:156` | `historyRevision` | `recordsKey` (a JSON key of the records) |
| `src/features/garden-workspace/hooks/useWorkspaceRequests.ts:33` | `FullUse`; also `Moves`, `Saves` | name each by what it holds (say nothing) |
| `src/features/garden-workspace/types/workspaceModel.ts:142` | `inline` | `inlineDialogSurface` (generic) |
| `src/features/garden-workspace/hooks/useWorkspaceScreens.ts:75` | `feedbackMessage: string \| false \| null` | `bannerError?: string` (three kinds of empty) |
| `src/features/garden-workspace/components/phone/PhoneRecapTab.tsx:27` | `handlers` | `recapActions` (generic) |
| `src/features/garden-workspace/types/phoneWorkspace.ts:56` | prop `plantStatistics` (the function behind it is `renderPlantStatistics` since part 6h) | `renderPlantStatistics` (functions that return markup; code style wants `render…`) |
| `src/features/garden-workspace/utils/workspaceHeaderText.ts:49` | `phoneBackLabel` | `draftsBackLabel` (collides with the `phoneBackLabel` prop of `src/shared/ui/EditorSidebar.tsx:12`, which means something else) |

#### Actual state and drafts

With the Actual state rebuild (Stage 6).

| Where | Today | Rename to |
| --- | --- | --- |
| `src/features/actual-state/utils/inspectionAccess.ts:24` | `currentScene` | keep only if it is a record's scene; otherwise name the garden it holds (one more meaning of scene) |
| `src/features/actual-state/utils/inspectionAccess.ts:22` | `canRecordFill` | `isTodaysRecord` (also gates plant outcomes) |
| `src/features/actual-state/utils/inspectionAccess.ts:29` | `cropNotes` | `seedbedCropNotes` (notes of seedbed crops) |
| `src/features/actual-state/components/TimelinePreview.tsx` | `TimelinePreview` | `RecordPreview` (the UI says record) |
| `src/features/actual-state/components/TimelineSelectionActions.tsx:27` | `TimelineSelectionActions` | `VersionActions` (the UI says version; its flag became `canEditLayout` in part 6r) |
| `src/features/actual-state/components/TimelineRecordFields.tsx:18` | `chooseScope: boolean` | `scopeChoosable` (a verb for a flag) |
| `src/features/layout-editor/garden/types/editorBridge.ts:11` | `HistoryDraftBridge` | `EditorBridge` (serves every editor) |
| `src/features/drafts/hooks/useDraftHistory.ts:16` | `DraftHistory` | `RecordedGroundLoad` (`{ ground, error, retry }`) |
| `src/features/drafts/hooks/useDraftHistory.ts:21` | `snapshots` | `records` (records with scene) |
| `src/features/drafts/hooks/useDraftHistory.ts:30` | `value` | `observation` (a ground observation) |
| `src/features/drafts/utils/draftHistory.ts:51` | `completedDraftWork` | `completedWorkFor` (filters recorded work, not draft work) |
| `src/features/drafts/types/historyPanel.ts:36` | `PlacedArea.bounds: PlanArea` | `RectCm` (today `BedBounds`) (a bounds field typed as a whole area) |
| `src/features/drafts/components/HistoryLoad.tsx:4` | `HistoryLoad` | `HistoryLoadStatus` (a status line) |
| `src/features/drafts/components` | `DraftPicker`, `DraftChooser` | one name, `DraftList` (two names for one list) |

#### Calendar, advice, notes, seedbed and composters

With the work calendar and crop ideas modules (Stage 6), or as one change per folder.

| Where | Today | Rename to |
| --- | --- | --- |
| `src/features/calendar/types/workCalendar.ts:10` | `TimelineWorkCalendar`, prop `timeline` | `CalendarHost` (the workspace's connection to the calendar) |
| `src/features/calendar/types/workCalendar.ts:23` | `bed`; `selected` | `bedKey` (as `src/features/calendar/hooks/useWorkCalendar.ts:114` already calls it); `selectedGardenIds` (holds a `garden:bed` key; generic) |
| `src/features/calendar/components/WorkMonthGrid.tsx:19` | `WorkMonthGrid` | `MonthGrid` (a general date grid used by planning and actual state) |
| `src/features/calendar/hooks/useHarvestCalendar.ts:89` | `showMonth` | `span: 'month' \| 'day'` (means month or a single day) |
| `src/features/advice/types/gardenAdvice.ts:18` | `AdviceScope`; `revision` | `AdviceRequester`; `historyRevision` (who and which garden; callers say historyRevision (`src/features/layout-editor/bed/hooks/useBedPage.ts:184`)) |
| `src/features/advice/components/UpcomingWork.tsx:32` | `scope` | `BedAreaScope` (the bed and area) |
| `src/features/advice/components/UpcomingWork.tsx:70` | `items` | `activities` (generic) |
| `src/features/advice/hooks/useBedSuggestions.ts:62` | `override`; `normalized` (line 75); `referenceAttempt` (line 59) | `chosenDate`; `groundObservations`; `catalogueAttempt` (unclear) |
| `src/features/notes/components/GardenNotes.tsx:29` | `notes` | `screen` (holds screen state, not notes) |
| `src/features/notes/types/gardenNotes.ts:18` | `Screen` | `NoteScreen` (generic) |
| `src/features/composters/hooks/useFillReadings.ts:33` | `binId` (also `src/features/composters/components/ComposterDetails.tsx:9`, `src/features/notes/components/NoteLocationField.tsx:29`) | `composterId` (the database says `composter_id`) |
| `src/features/seedbed/components/RecordedSeedbed.tsx:37` | `groups` | `remainingCrops` (`RemainingCrop[]` here, `SeedbedGroup[]` in `src/features/seedbed/components/SeedbedPage.tsx:36`) |
| `src/features/seedbed/components/RecordedSeedbed.tsx:16` | prop `record` | `seedbedLoad` (a load state) |

#### Layout editor: bed and area

With the bed editor rebuild (Stage 6).

| Where | Today | Rename to |
| --- | --- | --- |
| `src/features/layout-editor/bed/hooks/useAreaChanges.ts:41` | `bounds` | `setAreaBounds` (moves or resizes an area) |
| `src/features/layout-editor/bed/hooks/useBedEditor.ts:61` | `validation` | `validationError` (a message or null) |
| `src/features/layout-editor/bed/components/BedPage.tsx:38` | `recapOpen` (also `src/features/layout-editor/bed/hooks/useBedPageTools.ts:21`, `src/features/layout-editor/bed/hooks/useBedPage.ts:91`) | `historyOpen` (means the draft history panel, while `'recap'` is the summary tool) |
| `src/features/layout-editor/bed/types/bedPage.ts:54` | `historyDraft` | `correctingRecord` (set from whether the session is a correction (`src/features/layout-editor/garden/components/GardenBedEditor.tsx:46`)) |
| `src/features/layout-editor/bed/types/bedPage.ts:33` | `getCurrent` | `lastSavedGarden` (returns the last garden the server returned (`src/features/gardens/utils/GardenSaveQueue.ts:42`)) |
| `src/features/layout-editor/area/components/AreaPlanCanvas.tsx:113` | `beds` | `areaRectangles` (holds area rectangles) |
| `src/features/layout-editor/area/hooks/useAreaCanvasScene.ts:50` | `transient: Bed \| null`; `index`, `row` (lines 26-27); `setTransient` | `areaPreview: AreaBounds`; `rowIndex`, `selectedRow`; `previewArea` (an area's preview typed as a bed) |
| `src/features/layout-editor/bed/components/BedEditorHeader.tsx:22` | `count` | `plantCount` (plants placed) |
| `src/features/layout-editor/area/components/AreaFields.tsx:25` | `retained` | `retainedEntryId` (holds an entry id) |
| `src/features/layout-editor/bed/utils/areaChanges.ts:229` | `m` | `mixture` (abbreviation) |
| `src/features/layout-editor/mulch/utils/mulchRendering.ts:74` | `4096` | `MAX_SURFACE_PX` (an unnamed limit) |

#### Layout editor: garden, planting and camera

With the garden editor rebuild and the canvas camera module (Stage 6).

| Where | Today | Rename to |
| --- | --- | --- |
| `src/features/layout-editor/garden/hooks/useGardenEditor.ts:46` | `bedId`, `scopeBed`, `bedScope` (`src/features/layout-editor/garden/components/GardenPanels.tsx:17`), `editableBedId` (`src/features/layout-editor/garden/components/GardenCanvas.tsx:58`) | `correctionBedId` (four names for one id) |
| `src/features/layout-editor/garden/utils/gardenView.ts:17` | `BedAdvice`, `bedAdvice`, `adviceSelection` | `adviceOrigin` (the bed opened from advice) |
| `src/features/layout-editor/garden/types/gardenEditor.ts:56` | `addOpen` | `addBedOpen` (pairs with `addComposterOpen`) |
| `src/features/layout-editor/garden/types/gardenPanel.ts:4` | panels `'garden'`, `'edit-garden'`, `'actions'` | `'size'`, `'garden-menu'`, `'more'` (`'garden'` is the size form) |
| `src/features/layout-editor/garden/components/GardenSummaryButton.tsx:5` | `'garden-recap-button'` for the Summary panel, `GardenRecap`, `summaryOpen` | `garden-summary-button`, `GardenSummaryPanel`, `summaryOpen` (the panel is Summary) |
| `src/features/layout-editor/garden/components/GardenPanels.tsx:25` | `GardenPanels` | `GardenSheets`, with the panel type split into sidebar and sheet (draws only sheets, after a seven-way null guard) |
| `src/features/layout-editor/garden/types/gardenEditor.ts:97` | `handlers` beside `actions` (line 29) | `viewActions`, `screenCallbacks` (two kinds of actions) |
| `src/features/layout-editor/garden/utils/gardenEditorScene.ts:16` | "scene" | `editorSelection` ("scene" is a recorded garden document (`docs/architecture.md:127`)) |
| `src/features/layout-editor/garden/types/gardenSession.ts:61` | `GardenSession` | `GardenEditorHost` ("session" is also the auth and tab session) |
| `src/features/layout-editor/garden/components/GardenCanvas.tsx:96` | `bins`, `bin`, `binId` (`src/domain/gardens/gardenEdits.ts:190`) | `composterFootprints`, `composter` (the rest of the code says composter) |
| `src/features/layout-editor/garden/components/GardenCanvas.tsx:97` | `occupied` | `obstacles()` (`src/domain/gardens/gardenEdits.ts:101` calls the same list obstacles) |
| `src/features/canvas/utils/gardenViewport.ts:28` | viewport, camera (`src/features/canvas/utils/planCamera.ts:11`), view | camera (three words for one transform) |
| `src/features/canvas/hooks/usePlanCamera.ts:25` | `Gesture.distance` | `distancePx` (no unit) |
| `src/features/canvas/hooks/usePlanCamera.ts:177` | `stopEditing` | `beginGesture` (it starts a gesture) |
| `src/features/canvas/components/CanvasNavigation.tsx:10` | scope `'Bed' \| 'Garden'` | `'bed' \| 'garden'` (capitals, then lowercased at line 36) |
| `src/features/layout-editor/planting/utils/patternColors.ts:9` | `mixedCropColor` in `patternColors.ts` | `cropColor` in `cropColors.ts` (also used for single crops (`src/features/layout-editor/planting/components/PlantingSummary.tsx:52`)) |
| `src/features/layout-editor/planting/hooks/CropColorContext.tsx:17` | `CropColorContext` | `CropColorIndexContext` (it holds palette indices) |
| `src/features/layout-editor/planting/components/PatternEntryFields.tsx:18` | "entry" for `RowComponent` (also `src/features/layout-editor/planting/components/InRowSequenceFields.tsx:20`) | component (two words for one thing) |
| `src/features/catalogue/plants/components/CropCultivarFields.tsx:103` | `onPlant(key)` with a string that encodes `cultivar:<id>` | a typed value `{ cropId } \| { cultivarId }` (the string hides its shape) |
| `src/features/layout-editor/planting/components/PlantingAreaFields.tsx:29` | `PlantingAreaFields` | `SingleCropRowFields` (the fields of a single-crop row) |
| `src/features/layout-editor/planting/components/AreaRowDistanceGuides.tsx:10` | `AreaRowDistanceGuides`, prop `bed` | `AreaMeasurementGuides`, `bedSize` (draws every measurement; `bed` is a size) |
| `src/features/layout-editor/planting/components/SinglePatternSheet.tsx:10` | `retained` | `keptComponentId` (does not say what is kept) |

#### Catalogue

With the catalogue form and crop editor modules (Stage 6).

| Where | Today | Rename to |
| --- | --- | --- |
| `src/features/catalogue/plants/types/cropEditorScope.ts:31` | `CropEditorView` passed as `editor` | `view` (view state, not an editor) |
| `src/features/catalogue/plants/types/cropEditorScope.ts:12` | `data`, and `initial` (`src/features/catalogue/plants/utils/cropDraftReducer.ts:13`) | `reference`, `initialDraft` (reference rows beside `catalogue`) |
| `src/features/catalogue/plants/utils/cropDraft.ts:36` | `DraftScope`, `ChangeScope` (`src/features/catalogue/plants/utils/cropEditor.ts:37`), `RelationshipScope` (`src/features/catalogue/plants/types/relationshipScope.ts:12`), `CropEditorScope` | one name each, by what it holds (view, draft context, change owner, list context) (four meanings of scope) |
| `src/features/catalogue/plants/hooks/useCropEditor.ts:72` | `retry`, and `refresh` of `save` (line 64) | one word, e.g. reload (two words for read again) |
| `src/features/catalogue/plants/components/CropField.tsx:40` | `prefix` | `rowKey` (means which draft row) |
| `src/features/catalogue/plants/components/CropField.tsx:24` | parameter `text` (a function) | `referenceLabel` (names reference values) |
| `src/features/catalogue/plants/utils/cropEditor.ts:166` | `rowChange`; `detailValue` and `fieldValue` (line 207) | `rowChanges`; one converter (returns a list; two converters for one job) |
| `src/features/catalogue/plants/components/CropField.tsx:43` | `inherited: unknown` | `inherited: MoonPreference \| null` (the type is known) |
| `src/features/catalogue/plants/api/cropEditorRepository.ts:17` | `version` next to `cropVersion` | `entryVersion` (two versions, one generic) |
| `src/features/catalogue/plants/components/CropGuidancePanel.tsx:13` | `CropGuidancePanel` | a name that says it is the crop editor, reset per crop (a keyed `CropEditor`, not a guidance panel) |
| `src/features/catalogue/plants/utils/plantEntryFields.ts:15` | `plant`, `row`, `border` | `plantSpacingCm`, `rowSpacingCm`, `borderDistanceCm` (spacing in cm without the unit) |
| `src/features/catalogue/plants/components/SpacingFields.tsx:6` | props `plant`, `row`, `onPlant`, `onRow` | the same with `Cm` (no unit) |
| `src/features/catalogue/plants/utils/plantDetailTargets.ts:23` | `kind: 'crop'`, while companion targets say `kind: 'plant'` (`src/features/catalogue/plants/utils/cropDraft.ts:196`) | `'crop'` in both (one entity, two kinds) |
| `src/features/catalogue/plants/utils/plantDetailTargets.ts:10` | `targetTable` | `detailKindTable` (maps a detail kind to its table) |
| `src/features/catalogue/growing-calendar/components/GrowingCalendar.tsx:51` | `GrowingCalendar`, `seasonal.*` keys | `SeasonalGuidance` (the UI says Seasonal guidance) |
| `src/features/catalogue/reference/hooks/useReferenceSave.ts:55` | `current`, `savedEntry` | `editedEntry` (two names for the edited entry) |
| `src/features/catalogue/reference/utils/referenceText.ts:33` | `referenceText` beside `CatalogueText` | a name that says it translates a stored option (the two translate different things) |
| `src/features/catalogue/reference`, `src/features/catalogue/growing-calendar` | `textKeys`, `targets`, `props`; the growing calendar's states `configuration`, `detail`, `scroll`, `list` | name each by what it holds (vague) |
| `src/features/catalogue/localization` | `bridge`, `original` (saved rows), `entity: string` in `CatalogueLanguageTarget` | name each by what it holds; type `entity` by its set (vague) |
| `src/features/catalogue/mulch-materials/hooks/useMulchTypeForm.ts:22` | `depth` | `depthCm` (no unit) |
| `src/features/catalogue` | `refresh` holding a function; the same catalogue as `data` in one component and `catalogue` in the next | one name for each (same idea, different names) |

#### Shell, gardens, navigation and shared code

As one change, after the URL navigation module and the session context (Stage 5).

| Where | Today | Rename to |
| --- | --- | --- |
| `src/features/gardens/hooks/useGardens.ts:43` | `ownerId` | `userId` (the signed-in user, often an editor) |
| `src/features/gardens/hooks/useGardens.ts:59` | `remember` | `updateListed` (replaces a list entry after a save) |
| `src/app/shell/GardensWorkspace.tsx:78` | `AuthShell` | `CardScreen` (also frames the gardens status screen) |
| `src/shared/navigation/WorkspaceNav.tsx:23` | `WorkspaceNav`, `WorkspaceNavigation` | `WorkspaceMenu`, `WorkspaceNavigationProvider` (differ by four letters) |
| `src/shared/navigation/workspaceNavigationContext.ts:24` | `request`, `suspended` (line 22) | `requestLeave`, `leavePromptOpen` (ask the leave prompt; a prompt is open) |
| `src/shared/navigation/WorkspaceNavigation.tsx:38` | `intent` | `pendingLeave` (the action waiting for the prompt) |
| `src/features/gardens/components/GardenLocationForm.tsx:22` | `e` | `submitEvent` (abbreviation) |
| `src/shared/ui/GeometryForm.tsx:68` | `n` | `value` (abbreviation) |
| `src/features/account/components/UserLanguageProvider.tsx:19` | `Context` (also `src/shared/navigation/WorkspaceHelp.tsx:15`, `src/shared/ui/FieldScope.tsx:3`) | `UserLanguageContext`, `HelpContext`, `FieldPrefixContext` (generic) |
| `src/features/account/components/AccountPanel.tsx:34` | `handleSignOut` | a name for what it does (generic) |
| `src/shared/units/area.ts:13` | `formatSquareMetres(area)` | `areaM2` (no unit) |
| `src/shared/ui/SidebarPanel.tsx:37` | class `editor-calendar-panel` | `data-editor-sidebar` (no CSS; a test hook, and the panel is not only for the calendar) |
| `src/features/account/components/UserLanguageProvider.tsx:38` | several values in one declaration (also `src/features/gardens/components/GardenCreateForm.tsx:41`) | one declaration per line (readability nit only) |
| `src/shared/hooks/useDetailScroll.ts:12` | doc comment (also `src/shared/hooks/useElementSize.ts:10`) | rewrite (describes something else) |

## Stage 8. Interface

The screens are built on the rebuilt modules of Stage 6 and the UI kit parts of Stage 5 (field hint and error, confirmation dialog, date field, checkbox, icon and busy buttons, Undo message, guarded Sheet close), so this stage moves each screen onto those parts and fixes what a person sees and hears. It comes after the names so that the words on screen and in the code are settled together. When it is done, no form loses typed work without a question, every removal is either asked for or can be undone, every field shows its own error, days, counts and sizes read the same everywhere, and the screens pass the browser, phone and screen-reader checks at the end of this stage.

Entries marked "Check first" rest on code reading or jsdom: confirm them in a browser, on a phone or with a screen reader before acting.

### Removals and typed work

Removals follow one rule: layout edits, where Undo already exists, remove at once and show the Undo message of Stage 5, with Undo in the header; removals that write to the server or to the history ask first. (Default: the review's recommendation.)

- **On phones and narrow windows, Undo and Redo hide inside a sheet.** Below 640 px the pair sits in the Tools sheet, between 640 and 767 px in the Menu sheet. Undo is the only way back from a deleted bed or area, so it takes four steps, against two recorded design decisions (`docs/ui-ux-review.md:212`, `docs/ui-ux-review.md:228`). Where: `src/features/garden-workspace/components/header/PhoneWorkspaceHeader.tsx:63`, `src/features/garden-workspace/components/header/PhoneWorkspaceHeader.tsx:82`, `src/features/garden-workspace/components/header/WideWorkspaceHeader.tsx:36`, `src/shared/navigation/WorkspaceNav.tsx:66`, `tests/ui/garden-workspace/phone.test.mjs:497` (locks in today's layout). Action: keep the compact Undo/Redo pair in the header row at every width; move only the theme toggle into the menu. First test: change the phone test to expect Undo in the header. Size: S. Status: the 640–767 px case was found during the second check and not checked again.

- **Removing an editor's access is instant.** Remove cuts a collaborator off with one tap; getting them back means typing the email again. Since part 6zf the list stays on screen while it is read again; the buttons wait meanwhile, and the row goes when the answer comes. Where: `src/features/gardens/components/GardenSharingPanel.tsx:65`, `src/features/gardens/components/GardenSharingPanel.tsx:78`, `src/features/gardens/hooks/useGardenSharing.ts:91`. Action: ask first with the confirmation dialog ("Remove ann@…? They lose access now."). Move focus to the next row's Remove, or to the list heading. First test: in the sharing UI test, Remove asks, and after confirming focus is on the next row. Size: S. (Default: the review's recommendation.)

- **"Remove composter" is one tap next to Save, and in Actual state it writes history.** One tap removes the composter from the recorded garden and records its removal; notes and catalogue entries ask before removing. Where: `src/features/composters/components/ComposterForm.tsx:153`, `src/features/actual-state/utils/inspectionCommands.ts:196`, `src/features/notes/components/NoteDeleteConfirm.tsx:28`. Action: ask first ("Remove {name}? This records its removal in the garden history."), and move the button to a danger area at the bottom of the form, away from Save. First test: Remove asks; Cancel keeps the composter. Size: S. (Default: the review's recommendation.)

- **Smaller one-tap removals.**

  | Where | Today | Action |
  | --- | --- | --- |
  | `src/features/seedbed/components/ManualSowingForm.tsx:96`, `src/features/planning/components/ReviewSchedule.tsx:61` | Seedbed "Remove buffer" and "Remove manual sowing" save the draft at once; getting them back means retyping the count. | Ask first: they write the draft to the server. (Default: the review's recommendation.) |
  | `src/features/catalogue/plants/components/CropEditorFooter.tsx:31`, `src/features/catalogue/plants/components/CropEditor.tsx:68` | The crop editor's "Discard changes" is a small link beside Save and resets the whole page in one tap. | Ask first, with the confirmation dialog. (Default: the review's recommendation.) |

### Fields and photos

- **Fields do not show their errors, yet the leave prompt says "Fix the highlighted fields".** `aria-invalid` is set in only five components (mulch layers, plant clearances, garden size, composter coverage, amendment amounts). Density, row count, row spacing, plant spacing, the crop selects and the bed form are never marked, while the prompt in both languages points at highlighted fields. Create garden shows one message for three fields, with the 5 cm hint far from Width and Length. Example: set an area's density to 0, or empty its row spacing, and press Back: nothing looks different. Where: `src/shared/i18n/messages/editorMessages.ts:201`, `src/shared/i18n/messages/editorMessages.ts:534`, `src/features/layout-editor/area/components/BroadcastFields.tsx:83`, `src/features/layout-editor/planting/components/RowLayoutFields.tsx:43`, `src/features/layout-editor/area/components/MulchLayerFields.tsx:73`, `src/domain/layout/areaPlanValidation.ts:66`, `src/features/gardens/components/GardenCreateForm.tsx:45`, `src/features/gardens/components/GardenCreateForm.tsx:94`. Action: feed the `hint` and `error` props of the Stage 5 fields from the same validation result that blocks the save, on every screen named here. On submit, focus the first field in error and name it in the message ("Width must be at least 5 cm"). Put the 5 cm hint under Width and Length. Until a screen is moved, reword its prompt to name the place ("Area 2 has a value that cannot be saved"). First test: in the bed editor UI test, density 0 marks the density field invalid and the prompt names it. Size: M.

- **On phones, the reason a bed plan is not saved hides behind the full-screen inspector.** Area-plan validation messages, draft errors and the "Copy area" message appear only as a banner above the canvas, behind the inspector sheet on a phone; on desktop the banner is an alert that fires on every keystroke while a value is briefly invalid. A few messages already show inside the panel. Where: `src/features/layout-editor/bed/components/BedPageNotices.tsx:49`, `src/shared/ui/EditorSidebar.tsx:70`, `src/features/layout-editor/bed/components/inspector/BedRecap.tsx:64`, `src/features/layout-editor/planting/components/RowPatternFields.tsx:127`, `src/features/layout-editor/planting/components/PlantingAreaFields.tsx:79`. Action: show each field's error under the field inside the sheet (with the item above); keep the page banner for errors not about one field, as a polite status, not an alert. Check first: a browser at phone width. Size: M.

- **Photos are refused on their original size and type, and the refusal repeats the help text.** The field accepts only JPEG, PNG or WebP up to 10 MiB measured on the original file, and only then shrinks it to a 1,600 px edge, so a large phone photo or a HEIC file the browser can decode is refused although the stored file would be small. On refusal the help text only turns red with an alert role. "MiB" and "Clear file error" read as technical. Where: `src/shared/photos/PhotoField.tsx:11`, `src/shared/photos/PhotoField.tsx:41`, `src/shared/photos/PhotoField.tsx:98`, `src/shared/photos/preparePhoto.ts:7`, `src/shared/i18n/messages/noteMessages.ts:36`. Action: check that the browser can decode the image, shrink it, then check the result against 10 MiB. Keep a generous upper bound on the original (bytes or pixels), because decoding a huge file can run a phone out of memory. Write a refusal that names the problem, and rename the button "Choose another photo". Check first: an iPhone, with a HEIC photo and a very large one. Size: S.

- **The position and size form.**

  | Where | Today | Action |
  | --- | --- | --- |
  | `src/shared/ui/GeometryForm.tsx:55`, `src/shared/ui/GeometryForm.tsx:75`, `src/shared/ui/GeometryForm.tsx:82`, `src/shared/i18n/messages/editorMessages.ts:183`, `src/domain/layout/garden.ts:40` | The position and size form shows one message for every field, says "Position updated." after "Update area bounds", draws its own disclosure without a chevron, and refuses sizes that are not multiples of 5 cm while Create garden rounds them. | Mark and name the field at fault; say "Position and size updated" for bounds; build on `Disclosure`; round to 5 cm in both forms. |

### Planner and calendars

- **"Unplan" and "Remove from schedule" sound alike but do very different things.** Unplan takes a scheduled activity off the calendar at once. "Remove from schedule" appears on rows that are not scheduled, stages a removal, and on save can undo layout edits and delete the beds or areas those activities added. In Italian the two are near synonyms. Nothing on screen explains either. Where: `src/features/planning/components/cards/PlanItemCard.tsx:55`, `src/features/planning/components/rows/DraftRowActions.tsx:35`, `src/shared/i18n/messages/timelineMessages.ts:63`, `src/shared/i18n/messages/timelineMessages.ts:263`, `src/shared/i18n/messages/timelineMessages.ts:276`. Action: rename them "Back to draft" ("Riporta nella bozza") and "Remove from draft" ("Rimuovi dalla bozza"), and add one hint line above each group, for example "Scheduled work is in Calendar. Back to draft takes it off the calendar." Update the Help topic. Size: S.

- **A scheduling conflict says "Reload it", but the planner has no reload, and refusals do not name the row.** After a conflict the only way to reload is to close and reopen the planner. Since part 6p, **Reload plan** answers the one conflict of the plan's own rows; a draft saved elsewhere, or a schedule refused as stale, still has none, and when both the draft and the rows were saved elsewhere, Reload plan reads the draft the plan shows and is refused. A batch the server refuses shows a generic checklist under the whole list. Where: `src/shared/i18n/messages/timelineMessages.ts:99`, `src/shared/i18n/messages/timelineMessages.ts:101`, `src/features/planning/hooks/useScheduling.ts:46`, `src/features/planning/components/PlanDraftStatus.tsx:43`, `src/features/planning/components/ReviewSchedule.tsx:40`. Action: show a "Reload Plan" button next to this error that keeps the unsaved rows; map server refusals to their row, as the client-side checks already do. First test: a planner UI test with a conflict answer shows "Reload Plan", and pressing it keeps a typed row note. Size: M.

- **A sowing saved from the plan's seedbed whose rows are then refused keeps its dialog open.** Save entry in **Add manual sowing** saves the draft, then the plan's rows; when another tab or member saved the rows since, the draft keeps the sowing, but the dialog stays open over **Reload plan**, and closing it asks to discard an entry the draft already holds. The refresh answers `false` both when the draft was not saved and when only the rows were refused. Found by the browser check of part 6p. Where: `src/features/planning/hooks/useDraftRefresh.ts:55`, `src/features/seedbed/components/ManualSowingForm.tsx:51`. Action: the save answers that the draft saved when only the rows were refused, so the dialog closes and the plan's failure shows with Reload plan. First test: a planner UI test that adds a manual sowing from the seedbed after another member saved the rows: the dialog closes and "Someone changed this plan" shows with Reload plan. Size: S.

- **Smaller planner and calendar problems.**

  | Where | Today | Action |
  | --- | --- | --- |
  | `src/features/planning/utils/transplantDays.ts:25`, `src/features/planning/utils/positionMarks.ts:10`, `src/features/planning/utils/moonSymbols.ts:8`, `src/features/planning/components/cards/TransplantDayCalendar.tsx:53` | ● and ✓ mean one thing in the day calendar and another in the position picker below; the moon legend reuses ○ and ●; the day legend leaves out "–" (cancelled). | One symbol per meaning across the planner; every symbol in the legend. |
  | `src/features/calendar/components/MonthDay.tsx:42` | Today has no visible mark in the month grids; only screen readers hear it. | Style today (bold and underline, or a dot) so it works with the selected and coloured states. |
  | `src/features/calendar/hooks/useWorkCalendar.ts:88`, `src/features/garden-workspace/components/screens/WorkspaceFullCalendar.tsx:12`, `src/features/garden-workspace/components/screens/WorkspaceFullCalendar.tsx:31` | The full calendar stays mounted and opens at its old month the second time, ignoring the day it is opened from. It also keeps its filters and view, which may be meant. | Open at the month of the day it is opened from; keep filters and view. Confirm that this is wanted first. |
  | `src/domain/activities/draftActivityPlan.ts:168`, `src/features/planning/components/DraftActivityGroups.tsx:44` | Work in a bed that neither the draft nor its newest record has, such as a bed the draft takes away once its removal is recorded, is grouped and named "Whole garden". The same before part 6o; found by its review. | Name such a bed from the record that last had it, or as "Removed bed", in its own group. First test: a planner UI test that records a bed's removal and finds its earlier work under the bed's name. |
  | `src/features/seedbed/components/AdjustmentForm.tsx:111` | The seedbed loss and discard form's button says "Save entry", catalogue wording. (Its missing date maximum is a Stage 2 bug.) | Label it "Record". |

### Account, garden list and app frame

- **There is no way to reset or change a password.** The account port offers sign-in, sign-up, sign-out and a forced password change only. With sign-up off, a forgotten password locks a person out until you step in, and nobody can change a password they think is known. Where: `src/features/account/types/authPort.ts:18`, `src/features/account/components/AuthScreen.tsx:133`, `src/features/account/components/AccountPanel.tsx:83`. Action: add a reset to the account port and a recovery screen (Supabase's reset email and recovery session), "Forgot password?" on sign-in, and "Change password" in Account. Build both on Stage 6's `NewPasswordFields` and `MIN_PASSWORD_LENGTH`, and let the message in `src/shared/i18n/messages/uiMessages.ts:18` read the same constant (the Auth setting is in Stage 9). First test: an account-port test for the reset call, and a UI test that Change password in Account shows the form. Size: M.

- **Smaller problems in the frame.**

  | Where | Today | Action |
  | --- | --- | --- |
  | `src/features/gardens/components/GardensPicker.tsx:53`, `src/features/gardens/components/GardensPicker.tsx:107` | The garden picker shows only "Refreshing gardens…" on each opening although the list is in memory. | Show the known list at once and refresh in the background with a small status (the read layer of Stage 5 keeps old data on screen). |
  | `src/features/gardens/components/GardensPicker.tsx:125`, `src/features/gardens/hooks/useGardens.ts:118`, `src/app/shell/GardensWorkspace.tsx:73`, `src/app/shell/GardensWorkspace.tsx:80` | Choosing the garden that is already open reloads the whole workspace (Undo, open bed, selection and camera are lost), but it is also the only in-app way to load other people's edits (`docs/sharing.md:23`). | Add an explicit "Reload this garden" action, then let a tap on the open garden just close the picker. Do not change the store's choose function itself. |
  | `src/shared/navigation/WorkspaceNavigation.tsx:56`, `src/shared/navigation/WorkspaceNavigation.tsx:148`, `src/features/account/components/AccountPanel.tsx:41` | Signing out with an unsaved form is a dead end: Account only says "Save or discard your current form changes before signing out". | Send sign-out through the navigation request, so the Save / Discard / Stay prompt appears and sign-out follows the choice. |
  | `src/shared/i18n/messages/editorMessages.ts:12`, `docs/saved-gardens.md:45` | The Delete garden confirmation names beds, history and sharing, but not drafts, planned and recorded work, notes and photos, composters, seedbed and calendar-sync data. | List them, in both languages. |
  | `src/shared/navigation/WorkspaceNav.tsx:44`, `src/features/guide/utils/guideContent.en.ts:36`, `src/features/layout-editor/garden/components/GardenToolbar.tsx:113` | The app menu is "Menu" on a desktop and in Help, "More" on a phone; one phone screen has a second "More" for garden actions. | "Menu" everywhere. |
  | `src/app/shell/GardensWorkspace.tsx:83` | On a phone, "Your gardens" has a back arrow that opens the picker. | Drop the arrow; the screen already has Create and Refresh. |

### Words, dates and numbers

- **Days appear in four formats, many as raw 2026-05-03.** Some places format days for the language with a short, medium or long month; others print the stored key: the workspace header subtitle, recorded plan rows, the plan list summary, plan item cards, the work calendar card ("Previsto per il 2026-05-03"), the recorded seedbed heading, calendar version cards and the inspection live text. The draft header also repeats the draft name already in the title. Where: `src/features/garden-workspace/utils/workspaceHeaderText.ts:45`, `src/domain/records/gardenHistory.ts:37`, `src/domain/activities/gardenTimeline.ts:57`, `src/features/planning/components/RecordedPlan.tsx:68`, `src/features/planning/components/PlanActivityList.tsx:81`, `src/features/planning/components/cards/PlanItemCard.tsx:41`, `src/features/calendar/components/WorkEntryCard.tsx:39`, `src/features/seedbed/components/RecordedSeedbed.tsx:50`, `src/features/planning/components/DraftCalendar.tsx:125`. Action: the shared day formatter exists since Stage 6 (`formatDay(day, locale, style)` in `src/shared/units/days.ts`, which every formatted day already goes through); use it, in the medium style everywhere ("14 dic 2026", "Dec 14, 2026"), used wherever a person reads a day; the stored form only inside date inputs and `dateTime` attributes. Drop the repeated draft name. It replaces `formatDraftDate`. Size: M.

- **Italian "Pianifica" names four different actions.** Plan draft, Schedule, Schedule activities and Plan sowing all say "Pianifica"; "Plan activity" has two translations, one identical to "Schedule activities"; "Lavori in programma" labels work that is not scheduled. Where: `src/shared/i18n/messages/timelineMessages.ts:255`, `src/shared/i18n/messages/timelineMessages.ts:300`, `src/shared/i18n/messages/timelineMessages.ts:328`, `src/shared/i18n/messages/uiMessages.ts:228`, `src/shared/i18n/messages/planningMessages.ts:117`, `src/shared/i18n/messages/planningMessages.ts:120`. Action: Plan = "Pianifica", Schedule = "Metti in calendario" (and "Metti tutto in calendario"); one translation for "Plan activity"; a label for unscheduled work that does not say "in programma". Change the Italian Help topic in the same change. Size: S.

- **Counts read "1 plants", "1 areas" and "1 activities".** The translator only fills in values. Where: `src/shared/i18n/i18n.ts:36`, `src/shared/i18n/messages/editorMessages.ts:57`, `src/shared/i18n/messages/editorMessages.ts:254`, `src/shared/i18n/messages/editorMessages.ts:305`, `src/features/layout-editor/bed/components/BedEditorHeader.tsx:50`, `src/features/layout-editor/planting/components/PlantingSummary.tsx:36`, `src/features/layout-editor/garden/components/GardenRecap.tsx:143`, `src/features/calendar/components/MonthDay.tsx:31`. Action: add a plural choice to the translator, based on `Intl.PluralRules`, and use it for these keys (bed header, planting summary, pattern entries, garden recap, the recap's mulch line, the canvas label, the work-calendar day name). First test: a unit test that one plant reads "1 plant" and "1 pianta". Size: S. Status: the visible "1 plants" case was found during the second check and not checked again.

- **Sizes and numbers are written by hand, without the language's number format.** About a dozen places write "w × l cm" from raw numbers, so a 15 × 30 m garden reads "1500 × 3000 cm"; bed density prints the raw number ("12.5 g/m²" in Italian too); small mulch weights round to "0 kg"; the bed recap sorts and joins names without the language. Where: `src/features/gardens/components/GardensPicker.tsx:126`, `src/features/layout-editor/planting/components/AreaRowDistanceGuides.tsx:33`, `src/features/layout-editor/planting/components/PlantClearanceFields.tsx:61`, `src/features/layout-editor/planting/components/AreaCanvasInfo.tsx:34`, `src/features/layout-editor/bed/components/BedEditorHeader.tsx:73`, `src/features/layout-editor/garden/components/GardenRecap.tsx:62`, `src/features/layout-editor/garden/components/GardenDimensionGuides.tsx:16`, `src/shared/units/area.ts:9`, `src/features/layout-editor/bed/components/inspector/BedRecap.tsx:75`, `src/features/layout-editor/bed/components/inspector/BedRecap.tsx:109`, `src/domain/layout/mulchEstimate.ts:119`. Action: a length and a size formatter next to the area formatter in `src/shared/units` (metres above about 10 m), used everywhere; density and weights in the language's format, with one or two decimals under 10 kg; the language passed to sorting and list joins. Size: S.

- **A refusal names an area's crop by its saved name, not in the reader's language.** In Italian the fit of an area reads "Area Artichoke: l’impianto non rispetta le distanze minime…", while the recaps and the area's own label say "Carciofo": the check puts the saved snapshot's name in the message, and only the screens' catalogue text translates names (seen in part 6w's browser check; the same before it). Where: `src/domain/layout/balancedAreaLayout.ts:128`, `src/domain/layout/areaPlan.ts:140`, `src/domain/layout/patternLayout.ts:94`. Action: now that the check returns a message, let it name the crop by what the screen can word (its snapshot, or the area), and word it with the catalogue's label where the message is shown. Size: S.

- **Two words for one thing, a misspelling, and an Italian hint that names a screen that does not exist.** The Italian region hint says "Imposta la regione in Modifica giardino…", a control that does not exist (the screen is garden settings, and the app says "orto"). Italian mixes "salvare" and "memorizzare", "varietà" and "cultivar", "gruppo" and "lotto di semina", misspells "Semenzaio" as "Semenziaio" in notes, and uses the same words for a failed photo download and upload. Help's Back names no destination. In English, "Direct planting" and "Direct sowing", and "Compost bin" and "Composter", name the same things. Where: `src/shared/i18n/messages/suggestionMessages.ts:114`, `src/shared/i18n/messages/timelineMessages.ts:16`, `src/shared/i18n/messages/timelineMessages.ts:388`, `src/shared/i18n/messages/planningMessages.ts:39`, `src/shared/i18n/messages/planningMessages.ts:198`, `src/shared/i18n/messages/noteMessages.ts:17`, `src/shared/i18n/messages/noteMessages.ts:82`, `src/shared/i18n/messages/noteMessages.ts:104`, `src/shared/i18n/messages/seedbedMessages.ts:97`, `src/shared/i18n/messages/guideMessages.ts:7`, `src/shared/i18n/messages/composterMessages.ts:8`. Action: fix the region hint first ("Imposta la regione in Impostazioni dell'orto…"). Then one word per idea: "salvare", "varietà", "lotto di semina", "Semenzaio", "Impossibile inviare la foto" for uploads, "Torna a …" for Help's Back, "Composter" (not "Compost bin"), and "Direct sowing" (two of the three uses already say it). Garden settings is in Stage 7. "Annulla" for both Undo and Cancel stays: it is the Italian convention. Size: S.

- **Texts borrowed from another place.**

  | Where | Today | Action |
  | --- | --- | --- |
  | `src/features/garden-workspace/components/WorkspaceError.tsx:18`, `src/shared/i18n/messages/timelineMessages.ts:81`, `src/features/planning/components/DraftActivityPlanner.tsx:33`, `src/features/planning/components/PlanDraftStatus.tsx:51`, `src/features/composters/components/ComposterFill.tsx:41`, `src/features/calendar/components/DesktopWorkCommands.tsx:37`, `src/features/calendar/components/PhoneWorkCommands.tsx:54` | "Refresh calendar" labels buttons that reload the whole workspace, the planner and the composter fill readings; desktop and phone name the real calendar refresh differently. | "Reload" on the workspace banner, "Refresh Plan" in the planner, "Try again" for fill readings, one calendar label on both layouts. |
  | `src/features/garden-workspace/components/phone/PhoneDetailScreen.tsx:83`, `src/shared/i18n/messages/gardenWorkspaceMessages.ts:14` | On a phone, a removed bed or activity shows "No completed garden state has been recorded on or before this date." | A "this item is no longer here" message. |
  | `src/features/drafts/components/HistoryLoad.tsx:25`, `src/shared/i18n/messages/gardenWorkspaceMessages.ts:44`, `src/features/drafts/components/WorkHistory.tsx:33`, `src/features/actual-state/components/SeedbedRecordPreview.tsx:29` | History panels say "Loading garden arrangement…" while work or seedbed records load; the seedbed preview says the load failed when the record is simply not in it. | A waiting message per list, and a "not found" message. |
  | `src/features/actual-state/utils/timelineSubmission.ts:79`, `src/shared/i18n/messages/timelineMessages.ts:189`, `src/features/records/api/recordingRepository.ts:38` | Completing an activity with a future date says "…to record this draft" (one message for drafts, planner completions and transplant batches, and for the server error). | A separate message for completing an activity. Found during the second check, not checked again. |
  | `src/features/layout-editor/garden/components/GardenNameForm.tsx:49`, `src/shared/i18n/en.ts:174` | Renaming a garden says "Save entry", catalogue wording. | Use "Save name". |

### Garden and bed editors

| Where | Today | Action |
| --- | --- | --- |
| `src/features/layout-editor/planting/components/RowLayoutFields.tsx:43`, `src/features/layout-editor/planting/components/RowLayoutFields.tsx:62`, `docs/mixed-crop-planting.md:148` | "Automatic" row count is reached only by emptying the field; Reset sets 2 rows, and the guide speaks of "choosing Automatic". | Reset returns to Automatic and says so; or an explicit Automatic option. |
| `src/features/layout-editor/planting/components/PatternEntryFields.tsx:36`, `src/features/layout-editor/planting/components/InRowSequenceFields.tsx:43` | Pattern entries are numbered ("Sequence entry 1") while the example above uses letters ("A: Carrot"). | Letters in both places. |
| `src/features/gardens/components/GardenSaveFeedback.tsx:28`, `src/shared/i18n/messages/editorMessages.ts:244` | The save-conflict banner offers two discard buttons that differ only in their last words ("…reload saved garden", "…reload gardens"). | With the conflict lock of Stage 5 and 6: one primary "Reload the saved garden", and "Back to gardens" as a secondary link. |
| `src/features/garden-workspace/components/header/WorkspacePageHeader.tsx:72`, `src/features/garden-workspace/utils/workspaceHeaderText.ts:95` | The Notes button is greyed out with no reason when the work failed to load. | Keep the short disabled states during loads; when the work failed to load, say why next to the button. |
| `src/shared/keyboard/useEditorShortcuts.ts:45`, `src/features/guide/utils/guideContent.en.ts:246`, `src/shared/ui/EditHistoryActions.tsx:9` | Cmd+Y on a Mac is taken for Redo (Chrome and Safari use it for History); the Undo and Redo tooltips show no keys. | Accept Y with Ctrl only; show the keys in the tooltips; correct the guide. |

### Catalogue

- **Catalogue readers get disabled one-line inputs instead of readable text.** People who may only read the catalogue see the editing form with every field disabled. Notes of up to 2,000 characters sit in a one-line input, disabled fields are skipped by Tab and by screen-reader form mode, and the text field has no disabled style. Where: `src/features/catalogue/plants/components/PlantEntryForm.tsx:121`, `src/features/catalogue/mulch-materials/components/MulchTypeForm.tsx:118`, `src/domain/fieldLimits.ts:17`, `src/shared/ui/TextField.tsx:19`. Action: show readers text (label and value) instead of a form; at least read-only fields, a text area for notes and a disabled style. Check first: in a browser. Size: M.

- **Smaller catalogue problems.**

  | Where | Today | Action |
  | --- | --- | --- |
  | `src/features/catalogue/plants/hooks/useCropEditor.ts:120`, `db/migrations/202612130004_catalogue_editing.sql:365` | A crop save whose answer was lost: Save pressed again is refused as changed by someone else, though the change is the person's own, until **Refresh saved entry** reads it. The other catalogue forms write over their first press instead (part 6zg). | Have `save_crop` answer the versions it wrote and take the request id of `useSave`, so a press again writes over its own first press. First test: a UI test that loses the answer of the first save. |
  | `src/features/catalogue/plants/components/PlantEntryForm.tsx:85`, `src/features/catalogue/plants/components/CropDetailsSection.tsx:58`, `src/features/catalogue/plants/components/CropRelationships.tsx:26`, `src/features/catalogue/components/CatalogueEntries.tsx:52` | Selects are in stored or creation order (in Italian the family select follows the English names), and crop search ignores the shown family name. | One helper that sorts options by their shown label in the language; add the shown family name to the crop search. |
  | `src/features/catalogue/reference/components/ReferenceFieldInput.tsx:81`, `src/features/catalogue/seed-mixtures/components/SeedMixtureForm.tsx:49`, `src/features/catalogue/growing-calendar/components/CalendarProfileSummary.tsx:25`, `src/features/catalogue/growing-calendar/components/GrowingCalendar.tsx:113` | Reference-editor details: the calendar code field allows 2,000 characters with no pattern while the database wants a short lowercase code; the mixture editor's title is "Edit mixture"; re-choosing the region's own profile shows "Reference calendar"; `docs/catalogues.md:212` and `docs/catalogues.md:335` contradict each other on the profile select; notes are multi-line only for products. | Add the pattern and a 64-character limit to the code; use the mixture's name as title; make the two docs sentences agree with the code; multi-line notes everywhere. Skip what Stage 3 deleted. |

### Accessibility

- **Focus falls to the page when a sheet or a list swaps its content.** Seen in jsdom after "Create another garden" in the picker and after "Take photo"; traced after deleting the last garden, after "Show more" crop ideas, and when Reset or Disable in calendar sync turn into a confirmation. Where: `src/features/gardens/components/GardensPicker.tsx:138`, `src/app/shell/GardensWorkspace.tsx:49`, `src/app/shell/GardensWorkspace.tsx:101`, `src/shared/hooks/useSheetDialog.ts:45`, `src/shared/photos/PhotoField.tsx:76`, `src/features/advice/components/CropChoices.tsx:57`, `src/features/calendar/components/CalendarSyncLink.tsx:54`. Action: name the picker sheet's page in its `page` prop (a new page gets the focus on its title); focus "Capture photo" when the camera is ready and "Take photo" when it closes; after a garden is deleted, the gardens heading; after "Show more", the first new idea; in calendar sync, the confirmation text. First test: a jsdom test per case that checks `document.activeElement`. Size: S.

- **Removing an area or mulch layer says nothing and drops focus.** Stage 5 did the bed: Delete bed shows "Bed removed · Undo", and Undo selects the bed again and focuses the drawing. After "Remove selected area", and after a Delete bed that is not undone, focus lands on the page body; for the area no status says what happened. Moving a mulch layer loses focus when it becomes the top one or when there are two layers, and can leave focus on a button that just became disabled; pattern entries are built the same way. Where: `src/features/layout-editor/garden/utils/gardenViewActions.ts:42`, `src/features/layout-editor/bed/components/inspector/BedEditorInspector.tsx:116`, `src/features/layout-editor/bed/components/BedTouchActions.tsx:54`, `src/features/layout-editor/garden/components/GardenBedTools.tsx:48`, `src/features/layout-editor/bed/hooks/useAreaChanges.ts:116`, `src/features/layout-editor/bed/hooks/useBedPageTools.ts:49`, `src/features/layout-editor/area/components/MulchLayerFields.tsx:129`, `src/features/layout-editor/planting/components/PatternEntryFields.tsx:75`. Action: after a removal, show the Undo message as Delete bed does and focus the next item, or the list heading or canvas region when none is left; Undo returns focus to the restored item. After a move, keep focus on the same button in the moved item, or on its opposite when this one became disabled. First test: jsdom tests for the removals. Check first: the move cases, in a real browser. Size: M.

- **Visible labels differ from the names that screen readers and voice control use.** The bed toolbar shows "Advice" but is named "Suggestions"; on an English phone it shows "Recap" but is named "Summary"; "↑ Higher" and "↓ Lower" are named "Move layer N up/down", "Earlier" and "Later" "Move entry N earlier/later". A voice-control user who says "click Advice" gets nothing (WCAG 2.5.3). Where: `src/features/layout-editor/bed/components/inspector/BedEditorToolbar.tsx:61`, `src/features/layout-editor/bed/components/inspector/BedEditorToolbar.tsx:71`, `src/shared/i18n/messages/editorMessages.ts:97`. Action: start each accessible name with the visible word ("Advice", "Higher: move layer 2 up"), or drop the label and add the extra words as visually hidden text. Write the three toolbar buttons out instead of building them from a list with an empty entry. Update the tests that look buttons up by "Suggestions". Size: S.

- **Selecting a bed or area with the keyboard is not announced.** The area canvas never names the selection; the garden canvas only changes the label of the region that has focus, which most screen readers do not read again. Where: `src/features/layout-editor/area/components/AreaPlanCanvas.tsx:140`, `src/features/layout-editor/garden/components/GardenCanvas.tsx:125`. Action: a polite live region next to each canvas ("Area 2 selected: Carrots, 3 rows"), using the plural choice above. Check first: VoiceOver and NVDA. Size: M.

- **Calendar colours mean different things on different screens, and the plan calendar has no legend.** Green means "suggested day" on the plan, "completed" on the work calendar and "recommended" on the sowing calendar; amber means "planned" on one and "suggested" on another. The plan calendar has no legend and shows colour dots only on phones. One legend swatch (green-300) does not match its day (green-100). The recommended-day ring is 2.77:1 on its fill, below 3:1. Where: `src/features/planning/components/timing/ActivityCalendar.tsx:88`, `src/features/planning/components/cards/SowingDateCard.tsx:160`, `src/shared/i18n/messages/timelineMessages.ts:210`, `src/features/planning/components/timing/CalendarLegend.tsx:22`, `src/features/planning/components/DraftCalendar.tsx:76`, `src/features/calendar/utils/monthDays.ts:22`. Action: one meaning per colour across all calendars; legend swatches built from the functions that colour the days; a legend on the plan calendar; green-700 for the ring (5.32:1). Check first: rendered colours in both themes. Size: M.

- **Small grey text fails contrast in both themes.** The faint text style uses stone-500: 4.29:1 on the light panel and 3.58:1 on the dark one, below 4.5:1. The number-field unit, the work calendar's weekday names and the "cancelled" status use it too, without a dark variant. Out-of-month days (stone-400, still clickable) are 2.67:1. Where: `src/shared/ui/classNames.ts:15`, `src/app/styles.css:13`, `src/shared/ui/NumberField.tsx:17`, `src/features/calendar/components/MonthDays.tsx:52`, `src/features/calendar/components/WorkEntryCard.tsx:22`, `src/features/calendar/components/MonthDay.tsx:49`. Action: use the muted style (6.53:1 light, 5.75:1 dark) for faint text, or stone-600 in light and stone-400 in dark; stone-600 for out-of-month days in light; the same dark variant for the weekday row and the cancelled status. Check first: rendered colours in both themes. Size: S.

- **Smaller accessibility problems.**

  | Where | Today | Action |
  | --- | --- | --- |
  | `src/shared/ui/TextField.tsx:19`, `src/shared/ui/Button.tsx:14` | Field outlines are 1.79:1 (light) and 1.93:1 (dark), below 3:1; white on the dark danger hover is 3.26:1. | stone-400 or stone-500 borders in light, stone-500 in dark; the dark danger hover red-600 or red-700. |
  | `src/features/gardens/components/GardensPicker.tsx:128` | The open garden in the picker is marked only by a border colour (2.63:1 and 1.91:1) and announced as "toggle button, pressed". | A check mark or "Open now", and `aria-current` instead of `aria-pressed`. Check with a screen reader. |
  | `src/features/layout-editor/bed/components/inspector/BedEditorToolbar.tsx:64`, `src/features/layout-editor/garden/components/GardenToolbar.tsx:86`, `src/features/layout-editor/garden/components/DraftHistoryButton.tsx:25`, `src/features/layout-editor/garden/components/GardenSummaryButton.tsx:28`, `src/features/layout-editor/planting/components/InRowSequenceFields.tsx:34`, `src/features/catalogue/growing-calendar/components/CalendarViewControls.tsx:22`, `src/features/layout-editor/garden/components/GardenActions.tsx:25` | Panel buttons are both "pressed" and "expanded"; labels sit on plain divs; the correction editor shows an empty "Garden actions" section. | First move the active style off the pressed state (`src/shared/ui/Button.tsx:19`, `src/features/canvas/components/CanvasControl.tsx:40`) and update about 10 test files; then keep `aria-expanded` with `aria-controls` and drop `aria-pressed`. Give the divs a group role. Render the section only when it has a button. |
  | `src/features/catalogue/reference/components/ReferenceEntryActions.tsx:25`, `src/features/catalogue/growing-calendar/components/CalendarOwnerCard.tsx:41`, `src/features/notes/components/NotesFeed.tsx:51`, `src/features/catalogue/plants/components/CropCalendarSection.tsx:25`, `src/features/catalogue/plants/components/CalendarEntryEditor.tsx:72` | Repeated buttons ("Edit", "View details", "Plan", "Edit note", "Delete note", "Will remove", "Undo", every window's ×) do not say what they act on. | Add the entry, crop, note place and date, or window to each name, as the mulch and product lists already do. |
  | `src/shared/ui/EditorSidebar.tsx:56`, `src/shared/ui/SidebarPanel.tsx:34`, `src/shared/ui/SidebarPanel.tsx:45`, `src/shared/ui/SidebarPanel.tsx:52`, `src/features/guide/components/GuideIndex.tsx:17` | Landmarks are named twice (the panel's aside and its inner region; on phones the dialog and its aside; Help's aside and nav), and every panel closes with "Hide controls". | Drop the inner label (and the inner aside inside the phone sheet); name the close button after the panel ("Close Summary"). |
  | `src/shared/ui/Sheet.tsx:108`, `src/shared/navigation/WorkspaceNavigation.tsx:164` | The leave prompt ties only its title to the dialog, so its explanation is skipped; the kit's `ConfirmSheet` ties both since Stage 5. | Give the prompt's Sheet `role="alertdialog"` and `aria-describedby`, as `ConfirmSheet` does. Check with a screen reader. |
  | `src/shared/ui/SidebarPanel.tsx:29`, `src/features/layout-editor/garden/hooks/useSettingsSave.ts:83`, `src/features/actual-state/components/GardenInspectionPage.tsx:92` | The editor side panel gives focus back only from its own Hide button; when Garden settings closes itself after a save, focus falls to the page. | Restore focus whenever the panel closes, as the Sheet does. |
  | `src/features/account/components/AuthShell.tsx:30`, `src/features/account/components/AuthShell.tsx:38` | Sign-in screens on phones show a disabled Back that never works; desktop sign-in has no Help menu. | Pass a Back only when there is one; show Help on desktop sign-in too. |
  | `index.html:21` | The browser tab always says "Myco · Garden planner", in English. | Set the page title from the screen and garden, in the active language (with the URL navigation module of Stage 5). |
  | `src/shared/photos/PhotoPreview.tsx:12`, `src/features/catalogue/plants/components/CropDetailsSection.tsx:79` | Catalogue photos are described as "Photo attached to note". | An alt text prop on the photo field and preview ("Photo of {entry}"). |
  | `src/features/planning/components/rows/EstablishmentSelect.tsx:24`, `src/features/planning/hooks/useDraftSave.ts:79`, `src/features/planning/components/work/PositionPoint.tsx:40`, `src/features/planning/components/DraftActivityGroups.tsx:110` | The planting-method select saves and moves focus on every change, so arrowing through it saves (WCAG 3.2.2); a read-only position picker hides every mark and announces only a count; a heading sits inside a summary. | Buttons or a confirm step for the method; labelled text for read-only marks; the heading out of the summary. Check the heading case with a screen reader. |
  | `src/features/planning/components/work/PositionPoint.tsx:37`, `src/features/planning/components/work/PositionPoint.tsx:52`, `src/features/planning/components/work/TransplantPositionPicker.tsx:11`, `src/features/planning/components/work/TransplantPositionPicker.tsx:131` | The transplant position picker has 32 px targets, up to 180 tab stops a page, and ranges need Shift-click, which phones cannot do (the Shift-click help shows on phones too). | Arrow keys inside the picker with one tab stop, and a "Select range" toggle for touch. Check first whether targets overlap on dense plantings. Size M. |
  | `src/features/composters/components/ComposterCoverage.tsx:86`, `src/shared/i18n/messages/composterMessages.ts:41` | Composter coverage re-reads its whole list on every keystroke; "Optional · Up to 40% covered" is unclear. | Announce a short total after typing pauses; reword "Can cover up to 40% of this bed (optional)". Check with a screen reader. |
  | `src/features/calendar/components/MonthHeader.tsx:33`, `src/features/planning/components/ReviewSchedule.tsx:34`, `src/features/seedbed/components/SeedbedPage.tsx:56` | Heading levels jump inside the plan: an h2 month and an h2 per crop inside an h3 section. | Pass a heading level to the month header and the seedbed page. |
  | `src/features/canvas/components/CanvasControl.tsx:34`, `src/features/canvas/components/CanvasNavigation.tsx:27` | The canvas control rail shows icons only (labels on hover or focus, which touch never triggers), and its 8 controls of 44 px may shrink in a short column. | Let the rail scroll instead of shrinking; offer labels for touch. Check first: a landscape phone (844×390) with a bed selected. |

### Ideas

Not defects; each is a small product addition to weigh after the stages above.

| Idea | Where | What it would take | Size |
| --- | --- | --- | --- |
| Help opens at the topic of the screen it was opened from. | `src/shared/navigation/WorkspaceHelp.tsx:33`, `src/features/guide/components/GuidePage.tsx:17` | Screens pass a topic id when they open Help; the page scrolls to it and focuses its heading. Nothing records today where Help was opened from. | S |
| Keyboard shortcuts shown where they act, not only in Help. | `src/shared/ui/EditHistoryActions.tsx:16`, `src/shared/keyboard/useEditorShortcuts.ts:43` | Keys in the tooltips, and a short "Keyboard shortcuts" sheet opened with "?". | S |
| Garden sizes in metres. A 12 × 30 m plot means typing 1200 and 3000. | `src/features/gardens/components/GardenCreateForm.tsx:73`, `src/shared/ui/NumberField.tsx:12` | Accept "12 m" or "12,5 m", or a unit switch; keep storing centimetres. | M |
| A "Today's work" entry in the app menu (phones have it in the Activities tab). | `src/shared/navigation/WorkspaceNav.tsx:75`, `src/features/garden-workspace/components/phone/PhoneAgenda.tsx:24` | A menu entry that opens today's and overdue work for the open garden. | M |
| The two phone garden actions shown on the recap tab, not in a sheet. | `src/features/garden-workspace/components/phone/PhoneRecapTab.tsx:87` | Put the two buttons on the tab. | S |
| One search field to pick a crop and cultivar; eight pattern entries can mean 32 fields. | `src/features/catalogue/plants/components/CropCultivarFields.tsx` | One combobox that searches crops and cultivars, grouped by family. | L |
| Keyboard pan and nudge, and pan with a two-finger trackpad scroll (today a scroll zooms). | `src/features/canvas/hooks/usePlanCamera.ts` | Shift + arrows to pan, +/- to zoom, Alt + arrows to nudge a bed by 5 cm; plain scroll pans and pinch zooms. | M |
| One button to use all suggested dates. | `src/features/planning/components/timing/DateChoice.tsx:28` | "Use suggested dates" above the list fills only empty dates and can be undone. | S |
| "Schedule again" right after "Back to draft". | `src/features/planning/components/PlanDraftStatus.tsx:40` | A button in the status line that schedules the restored row with its kept date. | S |
| "Record done" straight from a calendar card; recording takes two screens today. | `src/features/calendar/components/WorkEntryCard.tsx:45` | On planned cards that are due or overdue, opening the same confirmation dialog. | M |
| A "System" choice for the theme; after one tap the app stops following the device (as `docs/appearance.md:6` describes). | `src/shared/theme/theme.ts:56`, `src/shared/theme/ThemeToggle.tsx:12` | "System" as a third choice, which removes the stored setting. | S |
| Bed distance guides that also measure to composters (today the border and the nearest bed, as documented). | `src/domain/layout/bedClearances.ts:26` | Pass composter footprints to the guides. | S |

### The kit's lists

- **The parts drawn by hand that Stage 6 left.** `tests/architecture/kit.test.mjs` still lists 24 files with a `<button>` of their own (and the two named exceptions, `WorkspaceNav` and `ThemeToggle`), 18 with a `<details>` of their own, 42 with a status or alert line of their own and 1 save guard written by hand (`ComposterForm`, with the composter's screen). No Stage 6 part had them in its way: a raw button is mostly a calendar day, a list row or a header control with a look of its own; a disclosure has its own summary; a status line sits inside text or a layout the kit's `StatusText` does not draw.
  Where: `tests/architecture/kit.test.mjs:17`, `tests/architecture/kit.test.mjs:54`, `tests/architecture/kit.test.mjs:76`.
  Action: each screen of this stage moves its own onto `Button`, `Disclosure`, `StatusText` or `ErrorText` and `useSave` as it changes what the person sees, and takes its files off the lists; a look the kit lacks becomes one of its looks first.
  Size: with each screen.

### Checks in a browser, on a phone and with a screen reader

Run these once the items above are in, and before the fresh start checklist of Stage 9.

- **Any browser:** the validation bubbles in the record and plant-outcome forms; half-typed dates in advice and seedbed; focus after moving a mulch layer or pattern entry; how disabled catalogue fields look; rendered contrast and calendar colours in both themes.
- **Phone:** validation errors behind the full-screen inspector; the system Back gesture (with the URL module of Stage 5); overlap of 32 px position targets on dense plantings; the canvas rail on a landscape phone (844×390).
- **iPhone:** HEIC and very large photos in "Choose photo" and "Take photo"; that no field zooms the page when it gets focus (the record dialog's two 14 px fields are 16 px since part 6b).
- **Screen reader (VoiceOver or NVDA):** keyboard selection on the canvases; confirmation sheets; the open garden in the picker; a heading inside a summary; composter coverage while typing; status lines drawn together with their text ("Link copied" in `CalendarSync.tsx`, "Note saved" in `PhoneNotesPage.tsx`, "Saved" in `ComposterFill.tsx`): `StatusText` stays in the page while empty so that its text is announced, and these draw it only once there is text. Keep the line mounted where it is not announced (Stage 5 review).
- **Worth a look, not tied to an item:** mouse-wheel changes and the decimal comma in number fields with an Italian browser; long titles in small phone sheets, now cut with "…"; the status line in the stacked header on tablets between 640 and 1023 px.

## Stage 9. Around the code

This stage covers what sits around the code: the hosted settings and the deploy job, speed, tooling, the guides and the repository. It ends with the fresh start checklist, which puts every stage in the order the switch needs. Most items are small, and many only change once the earlier stages have changed the code, so do the guide corrections last.

### Security of the invite-only deployment

Sign-up stays closed (owner decision). "Leave garden" was added in Stage 4. The changes needed only if sign-up is ever opened are the first bullet below.

- **Before sign-up is opened.** Not needed for the invite-only deployment; listed so it is not forgotten. Today anyone with an account can put a garden into a stranger's list, and `share_garden` tells any caller whether an address has an account ("No confirmed account with this email address"), with no rate limit; nothing counts a user's photo uploads (10 MiB a file, and dev and prod share 1 GB on the Free plan). Where: `db/migrations/202612130006_gardens.sql:213-229`, `db/migrations/202612130002_photos.sql:27`, `:44`. Action, before sign-up is opened: an invitation the recipient accepts (a table and a small screen) instead of the immediate membership; the same answer for known and unknown addresses; a cap on shares per caller per hour; a cap on each user's staged and attached photos when a photo is staged. Size: L.

- **The hosted Auth settings are written down nowhere, and the local stack is weaker than the app.** Sharing trusts "confirmed email", but email confirmation is off locally and nothing asks for it on the hosted projects: with it off, someone could sign up as a friend's address before the friend does and get edit access when the garden is shared. The sign-up form then also tells anyone whether an address has an account. The app asks for 8-character passwords, but Auth accepts 6, and secure password change is off, so a stolen access token can change the password. The guides list only the local settings. With sign-up closed, the sign-in screen still offers "Create an account", which ends in a refusal. Where: `supabase/config.jsonc:211` (sign-up on), `supabase/config.jsonc:217` (minimum 6), `supabase/config.jsonc:266` (confirmations off), `supabase/config.jsonc:268` (secure password change off), `docs/authentication.md:10`, `docs/authentication.md:65`, `src/features/account/components/AuthScreen.tsx:134`, `src/features/account/api/authErrors.ts:20`. Action: add a "Hosted Auth settings" list to `docs/deployment.md` for both projects: sign-up off, email confirmation on, minimum password length 8, secure password change on, a custom mail provider before inviting anyone, the Site URL and redirect list, and "Enforce SSL" on the database. Set the minimum to 8 and secure password change on in `config.jsonc` too; with it on, Auth asks for a fresh sign-in when a session is older than 24 hours, which only touches the forced password change after the local seed, so check that path once. Say how people get an account: the owner invites them from the Supabase dashboard, and they set their password through the Stage 8 recovery and change screens. Hide the "Create an account" switch when a build setting says sign-up is closed, so nobody meets the refusal. Check first: on the new dev project, a 6-character password is refused and signing up with an existing address reveals nothing. Size: S.

- **The Worker sends no security headers.** No content security policy, no framing protection, no `nosniff`, no referrer or permissions policy. The session and its refresh token live in localStorage, so any injected script would take the account; there is no injection path today, and a policy keeps it that way. Without framing protection any site can frame the signed-in app and trick a click on Share, Delete garden or Reset link. Where: `wrangler.jsonc:10` (only the assets folder; there is no `public/_headers`), `index.html:8` (inline theme script), `src/shared/supabase/client.ts:22`. Action: add `public/_headers` with a CSP (`default-src 'self'`; `script-src 'self'` plus the hash of the theme script; `connect-src 'self'` plus the Supabase URL; `img-src 'self' blob: data:`; `object-src 'none'`; `base-uri 'none'`; `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and `Permissions-Policy: camera=(self)`. The sources depend on where the app is served (checklist, part 0). Check first: `curl -I` on the dev deployment shows the headers, and in a browser sign-in, photo capture and the canvas still work. Size: S.

- **The deploy job hands the production database URL and an account-wide token to every step.** Both secrets sit in the job's environment, so `npm ci` with the install scripts of esbuild, workerd and fsevents, the Vite build and the Cloudflare deploy all see them; a compromised package among the 369 locked ones, or a build plugin, would get the production password and a token that reaches every Supabase project of the account. Where: `.github/workflows/deploy.yml:64`, `.github/workflows/deploy.yml:79` (the check step reads both), `.github/workflows/deploy.yml:94`, `.github/workflows/deploy.yml:107`. Action: move both secrets to the four steps that use them: Check environment settings, Pending migrations, Apply migrations and Deploy Edge Functions (leaving out the check step makes every deploy fail). That stops only passive leaks, so also run `npm ci --ignore-scripts` in the deploy job (three packages have install scripts; the supabase CLI comes from an optional dependency, not a script), or install and build in a separate job from the steps that hold the secrets. Use an access token made only for CI. Check first: one deploy to dev passes. Size: S.

- **The migration runner may talk to the hosted database without encryption.** It opens its connection with no TLS setting, and node-postgres then uses none unless the URL carries `sslmode`. Whether hosted traffic is encrypted today depends on the `DATABASE_URL` secret and the "Enforce SSL" setting, neither visible from the repository. Where: `scripts/db/migrate.mjs:58`, `docs/deployment.md:244`. Action: turn on "Enforce SSL" in both projects (then a working deploy proves TLS). Make the runner require verified TLS for any non-local URL (Supabase's root certificate, `rejectUnauthorized: true`) and refuse a remote URL without it. First test: a unit test that the runner refuses a remote URL without TLS and accepts `localhost`. Size: S.

- **The CI actions are pinned by tag, and the target environment is chosen by a name a tag can share.** `actions/checkout` and `actions/setup-node` are used as `@v5` in all three jobs; a hand-run tag called `main` would target prod (still behind approval, but looking like a normal deploy). Where: `.github/workflows/deploy.yml:24`, `.github/workflows/deploy.yml:42`, `.github/workflows/deploy.yml:89`, `.github/workflows/deploy.yml:55`. Action: pin each action to a commit SHA with the tag in a comment; compare `github.ref` with `refs/heads/main` and `refs/heads/dev`; in GitHub, let the prod environment deploy only from `main`. Size: S.

- **The Edge Functions' own dependencies are not locked.** Each function pins its main package, but with no `deno.lock` the rest resolves again at each deploy: one small package for calendar-sync, three for cleanup-photos (jose, `@supabase/middleware`, and supabase-js, which is not pinned there and takes the newest 2.x). Where: `supabase/functions/calendar-sync/deno.json:3`, `supabase/functions/cleanup-photos/deno.json:3`. Action: check that `functions deploy --use-api` reads a lock file, then commit `deno.lock`, make `edge-function-deps.test.mjs` require it, and pin supabase-js in cleanup-photos. Size: S.

- **Smaller items.**

  | Where | Today | Action |
  | --- | --- | --- |
  | `docs/activities.md:228`, `supabase/functions/calendar-sync/ical.ts:50` | The guide says a leaked feed link shows activity titles and dates; it also shows the garden name and the titles of completed records that complete no activity. (The key's letter case is in Stage 4's signing-key item.) | Name the garden and the record titles in `activities.md`. S |
  | `supabase/functions/calendar-sync/index.ts:65`, `supabase/functions/calendar-sync/index.ts:14` | An unknown database error answers 503 and logs nothing; the CORS answer has no preflight cache. Any origin is allowed, which is acceptable: managing needs a bearer token and the feed URL is the credential. | Log the error code and message before the 503; add `Access-Control-Max-Age`. S |
  | `src/shared/photos/preparePhoto.ts:7`, `db/migrations/202612130002_photos.sql:27`, `db/migrations/202612130002_photos.sql:44` | The buckets accept 10 MiB a file. When a browser cannot encode WebP, a non-JPEG photo becomes PNG, often over 2 MiB at 1,600 px. | Try JPEG before PNG. Lower the bucket limit only after that, to a size the JPEG case fits, with the Stage 4 baseline edit. S |

### CI and the deploy job

- **A migration edited after it was applied only raises a warning, and the deploy shows green.** The deploy runs status and migrate without `--strict`; a changed checksum warns, and migrate returns 0 when nothing is pending. The baseline is edited in place until the new production applies it; after that, a changed applied file must fail the deploy. Where: `.github/workflows/deploy.yml:96`, `scripts/db/migrate.mjs:106`, `docs/deployment.md:134`, `docs/deployment.md:292`. Action: once the new production exists, add a check after Apply migrations that fails the job on pending or changed files. Do not use plain `--strict`: it also fails on versions the files do not know, which would break the documented rollback by re-running an old workflow run. (Default: the review's recommendation, failing only on pending and changed files; the other choice is to drop that rollback route and roll back through Cloudflare Deployments.) First test: a runner test where a changed applied file makes the check exit non-zero and an unknown version does not. Size: S.

- **A deploy can stop with the migrations applied and the Edge Functions still old.** Migrations run before the function deploy; if that step fails (expired token, API outage, bundling error), the database is new and the functions old. Re-running an old run to roll back the frontend gives the same mismatch the other way round. Where: `.github/workflows/deploy.yml:97`, `.github/workflows/deploy.yml:100`, `supabase/functions/cleanup-photos/index.ts:22`, `docs/deployment.md:135`, `docs/deployment.md:265`. Action: before migrating, make one read-only CLI call that needs the token, so a bad token fails before the database changes; on main, build the frontend before the migrations; extend the compatibility rule to "the frontend and the Edge Functions currently deployed"; say in the guide that a re-run also redeploys the old functions. Size: S.

- **Smaller items.**

  | Where | Today | Action |
  | --- | --- | --- |
  | `.github/workflows/deploy.yml:27`, `.github/workflows/deploy.yml:31`, `package.json:41` | No update bot, no test report, old pull-request runs are not cancelled, and Node 26 is written in five places; 11 packages are behind. | Add Renovate or Dependabot, weekly and grouped, and check it can update the functions' `deno.json`; a `.node-version` file that setup-node reads; a test report or step summary; a concurrency group for pull requests. S |
  | `.github/workflows/deploy.yml:100`, `supabase/config.jsonc:477`, `docs/deployment.md:228` | The Edge Function names are listed in three places. | `functions deploy` deploys every function when none is named: drop the names from the workflow and the guide, keep `verify_jwt` in `config.jsonc` as the only source. S |
  | `.github/workflows/deploy.yml:74` | A local build is 216 KB smaller than the deployed one: without Supabase settings, supabase-js is dropped. | Say so in the guide, or run the bundle-size check (below) with placeholder settings. S |
  | `.github/workflows/deploy.yml:29`, `.github/workflows/deploy.yml:47`, `package.json:54`, `package.json:58` | The validate and lint jobs install about 270 MB of deployment tools (`workerd` about 150 MB, the supabase CLI about 117 MB) that only the deploy job uses. | First measure the `npm ci` step in a real run. If it is large, the deploy job can run the two tools through a pinned `npx`; that changes how `db:*` and `deploy:frontend` run locally, so it is a trade-off to choose then. M |
  | `.github/workflows/deploy.yml:1` | The header says more than the workflow does. | Say "every pull request into dev or main". S |

### Speed

The numbers come from Node benchmarks and from request traces in jsdom against a fake server answering in 40 ms, not from a real browser. Stage 5 brought the queries, the reload policy, a catalogue that is loaded once and one query for the garden's records; Stage 6 gives the plan one preview. The items below are what those leave.

- **Bed advice runs whenever the bed editor is mounted, even with its panel closed.** On every plan change the engine runs twice (once for the new plan, again when the saved bed comes back as a new object): about 2 × 15 ms per keystroke on a typical bed, about 2 × 130–150 ms on a 3 × 12 m mixed bed of 6,156 plants with a large catalogue. Opening the editor also loads the reference tables and every record even if advice is never opened. Where: `src/features/layout-editor/bed/hooks/useBedEditor.ts:180`, `src/features/advice/hooks/useBedSuggestions.ts:107`, `src/features/advice/hooks/useBedSuggestions.ts:122`, `src/features/layout-editor/bed/hooks/useBedPage.ts:120`, `src/features/layout-editor/bed/components/inspector/BedEditorInspector.tsx:94`, `src/features/advice/components/AreaIdeas.tsx:34`. Action: enable the advice query only when the panel is open and the editor visible, keep its data while the editor stays open, and compute the result only while the panel is open, as `AreaIdeas` already does. Make the memos depend on the bed fields they read (size, shape), not the whole bed object (keeping the object the same cannot work, because the plan is a field of it). First test: in `tests/ui/advice/suggestions.test.mjs`, a bed editor with the advice panel closed sends no reference or record request. Size: S.

- **The measurements and the canvas scene are worked out again on every render.** Since part 6x a preview is kept for its plan object and bed size and the measurements read one, so a plan is previewed once; each render still measures again: `getAreaMeasurements` for each area, and `getEditorAreaMeasurements` the same plants once more; the recap's clearance line for every row area; the area canvas's scene on pans and zooms, with the crop key of each drawn plant; mixed-area advice previews one new plan per catalogue crop. Measured before part 6x, with 12 row areas and 9,408 plants: the preview 5.4 ms, the recap's clearance line 60.5 ms per render, advice for a mixed area with 150 crops 174.5 ms (a typical bed: 0.04 ms). Where: `src/domain/layout/areaMeasurements.ts:57`, `src/domain/layout/areaGapMeasurements.ts:37`, `src/features/layout-editor/planting/components/PlantingSummary.tsx:91`, `src/features/layout-editor/area/hooks/useAreaCanvasScene.ts:57`, `src/domain/advice/patternReplacement.ts:58`, `src/domain/layout/planPreview.ts:146`. Action: keep an area's measurements with the preview they read; memoise the canvas scene on plan and bed, not on the camera, and build a separate preview only while a resize is in progress; build the warned-guide keys with template strings instead of `JSON.stringify`. A shortcut for mixed-area advice must still run the row-pattern checks. Check first: measure the large-bed case before and after. Size: M.

- **Smaller canvas items.**

  | Where | Today | Action |
  | --- | --- | --- |
  | `src/features/layout-editor/garden/components/GardenCanvas.tsx:174`, `src/features/layout-editor/garden/components/GardenCanvas.tsx:201`, `src/features/layout-editor/area/components/AreaPlanCanvas.tsx:151`, `src/features/layout-editor/planting/components/BedPlantingMarks.tsx:12` | Every bed drawing is remounted at the start and end of each pan or pinch (a key switch used as a reset), drawing each planned bed's plants again twice per gesture (its preview is kept since part 6x). | Reset the dragged Konva nodes to the model position when editing stops instead of remounting; then measure on a garden with many planned beds. S |
  | `src/features/layout-editor/mulch/components/MulchMarks.tsx:33`, `src/features/layout-editor/area/components/AreaPlanCanvas.tsx:161`, `src/features/layout-editor/mulch/utils/mulchRendering.ts:71` | The mulch canvas memo never hits: both callers pass a new plan object, so every pan frame paints a new offscreen canvas of up to 4096 px. | Memoise the mulch plan and points where they are made, or key the memo on the area plan; a zoom still rebuilds, a pan does not. S |
  | `src/domain/layout/areaPlan.ts:148`, `src/domain/activities/draftActivityPlan.ts:165`, `src/domain/activities/greenManurePlan.ts:101`, `src/features/planning/components/rows/DraftRow.tsx:64` | Code that only reads still deep-copies the whole bed plan on every call (27 µs instead of 0.2 µs), for every row on every render. | A read-only `bedAreas(bed)` helper for readers; keep the copy for code that writes. S |

- **The garden history is reloaded in full to learn whether it changed.** The planner's amendment history and advice share one records query since Stage 5, the draft history joined it in part 6g, and the policy reloads garden data on focus when it is out of date. What says "out of date" is open: the workspace marks the records when the events it shows change (ids, versions, deletions), so a record another member corrects marks nothing until its new version shows in the work, and a full reload is about 8.9 MB and 140 ms for 300 records of a 12-bed garden. Since part 6g the History panel reads them only while it is open. Where: `src/features/drafts/hooks/useDraftHistory.ts:20`, `src/features/records/hooks/useGardenRecords.ts:31`, `src/features/records/api/recordRepository.ts:85`, `docs/suggestions.md:245`. Action: on focus, re-read the record summaries (id and version) and mark the records query out of date only when they changed. Keep `docs/suggestions.md` in step. First test: a focus with unchanged summaries sends one small request and no record read; a record corrected by another member is picked up. Size: S.

- **Opening the app and a garden takes 6 to 11 waves of requests where about 4 would do.** A small garden needs 13 requests in 6 waves; a large one 33 in 11. The garden row is read twice with the same columns; the draft-creators call starts only after the draft pages, because query builders are lazy; access checks run before the reads instead of beside them; pages of 200 rows run one after another against a server limit of 1,000 (1,600 translations take 9 requests). Where: `src/features/gardens/hooks/useGardens.ts:162`, `src/features/records/api/draftRepository.ts:29`, `src/features/records/api/taskRepository.ts:104`, `src/shared/supabase/paging.ts:8`, `supabase/config.jsonc:20`. Action: use the row `listGardens` already returned; start the creators call with `Promise.all` beside the draft pages; run the access checks beside the reads (keep them: they turn a revoked garden into a clear "no access" message); set the page size to 1,000 in Stage 5's `readAll`. Check first: count the waves in the shell test before and after. Size: S.

- **The latest record, with its whole garden, is read two or three times.** The workspace reads it through `latestRecordQuery` (part 6e), and the inspected day reads the same record again when it opens on the latest one (about 30 KB for 12 beds); the calendar panel reads it a third time. Every workspace refresh, including the one after each save, throws away the calendar panel's record snapshots: the panel reads nothing while `refreshing`, and reads them all again after. Where: `src/features/garden-workspace/hooks/useWorkspaceData.ts:74`, `src/features/garden-workspace/utils/workspaceReads.ts:39`, `src/features/calendar/hooks/useHarvestCalendar.ts:84`, `src/features/calendar/hooks/useHarvestCalendar.ts:222`, `src/features/actual-state/components/GardenCalendar.tsx:59`. Action: the inspected day and the calendar panel read the latest record through `latestRecordQuery`, and the panel keeps its snapshots of records whose version did not change. Size: S.

- **Smaller read items.**

  | Where | Today | Action |
  | --- | --- | --- |
  | `src/features/calendar/hooks/useWorkCalendar.ts:206`, `src/features/records/api/taskRepository.ts:86` | The full calendar reads the list of gardens, then each garden's work read checks that garden's row again: one more read per covered garden. | Check once for the scope against the list already read, or let the row rules answer (a garden that cannot be read gives no work). S |
  | `src/features/garden-workspace/components/phone/PhoneActivityDetail.tsx:57`, `src/features/garden-workspace/utils/phoneDetail.ts:21` | The phone activity detail reads its activity again whenever the work list is rebuilt (a brief "Reading version…" after Done and at midnight). | Key the read on the activity's id, version and status. S |
  | `src/shared/photos/photoRepository.ts:21`, `src/shared/photos/photoRepository.ts:31`, `src/features/notes/components/NotePhoto.tsx:7` | Photos are downloaded in full on every view (`no-store`), all at once on desktop (bounded by the 20-note page). | Drop `no-store` and set a long cache lifetime on upload (photo paths are unique; photos already stored keep 0); make lazy loading the default. S |

- **The app ships as one file of about 2.3 MB, and nothing loads on demand.** As CI built it before Stage 5: 1,903 kB, 548 kB compressed. Stage 5 added about 440 kB (180 kB compressed) to a local build, which went from 1,655 to 2,099 kB: about 390 kB is the React Compiler's memo code, the rest the query library and the new parts. React 348 KB, Supabase 216 KB (58 KB of unused realtime code), the messages of both languages 216 KB, konva 199 KB, the catalogue screens 130 KB, the guide 49 KB, the moon table 18 KB (its date formatter built at load, about 9 ms). No `import()` and no lazy component anywhere. Where: `vite.config.ts`, `src/app/shell/GardensWorkspace.tsx`, `src/domain/advice/moonCalendar.ts:41`. Action: lazy-load the catalogue page and the guide (a little under 180 KB); build the moon formatter on first use; add a bundle-size check to CI, built with the CI settings. Loading the second language on demand (about 108 KB) is optional: switching language would then wait for a short load. Size: M.

- **The growing calendar gets slow on a large catalogue.** Every card filters all windows again and every month strip scans them once per month, so the work grows with entries times windows: about 103 ms per render at 900 entries, 612 ms at 2,400 (synthetic data), again on every keystroke in the crop search. Where: `src/features/catalogue/growing-calendar/utils/growingCalendar.ts:47`, `src/features/catalogue/growing-calendar/components/CalendarEntryItem.tsx:21`, `src/features/catalogue/growing-calendar/components/AnnualMonthStrip.tsx:20`. Action: build an index of windows by entry once per load (on Stage 6's calendar lookup), and pass each card its own windows. Size: S.

- **Smaller rendering items.**

  | Where | Today | Action |
  | --- | --- | --- |
  | `src/features/catalogue/localization/hooks/useCatalogueTranslations.ts:29`, `src/features/planning/components/work/PositionPoint.tsx:24`, `src/domain/catalogue/catalogueTranslation.ts:116` | Each user of catalogue text builds its own lookup table: 97 call sites, one per transplant position button (500 buttons about 34 ms). | Build the lookup once, per data and language, beside the translations query. S |
  | `src/features/garden-workspace/components/GardenTimelinePage.tsx:36`, `src/features/garden-workspace/hooks/useWorkspaceRequests.ts:152` | A workspace state change re-renders the hidden editors, the drafts and the visited calendar. Not measured. | After the React Compiler (Stage 5) and the workspace rebuild (Stage 6), profile a large garden; add a boundary around the hidden screens only if it matters. M |
  | `src/features/layout-editor/bed/hooks/useBedEditor.ts:168`, `src/features/garden-workspace/hooks/useWorkspaceSaves.ts:151` | Autosave has no pause, so each keystroke sends and receives the whole draft (the save queue prevents pile-ups). | Save about 500 ms after the last change, and at once on leaving. Not needed before the fresh start. S |
  | `src/features/garden-workspace/components/phone/PhoneAgenda.tsx:23`, `src/features/planning/components/work/TransplantPositionPicker.tsx:106` | The phone Completed list and the transplant position picker draw every item; a large transplant has thousands of position buttons. | Show the latest entries with "Show more"; draw positions on one canvas or group them by row. Can wait. M |

### Tooling

- **The props budget stops on `export * as name from` in a file with a component.** `declarationsOf` reads the specifiers of every statement with a source, and an `export *` has none, so the lint run fails instead of reporting. Part 6k wrote an import and a named export in `tests/ui/catalogue/reference-modules.ts` to avoid it. Where: `scripts/lint/props-type.mjs:43`. Action: skip a statement without specifiers, with a rule test. Size: S.

- **Stricter compiler options.** Three cost nothing today; `noUncheckedIndexedAccess` finds 148 reads that may be undefined, in 63 files. Where: `config/typescript/tsconfig.app.json:10`, `src/features/gardens/utils/GardenSaveQueue.ts:34`. Action: now, `noImplicitOverride`, `allowUnreachableCode: false` and `allowUnusedLabels: false`; next, `erasableSyntaxOnly` (3 errors) and `noImplicitReturns` (19); before the switch, `noUncheckedIndexedAccess`, fixing each read. Skip `noPropertyAccessFromIndexSignature`; leave `exactOptionalPropertyTypes` (481) for later. Align the functions' tsconfig with the app's. Size: M.

- **Numbers written twice** (today's follow-up item, corrected). the position pattern in `src/domain/layout/rowPattern.ts:45`, not built from `MAX_ROW_COMPONENTS` (part 6zb wrote the two limits by name in the mulch and row fields); the specificity weights 0, 1 and 3 in `targetWeights` (`src/features/catalogue/plants/utils/cropDraft.ts`), twice in `companionAdvice` (`src/domain/catalogue/catalogue.ts`) and a third time in `src/domain/catalogue/rotationRules.ts:14`; `min: 5, step: 5` and `max: 100` in `src/domain/catalogue/referenceModel.ts:156` and `:192` beside `GRID_SIZE_CM` and `FULL_PERCENT`; a default row count in `src/domain/advice/suggestionReasons.ts:295` beside `DEFAULT_AREA_ROWS`; format version 2 twice in `src/domain/catalogue/catalogueTransfer.ts`; about ten messages that spell a limit in their text. `no-magic-numbers` ignores numbers in object properties, so 24 such numbers in `src/domain` pass although `docs/code-style.md:333` says the linter refuses them. Action: one constant per value, used by code and messages (message values instead of digits in the text); one weight table. Turn on object checking for `src/domain` or narrow the sentence in `code-style.md`. The media queries written twice go with Stage 6's one media-query hook; the password minimum with Stage 6's `MIN_PASSWORD_LENGTH` and the Auth settings above. Size: S.

- **The UI tests' root puts a store of loaded data over every screen.** `createRoot` in `tests/support/ui/dom.mjs` wraps whatever a test renders in a `QueryClientProvider`, and the app has none above `App` (`src/main.tsx`): a screen that reads the store outside one passes its tests and fails in the app, as the sign-in page did in part 6zl (found by its browser check; one test now mounts `App` on a plain root). Where: `tests/support/ui/dom.mjs:174`. Action: let the root add nothing, and the harnesses that mount a signed-in screen alone add the store, as `App` does for its signed-in screens. First test: the app-gate tests on a plain root. Size: M.

- **The test loader leaves build folders behind, and watch mode reruns forever.** Each test process creates a folder in `node_modules/.tmp` as soon as the loader is imported, and only an after-hook in each test file removes it. A file that fails at top level (a syntax error in `src` while editing) never registers it, leaving about 87 folders per run; a database file whose setup failed throws in its own after-hook first. 18 to 21 folders (16 to 24 MB) had piled up. `node --test --watch` reruns 35 times in 12 seconds with no edit, because each run writes a new built file the watcher sees. Where: `tests/support/loader.mjs:18`, `tests/support/loader.mjs:63`, `tests/support/loader.mjs:73`, `tests/unit/shared/list-keys.test.mjs:6`, `tests/database/layout-document/clearances.test.mjs:35`. Action: register the removal once in the loader with `process.on('exit')` right after the folder is made (`rmSync` works there); use `db?.close()` in the seven database after-hooks. Write one sentence in `docs/architecture.md`, next to "To run one file", that watch mode loops, and fix the loader only if watch mode is missed (stable paths written only when the code changed, no deletion while watching, `--watch-path` for `src`). (Default: the review's recommendation.) First test: a loader test that a child process importing the loader and exiting with an error leaves no folder. Size: S.

- **Three ways to load app code into unit tests, with overlapping module lists that pull in repositories.** Where: `tests/support/modules/history.ts:2`, `tests/unit/records/history-model.test.mjs:6`, `tests/support/modules/patterns.ts:5`. Action: let unit tests import domain modules directly through a resolve hook registered with `registerHooks`, plus a JSON load hook (`moonCalendar.ts` imports a JSON file); keep the Vite loader for UI and repository tests; delete the module lists as their tests move. Size: M.

- **No coverage measurement, and Node's own report prints a meaningless 98%.** Where: `tests/support/loader.mjs:60`, `package.json`. Action: an on-demand `npm run test:coverage` (the loader emits a source map when an environment variable is set; the mapping script in `scripts/test/`; about 35 s, no new package), not a number held in CI. Before each release, also run a planted-bug pass over the save hooks and the domain, and write down the survivors. (Default: the review's recommendation.) Size: M.

### Documentation

Correct the guides after the stages that change what they describe: Stage 3 removed the features some passages described and corrected those passages, Stage 4 the database rules, Stages 7 and 8 the labels.

- **The guides and the in-app guide name buttons that do not exist.** "Use in this area" (the app says "Use this crop" or "Use this mixture"); "Show month grid" (removed; the grid is always shown); "Clear area plan" (the control is "Delete all areas", with a confirmation); "Use current catalogue spacing", which is also wrong about behaviour: Reset brings back the saved spacing, not the catalogue's current one. Where: `docs/suggestions.md:37`, `docs/suggestions.md:153`, `docs/activities.md:124`, `docs/planting.md:122`, `docs/planting.md:101`, `src/features/guide/utils/guideContent.en.ts:86`, `src/features/guide/utils/guideContent.en.ts:183`, `src/shared/i18n/messages/suggestionMessages.ts:16`, `src/shared/i18n/messages/editorMessages.ts:8`, `src/features/layout-editor/planting/components/PlantingAreaFields.tsx:59`. Action: correct the guides and both languages of the in-app guide, after the Stage 7 and 8 wording changes. First test: an architecture test that every bold label in `docs/*.md` and in the in-app guide is a message text of its language. Size: S.

- **The photo-cleanup schedule is described in prose only.** The guide asks for "an HTTP POST every five minutes via Supabase Cron" with the secret key in Vault, but names neither the extensions (pg_cron, pg_net) nor the Vault secret, gives no SQL and no way to check it. When the secret key is rotated, Vault's copy goes stale and cleanup fails silently. The fresh start needs it twice. Where: `docs/deployment.md:370`, `supabase/functions/cleanup-photos/index.ts:20`. Action: write the exact SQL, a manual `curl` call that should answer `{"removed": n}`, and a line that rotating the secret key means updating Vault. Size: S.

- **Today's follow-up items "Documentation claims not verified".** The calendar signing key and the baseline comment were settled in Stage 4; "Client behaviour not traced" is settled and leaves the list, keeping its one doc fix (last row).

  | Where | Today | Action |
  | --- | --- | --- |
  | `docs/suggestions.md:117` | The moon paragraph sits under "Transplants from the seedbed". | Move it to the end of "Choosing an activity date". S |
  | catalogue content in `docs/` (the Pak choi values, the Rutgers source, the `central-northern-italy` profile) | Describes imported data; cannot be checked from the repository. | Check against the import file when the new database is seeded (checklist, part 3), or delete the claims. S |
  | `docs/catalogues.md:154` (lines 154-155), `docs/localization.md:42`, `src/features/catalogue/plants/components/RelationshipEntry.tsx:42` | `catalogues.md` says relationship notes are not shown or edited in the lists; the lists offer a translation button for stored notes, as `localization.md` says. | Fix `catalogues.md`. S |
  | `docs/areas.md:199` (lines 199-203), `docs/planting.md:251` (lines 251-257) | Test coverage lists that match today's tests, and nothing will say when they go stale. | Replace them with links to the test folders. S |
  | `docs/areas.md:204`, `docs/mixed-crop-planting.md:290` | Four paragraphs of format rules sit under "Verification"; one vague sentence ("Historical single-crop occupancy keeps its current interpretation"). | Move the paragraphs. Replace the sentence with: "A single-crop row area covers its whole area. When only some positions are occupied, each plant covers the 5 cm cell around it." S |
  | `docs/catalogues.md:209` | "Edit garden → Garden location" is not a label anywhere. | "Garden settings → Garden location". S |

- **Smaller documentation items.**

  | Where | Today | Action |
  | --- | --- | --- |
  | `docs/database.md:215`, `src/domain/catalogue/referenceModel.ts:220`, `src/domain/gardens/gardenLocation.ts:57`, `db/migrations/202612130003_catalogue.sql:191`, `db/migrations/202612130003_catalogue.sql:221`, `tests/database/layout-document/limits.test.mjs:71` | Some limits are known only to the database, and the limits test misses most fields. (The bed-name limit is a Stage 2 bug.) | Give sowing depth and rotation years a named limit and a maximum in the form; export `MAX_PLACE_LENGTH`; add test cases for garden and bed name, composter name, location, calendar windows and scientific name; add the location limits to `database.md`. S |
  | `tests/support/editor.mjs:159`, `tests/support/editor.mjs:186`, `docs/architecture.md:265` | The editor harness has a "real canvas" option nothing can use, and the guide describes it. | Remove the parameter; point the guide and the harness header to `tests/ui/layout-editor/focused-canvas.test.mjs`, which already builds the real canvas. S |
  | `docs/history.md:1`, `src/domain/records/gardenHistory.ts:3`, `docs/README.md:49` | `history.md` is a live guide whose name says archive; only `ui-ux-review.md` is an archive. | At the fresh start rename it (for example `actual-state.md`, or `records.md` after the Stage 7 vocabulary) and update 14 `src` headers and 8 links; leave `ui-ux-review.md` and its two links out of the new repository. S |

### The repository

- **Leftover branches, unignored folders, and a CLI linked to the old production.** 8 `worktree-wf_*` branches with no worktree; 22 merged refactor branches and `db-fresh-start`, with 22 remote copies. `.claude/` and `.wrangler/` are not in the 152-line generic `.gitignore`, which lint and the format check read, so a worktree under `.claude/` would be linted with the repository. The local Supabase CLI is linked to the old `myco-prod`, so a bare `--remote` acts on production. Where: `.gitignore:152`, `supabase/.temp/linked-project.json` (local only). Action: delete the leftover and merged branches, local and remote; add `.claude/` and `.wrangler/` to `.gitignore` and trim the template; run `supabase unlink` (checklist, part 1). Size: S.

- **The repository is public, but only the LICENSE file says so.** `LICENSE` is Apache-2.0; `package.json` and the README do not mention it. 79 of the 130 commits carry a work email address, which the public repository already shows. Three places point into the history: the "Moving off Supabase" section of `architecture.md` (a commit holding the plain-Postgres platform file and the runner's `MYCO_PLATFORM` option), `.git-blame-ignore-revs` (three commits; git silently ignores missing ones) and `ui-ux-review.md`. Where: `package.json:2`, `README.md`, `docs/architecture.md:183`, `.git-blame-ignore-revs:5`, `docs/ui-ux-review.md:526`. Action: add `"license": "Apache-2.0"` to `package.json` and a copyright line to the README. The owner chooses whether to rewrite the commit authors: if not, the work email stays public; a rewrite only hides it if the old repository is also deleted or made private. For the new repository, squash the history after copying into `architecture.md` what the parent of commit 76fdbe6 held (or tag that commit in the old repository and name the tag), then drop `.git-blame-ignore-revs`. (Default: the review's recommendation.) Size: S.

### Not yet verified on the rebuilt stack

Today's follow-up items of this name; the Edge Function entry-file tests are in Stage 1.

- **The two Edge Functions have never run end to end.** Action: call `cleanup-photos` and `calendar-sync` on the local stack and on the new dev project before the switch: the cleanup answers `{"removed": n}` to the cron call; a calendar subscription works in Google and Apple Calendar; after "Reset link" the old URL answers 404. Size: S.

- **The release smoke checks have never been run in a browser.** Action: run Stage 1's browser smoke tests and the manual checks of `docs/deployment.md` (section "Release smoke checks", line 443) on the new deployment, on a computer and on a phone, before the switch and before each release. Size: S.

### Fresh start checklist

In order. Each part starts with what needs deciding or checking.

**0. Decide and check first**
1. Where the app is served: the custom domain, the workers.dev address, or both. `wrangler.jsonc` sets neither; set the choice there explicitly. It fixes the content security policy's sources and the Auth redirect list.
2. Whether today's production runs the 13 December baseline: it decides the export format. A format 2 file is converted with `scripts/data/convert-catalogue.mjs` (`docs/deployment.md`, "Catalogue transfer"); a format 1 file is refused. Users' gardens, notes and photos have no path across; warn the users and start empty. (Default: the review's recommendation.)
3. On production, before the export, run `select count(*) from public.mulch_types where plant_type_id is not null;` and `select count(*) from public.mulch_types where category_id is null;`, and fix any rows they find: the new baseline keeps neither.
4. Whether to rewrite the commit authors (the repository section above).

**1. Before anything is deleted**
1. Export the catalogue in format 2 from the database that holds the real catalogue; keep the file outside the repository. Convert it to format 3 with `scripts/data/convert-catalogue.mjs` and fix any pair it lists.
2. Download the files of the `catalogue-images` bucket. The catalogue file carries no photos, and the guide's backups cover the database, not Storage.
3. Run the three `supabase db dump` commands of `docs/deployment.md` into `backups/`.
4. Run `supabase unlink` in the working copy.

**2. Code ready, in the old repository**
1. Stages 1 to 9 done: the safety net, the bugs, the deletions, the baseline edits, the foundations, the rebuild, the names, the interface and this stage.
2. CI: the secrets in four steps and `npm ci --ignore-scripts`; actions pinned by SHA and full branch names; the token check and, on main, the frontend build before the migrations; `functions deploy` without names; an update bot, `.node-version`, a test report and a concurrency group. The migration check after Apply migrations is written now and switched on once the new production exists.
3. The runner requires verified TLS; `public/_headers`; `deno.lock`; the compiler options; the test loader's exit clean-up.
4. The guides corrected (Documentation above), with the hosted Auth settings list and the cleanup SQL.

**3. New database**
1. The 16 baseline files are edited in place until the new production applies them; after that they are frozen.
2. Prove the files replay on a clean local Supabase: `npm run db:start && npm run db:reset`, then `node scripts/db/migrate.mjs status --strict`, which should exit with 0.
3. Rehearse the catalogue import locally and compare the row counts with the export; check the catalogue claims of the guides against the file.
4. Check that both Storage buckets exist after the migrations, then upload the catalogue photos again.
5. Administrator: invite yourself from the dashboard, set the password, then run the `INSERT` from `docs/catalogues.md`.
6. Production import: turn import on, import, check the counts, turn import off; Catalogue → Data then offers export only.
7. Photo cleanup: enable pg_cron and pg_net, store the secret key in Vault, schedule the call every 5 minutes, call it once by hand.

**4. New deployment**
1. Supabase projects (the Free plan allows two active ones, and the old production counts): back up the old production (part 1); delete the old dev and create the new dev; rehearse everything on dev; pause or delete the old production; create the new production in the same region.
2. Keys, none carried over:

   | Key | Where it goes |
   | --- | --- |
   | Publishable key | `VITE_SUPABASE_PUBLISHABLE_KEY` (prod), `.env.remote.local` (dev) |
   | Secret key | Vault, for the cleanup cron |
   | Database password | The `DATABASE_URL` secret: session pooler, port 5432, with TLS |
   | Supabase access token | `SUPABASE_ACCESS_TOKEN`, made only for CI; note its expiry, because an expired token stops a deploy halfway |
   | Calendar signing key | Edge Function secrets, one per project: `openssl rand -hex 32` (`docs/deployment.md`, "Calendar sync") |
   | Cloudflare API token | The "Edit Cloudflare Workers" template, for this account only |
   | Local admin password | `.env.development.local` |

3. Auth settings in both projects: the list in `docs/deployment.md` (sign-up off, email confirmation on, a custom mail provider, minimum 8, secure password change on, the Site URL and redirects, "Enforce SSL").
4. Cloudflare Worker: keep the `myco` Worker and its domain or start a new one, with the domain and workers.dev choice in `wrangler.jsonc`; keep Workers Builds disconnected; run `npm run build && npx wrangler deploy --dry-run` before the first deploy.
5. GitHub, in the new public repository: environments `dev` and `prod` with the seven names from `docs/deployment.md`; a required reviewer on `prod`; prod deploys only from `main`, dev only from `dev`; branch rules that require `validate` and `lint`; secret scanning and push protection on. Do not carry over `ui-ux-review.md`, `.git-blame-ignore-revs` (if squashed), the lint baseline (Stage 5 drops it) or the leftover branches. Rewrite the one-off guide sections: "Switching from Workers Builds, once" and "Names", the note on format 1, the baseline-editing rule (now "never edit an applied migration"), the "13 December 2026 baseline" wording in follow-ups, and the history pointer in `architecture.md`. Rename `history.md`.
6. README: where the catalogue comes from on a new setup, the licence and copyright line, and a pointer to `docs/deployment.md` for releases.
7. Switch on the CI migration check.

**5. Green before the switch**
- On a clean clone: `npm ci && npm test && npm run typecheck && npm run lint && npm run format:check && npm run build`.
- CI on the new repository: a pull request into `dev` passes `validate` and `lint`; a push to `dev` deploys; a merge to `main` deploys after approval; the migration check passes.
- `node scripts/db/migrate.mjs status --strict` against each project exits with 0.
- The Edge Functions end to end (Not yet verified, above).
- The security headers are present (`curl -I`), and sign-in, photo capture and the canvas still work in a browser.
- Hosted Auth: a 6-character password is refused; sign-up is refused; an invited person can set a password and sign in; password reset works.
- Stage 1's smoke tests and the release smoke checks pass, on a computer and on a phone.
- The catalogue counts equal the export's, import is off in production, and Catalogue → Data shows export only.
- `npx wrangler deploy --dry-run` is clean, and the site serves the new version.

