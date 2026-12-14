# Follow-ups

Known bugs, loose ends and unverified claims found while the database was
rebuilt on the 13 December 2026 baseline and while the code was reorganised
after it. Each item says where to look. Remove an item when it is fixed or
decided.

## Bugs

- **Unplanning a seedbed sowing loses the survival-adjusted seed count.** When
  a proposal-based sowing is unplanned while its transplant stays scheduled,
  the restored row shows the unbuffered count (for example 6 instead of 8), and
  scheduling it again saves 6 with no `transplantTarget`. In `restoredRow` in
  `src/features/planning/hooks/useUnplan.ts`, the restored row
  takes `suggestion?.seedbedPlan` and also gets a `sowingBatchId`, so
  `applySowingBuffer` skips it. The test "Unplan returns one activity to the
  editable draft and leaves the matching transplant scheduled" in
  `tests/ui/planning/planner.test.mjs` no longer compares counts; restore the
  count assertion when this is fixed.

- **A tight gap flags only the first of its two rows.** When two rows are
  closer than the crop recommends, the preview marks the row guide of the first
  one (`row-spacing` warnings in `domain/layout/patternGeometry.ts` carry the earlier
  row's index). The last row of an area is therefore never drawn as tight. The
  row-gap measurement between the two is marked correctly.
- **A single-crop row shows the general tight-spacing wording.** The area
  header above the canvas (`layout-editor/planting/components/AreaCanvasInfo.tsx`) says "Some plant or
  row gaps are below saved recommendations" for every row area. The wording
  that named the catalogue recommendation for a single crop could not be
  reached and was removed; bring it back there if it is wanted.
- **Suggestions judge the fit with the current crop's border distance.** For
  a row that already holds a crop, `suggest` in
  `domain/advice/suggestionEngine.ts` lays out a candidate crop with the border
  distance of the crop in the row, not the candidate's. A candidate with a
  larger border distance can be offered although it will not fit.
- **Two ways to work out the actual clearances.** The clearance fields of a
  single-crop row use `layoutClearances` (the row's own layout, every
  position); the fields of a mixed row and the bed recap use
  `getAreaMeasurements` (the whole plan, occupied positions only). The two can
  show different values for a row with cleared positions, or when another row
  of the bed is invalid.
- **A pasted bed is named in English.** `pasteBed` in
  `domain/layout/bedOperations.ts` names the copy "<name> copy" in every
  language. `target: 'Garden border'` in `domain/layout/bedClearances.ts` is
  English too, but nothing reads it.
- **Leaves have no Italian starter weight.** In `bulkDensities`
  (`domain/layout/mulchEstimate.ts`) every material has an Italian and an
  English name except `leaves`, so a material named "foglie" gets no weight.
- **A malformed key setting stops the calendar function when it starts.**
  `supabase/functions/calendar-sync/index.ts` reads
  `SUPABASE_PUBLISHABLE_KEYS` and `SUPABASE_SECRET_KEYS` as JSON while the
  module loads, with no guard. A missing setting answers 503; a malformed one
  fails the whole function.
- **Delete may remove a bed behind a dialog.**
  `layout-editor/bed/hooks/useBedDeletion.ts` repeats the key filter of
  `shared/keyboard/useEditorShortcuts.ts` without its `dialog[open]` check,
  so it relies on the caller to turn it off. Not checked in the browser.
- **The save queue keeps the callbacks of its first render.**
  `gardens/hooks/useGardenPersistence.ts` creates the queue once with the `save`
  and `onSaved` it is first given; later values of those props are ignored.
  Decide whether that is meant.

## Database rules to tighten

All in `db/migrations/`. None of these is a regression: each behaves as the old
schema did.

- **Conflicting retry codes.** A reused request id with a different payload
  raises `40001` in `record_garden_draft` and `record_garden_plant_outcome`, and
  `22023` everywhere else. Pick one.
- **Retries that compare too little:**
  - `save_garden_note` does not compare the payload of a retry;
  - `save_garden_record` does not compare the actor.
- **Validation gaps:**
  - `private.valid_draft_seedbed` checks only the shape of a draft's seedbed data;
  - `private.valid_mulch_layer` does not check `weightPerUnit` (the client does);
  - `private.valid_area_plans` does not check the shape of
    `occupiedPlantPositions` (the client does).

  The last two are the only plans on which the client and the database
  disagree in the plan corpus; `tests/support/plan-corpus/plan-corpus.database.json`
  lists them.
- **Future dates.** `complete_garden_activity` and
  `record_garden_seedbed_adjustment` accept dates in the future.
- **Plan removal.** A draft can clear a bed's plan once it has a version 6
  plan. The old schema refused that; decide whether it should.

## Dead or legacy client code

- **Transplants without chosen positions.** A transplant is normally scheduled
  with the positions it fills (`transplantBatch`). The older form, one
  transplant for a whole area or for one crop of it, is still accepted by
  `private.schedule_activities`, and the planner still builds it when
  `transplantArea` cannot lay out the area. The code for that form is therefore
  reachable and stays:
  - `planning/components/cards/TransplantSowing.tsx`, `TransplantSowingAdvice`, `SowingWindowAdvice`;
  - transplant removal through `stageRemoval` and `Removal.positionsOnly`;
  - the `legacy` flag of `positionReservations` in
    `domain/activities/draftActivityPlan.ts`, which marks an area as fully
    reserved by such a transplant;
  - unplanning a transplant that covers several crops.

  No test covers the first two now. To remove the form, first make the
  database refuse a transplant without `transplantBatch`, then delete these.
- **Garden coordinates.** `GardenLocation` and `private.check_garden_location`
  still accept `enteredLocation`, `latitude` and `longitude`. The app never
  writes them; it keeps them on a garden that already has them. Decide whether
  to keep them for future geocoding or remove them from both sides.
- **Ground work kept on a plan.** Nothing in the app writes ground work into
  a plan, although the database accepts it in a draft
  (`private.valid_ground_work`). In `domain/layout/groundWork.ts`,
  `productTotals`, `cloneGroundWork`, `draftGroundWork`,
  `cloneDraftGroundWork`, `replaceGroundWork`, `groundWorkRows` and the types
  `BedPreparationInput` and `GroundWorkScope` have no caller,
  `validGroundWork` is called by tests only, and `setGroundWork` of
  `layout-editor/bed/hooks/useBedEditor.ts` is never called. Delete them, or bring
  the feature back: `copyAreaPlan` would then have to give copied rows new
  ids, which the database wants unique across a draft.
- **Older plant outcome shape.** `plantOutcomeFromRecord` in
  `domain/records/plantOutcomes.ts` still reads an outcome with one crop and
  no `groups`. `record_garden_plant_outcome` writes `groups`. Check that
  nothing else writes the older shape, then delete that branch.
- **Composter changes in a draft review.**
  `domain/activities/draftActivityPlan.ts` and `undoDraftActivityChanges.ts`
  branch on a change of the `composters` facet. `private.scene_changes` does
  not seem to produce one. Not verified.
- **A field nothing sets.** `HistoryDraft.basis` in
  `actual-state/types/historyDraft.ts` is never set or read.

## Code structure

- **Nine feature areas import each other in a circle.** They are `actual-state`,
  `advice`, `calendar`, `composters`, `drafts`, `garden-workspace`,
  `layout-editor`, `planning` and `seedbed`: the `knot` list in
  `tests/architecture/layers.test.mjs`. What ties them:
  - the editors and Actual state draw the garden header and settings panel
    (`garden-workspace/components/header/WorkspaceHeader.tsx`, `GardenSettingsPanel.tsx`), and
    the workspace page draws the editors and Actual state;
  - the record repositories (`actual-state/api/historyRepository.ts`,
    `timelineRepository.ts`, `draftRepository.ts`, `activityRepository.ts`) are read by `advice`, `calendar`, `composters`,
    `drafts`, `planning` and `seedbed`, and Actual state shows screens of
    most of those;
  - Actual state and the calendar reuse planning fields (`TaskWorkFields.tsx`,
    `TransplantPositionPicker.tsx`, `GreenManureCutAdvice.tsx`,
    `GroundWorkPreview.tsx`), and the planner opens
    `actual-state/components/TimelineDialog.tsx`;
  - the layout editor shows advice and draft-history parts, which use layout
    editor parts in turn.

  Giving the record repositories an area of their own, and moving the header
  and the settings panel below the editors, would untie most of it.
- **The menu gets the signed-in account from each screen.** Screens pass
  `user` to `WorkspaceNav` so that it can open Account. The app shell knows
  the account already and could supply it once, as it supplies the Account
  screen itself (`app/shell/WorkspaceShell.tsx`).
- **Italian messages are not always beside their English.**
  `shared/i18n/en.ts` holds 136 messages of its own, whose Italian is spread
  over `catalogueMessages.ts`, `editorMessages.ts` and `uiMessages.ts`.
  `referenceMessages.ts` has no Italian table: its Italian is in three other
  files. `italianUiMessages` and `italianAdviceReferenceMessages` are not
  typed by their English keys; only `tests/architecture/messages.test.mjs`
  checks them. One file per subject, with both languages, would end this.
- **Repositories report a refusal in three ways.** Most build a
  `GardenStorageError`. `catalogue/products/api/groundRepository.ts`,
  `composters/api/composterRepository.ts` and `notes/api/noteRepository.ts` throw the
  database's error as it is, or `new Error('conflict')`, and leave the
  message to the caller. `groundRepository.ts` also holds a hook
  (`useGroundCatalogue`). `GardenStorageError` is the error of every
  repository, not only of gardens.
- **Day helpers live in three folders.** `shiftDay` and `dayInMonth` are in
  `domain/activities/gardenTimeline.ts`, `dayKey` and `parseDay` in
  `domain/records/gardenHistory.ts`, the rest in `domain/calendar/days.ts`.
- **Screen types in the domain.** `OpenItemNotes` in
  `domain/notes/noteModel.ts` takes an `HTMLElement`, and `SavePlantOutcome`
  in `domain/records/plantOutcomes.ts` is a save callback.
- **Catalogue entries recognised by their English name.**
  `domain/activities/preparationAmendments.ts` recognises a product category
  without a kind, and compost and green manure cuttings among the mulches,
  by name. A renamed entry stops matching without a message.
- **Twenty effects set state as they start.** Nineteen begin a read and
  first raise a loading flag or clear the last error: the four catalogue
  panels, `CropGuidancePanel.tsx`, `GrowingCalendar.tsx`,
  `CatalogueLanguageDialog.tsx`, `CatalogueTranslationsProvider.tsx`,
  `GardenSharingPanel.tsx`, `GardensPicker.tsx`, `useGardens.ts`,
  `useAuthSession.ts`, `CalendarSync.tsx`, `WorkCalendar.tsx`,
  `usePlanningReferences.ts`, `useBedSuggestions.ts`, `SeedbedAdvice.tsx`,
  `ManualSowingForm.tsx` and `layout-editor/bed/hooks/useBedEditor.ts`, which
  also saves the plan from an effect and records the answer. Each shows
  one render with the previous result before the flag is up. One shared
  hook that keeps a result together with the request it answers would
  make "loading" something worked out while rendering and end the
  pattern. `react/set-state-in-effect` counts them until then.
- **The hooks of the plan draft share one wide value.** Each hook behind
  `planning/hooks/usePlanDraftController.ts` takes the whole `Plan`
  (`planDraftTypes.ts`): every piece of state, its setter and what is derived,
  so a hook can still set state another one owns. `refreshPlan`
  (`useDraftRefresh.ts`), `savePlan` (`useDraftSave.ts`), `adoptTasks`
  (`useCalendarRows.ts`) and `unplan` (`useUnplan.ts`) are each 70 to 115
  lines that read and set the same rows, review and seedbed changes. Cut into
  steps, each hook could take only what it reads and return the change it
  makes. The cards still set five pieces of the planner's state themselves
  (`setActiveSowings`, `setTransplantDays`, `setScheduledEdits`,
  `setSowingSelections`, `setError`); named actions would be narrower.
  `ReviewSchedule` takes its props as one `ReviewScheduleProps` value, which
  `react-budgets/max-props` cannot count; it takes 14.
- **The hooks of the workspace share one wide value.** Each hook behind
  `garden-workspace/hooks/useWorkspaceController.ts` takes `Workspace`
  (`workspaceTypes.ts`): every piece of state, its setter and every
  request, so a hook can still set state another one owns. The screens
  (`WorkspaceInspection.tsx`, `WorkspaceDrafts.tsx` and the others) take
  the whole `WorkspaceScreen` as one prop, which
  `react-budgets/max-props` cannot count. `submit` (`useActionSubmit.ts`)
  still takes five positional arguments, as `TimelineDialog` passes them,
  and `beginDraft` (`useDraftChoice.ts`) seven; an options object would
  name them at each call.
- **Each UI test file builds the app code for itself.** Thirty files share
  the three harnesses in `tests/support/ui/`, and each builds its bundle
  through `tests/support/loader.mjs`: about one second of processor time a
  file. With every core free the suite takes 10 s; with two test files at a
  time (`node --test --test-concurrency=2`) about 27 s. Phase 16b measured
  what splitting the catalogue page tests costs the UI tests (three runs
  each, alternating, on 14 December 2026): one file 13.9 s with two files at
  a time and 25.2 s with one; two files 14.1 s and 25.4 s (1% more); three
  files 5.5% more; six files 7% more. So they are in two files,
  `ui/catalogue/page.test.mjs` and `entries.test.mjs`. A build shared
  between test files would win the cost back. One was tried in phase 16b and
  dropped: a kept build was reused after a file changed while it was being
  built, after a reinstall that left `package-lock.json` as it was, and after
  a change to `package.json`, and its clean-up could delete a folder another
  test file was using. A shared build has to be keyed on the code Vite
  actually read, on the installed packages (`node_modules/.package-lock.json`)
  and on `package.json`, and written and cleaned up safely between test
  files, or a test runs code that is no longer there.
- **Each database test file builds its own database.**
  `tests/support/database.mjs` starts PGlite and runs the Supabase stand-in
  and every migration for each of the 26 files in `tests/database/`, and 22 of
  them then seed the catalogue: about 0.7 s, and 1.5 s of processor time, a
  file before its first test. Phase 16b measured it with two files at a time
  (`node --test --test-concurrency=2 "tests/database/**/*.test.mjs"`, median
  of eight runs on a busy machine): 12.4 s before, 12.5 s once the four
  records tests moved to `records/direct-records.test.mjs`, 13.1 s (6% more)
  with the planned three files and about 14% more with five. So
  `activities/draft-activity-planner.test.mjs` keeps 24 tests and 1,354
  lines. Building the migrated, seeded database once and opening a copy in
  each file (PGlite `dumpDataDir` and `loadDataDir`, keyed on the Supabase stand-in,
  `db/migrations` and the seed) would let it split into draft work, seedbed
  and transplants, crop scheduling and green manure.
- **Each unit test file starts Node and Vite for itself.** That costs about
  0.15 s of processor time a file before any test runs (starting Node,
  loading Vite and the first build, in about equal parts), so each new unit
  test file adds 2 to 3% to the unit tests, and a split may add at most one
  file within the 5% limit. That is why the 38 advice tests (the old
  `tests/unit/advice/suggestions.test.mjs`) are in two files,
  `suggestions.test.mjs` and `rotation-and-replacement.test.mjs`, and not
  split by area: six files (activity timing, pattern replacement, transplant
  readiness under `activities`, the seedbed under `seedbed`) made the unit
  tests 10 to 18% slower, depending on how busy the machine was, and three
  files 5 to 7%. The unit tests already pass in one process
  (`node --test --test-isolation=none "tests/unit/**/*.test.mjs"`: 183
  tests, about 1.8 s against 2.6 s with two files at a time), where an extra
  file costs nothing. `npm test` and CI run every category in one command,
  so this means running the unit category on its own; after that the advice
  tests can be split by area.
- **The workspace menu and the sheet import each other.**
  `shared/navigation/WorkspaceNav.tsx` opens the menu in a `Sheet`, and
  `shared/ui/Sheet.tsx` shows the menu in its header: the two
  `import/no-cycle` warnings. Handing the menu to the sheet through a context,
  as `WorkspacePanelsScope.ts` hands it Account and Help, would break it.
- **Three style rules nothing checks.** [Code style](code-style.md) asks for
  them in new code; older code was not brought in line and no count holds it:
  - 38 component files import from a repository, 15 of them in the catalogue,
    where a hook or the page should load and save;
  - `useMemo` and `useCallback` are called 56 times in 31 files, and none
    was checked against a measured cost;
  - casts (`as`) were not reviewed for a reason in a comment.
- **Numbers written twice.** `8` in `layout-editor/bed/hooks/useBedEditor.ts`
  beside `MAX_MULCH_LAYERS`; the specificity weights 0, 1 and 3 twice in
  `catalogue/plants/utils/cropEditor.ts`; the phone media query in
  `shared/hooks/usePhoneLayout.ts` and in `src/app/styles.css`.

## Documentation claims not verified

Statements left in place because they could not be checked against the code or
SQL:

- **Calendar signing key.** `deployment.md` describes the key as 32 random
  bytes written as 64 hex characters. `supabase/functions/calendar-sync/token.ts`
  signs with the text of those 64 characters, not with the 32 bytes. Changing
  the code would make every link already given out invalid, so correct the
  wording if it matters.
- **Moon data.** In `suggestions.md` the paragraph about
  `scripts/import-moon-phases.mjs` sits under "Transplants from the seedbed".
- **A comment in the baseline.**
  `db/migrations/202612130013_calendar_sync.sql` names "the calendar-feed
  Edge Function"; the function is `calendar-sync`. Correct it the next time
  the baseline is edited: a changed file is not applied again.
- **Catalogue content.** These describe imported data, not the repository:
  - `catalogues.md`: the Pak choi values and the `central-northern-italy`
    calendar profile;
  - `suggestions.md`: the source of the starter ranges (Rutgers FS787).
- **Client behaviour not traced:**
  - `catalogues.md`: changing the region or city replaces the location
    metadata;
  - `catalogues.md`: the "Edit garden → Garden location" label;
  - `mixed-crop-planting.md`: discarding an incomplete pattern restores the
    saved plan without a write.
- **Contradicted by the code.** `catalogues.md` says relationship notes are not
  shown or edited in the relationship lists, but `CompanionRuleForm.tsx` has a
  notes field and `RelationshipLists.tsx` offers translation for notes.
- **Test coverage lists:** `areas.md` near line 205 and `planting.md` near
  lines 251 to 257.
- **Structure:**
  - `areas.md` keeps three paragraphs of format rules under "Verification";
  - the sentence "Historical single-crop occupancy keeps its current
    interpretation" in `mixed-crop-planting.md` is vague.

## Not yet verified on the rebuilt stack

- **Edge Functions.** Neither `cleanup-photos` nor `calendar-sync` ran end to end
  locally:
  - the running edge runtime predated the rename;
  - no calendar signing key was configured.

  Restart the local stack and call both.
- **Browser.** The release smoke checks in [Deployment](deployment.md#release-smoke-checks)
  were not run in a browser.
