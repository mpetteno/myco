# Follow-ups

Known bugs, loose ends and unverified claims found while the database was
rebuilt on the 13 December 2026 baseline and while the code was reorganised
after it. Each item says where to look. Remove an item when it is fixed or
decided.

## Bugs

- **Unplanning a seedbed sowing loses the survival-adjusted seed count.** When
  a proposal-based sowing is unplanned while its transplant stays scheduled,
  the restored row shows the unbuffered count (for example 6 instead of 8), and
  scheduling it again saves 6 with no `transplantTarget`. In `unplan` in
  `src/features/planning/ReviewSchedule.tsx`, the restored row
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
  header above the canvas (`layout-editor/planting/AreaCanvasInfo.tsx`) says "Some plant or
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
  `layout-editor/bed/useBedDeletion.ts` repeats the key filter of
  `shared/keyboard/useEditorShortcuts.ts` without its `dialog[open]` check,
  so it relies on the caller to turn it off. Not checked in the browser.
- **The save queue keeps the callbacks of its first render.**
  `gardens/useGardenPersistence.ts` creates the queue once with the `save`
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
  - `planning/TransplantSowing.tsx`, `TransplantSowingAdvice`, `SowingWindowAdvice`;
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
- **Catalogue files without a schema version.** The catalogue exported from the
  old production database has no schema version. The import still reads such a
  file (`domain/catalogue/catalogueTransfer.ts`, marked `@deprecated`) and
  shows "Not recorded" for it (`catalogueTransfer.unknownSchema`). Remove both
  when production has imported the catalogue.
- **Ground work kept on a plan.** Nothing in the app writes ground work into
  a plan, although the database accepts it in a draft
  (`private.valid_ground_work`). In `domain/layout/groundWork.ts`,
  `productTotals`, `cloneGroundWork`, `draftGroundWork`,
  `cloneDraftGroundWork`, `replaceGroundWork`, `groundWorkRows` and the types
  `BedPreparationInput` and `GroundWorkScope` have no caller,
  `validGroundWork` is called by tests only, and `setGroundWork` of
  `layout-editor/bed/useBedEditor.ts` is never called. Delete them, or bring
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
  `actual-state/historyDraft.ts` is never set or read.

## Code structure

- **Nine feature areas import each other in a circle.** They are `actual-state`,
  `advice`, `calendar`, `composters`, `drafts`, `garden-workspace`,
  `layout-editor`, `planning` and `seedbed`: the `knot` list in
  `tests/architecture/layers.test.mjs`. What ties them:
  - the editors and Actual state draw the garden header and settings panel
    (`garden-workspace/WorkspaceHeader.tsx`, `GardenSettingsPanel.tsx`), and
    the workspace page draws the editors and Actual state;
  - the record repositories (`actual-state/historyRepository.ts`,
    `timelineRepository.ts`) are read by `advice`, `calendar`, `composters`,
    `drafts`, `planning` and `seedbed`, and Actual state shows screens of
    most of those;
  - Actual state and the calendar reuse planning fields (`TaskWorkFields.tsx`,
    `TransplantPositionPicker.tsx`, `GreenManureCutAdvice.tsx`,
    `GroundWorkPreview.tsx`), and the planner opens
    `actual-state/TimelineDialog.tsx`;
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
  `GardenStorageError`. `catalogue/products/groundRepository.ts`,
  `composters/composterRepository.ts` and `notes/noteRepository.ts` throw the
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
  `ManualSowingForm.tsx` and `layout-editor/bed/useBedEditor.ts`, which
  also saves the plan from an effect and records the answer. Each shows
  one render with the previous result before the flag is up. One shared
  hook that keeps a result together with the request it answers would
  make "loading" something worked out while rendering and end the
  pattern. `react/set-state-in-effect` counts them until then.
- **The plan of a draft is still one controller.**
  `planning/ReviewSchedule.tsx` holds the state of a plan, 22 `useState`,
  and every action on it, in about 1,500 lines. What it draws is in
  components that read `plannerContext.ts`, and what it works out is in
  `domain/activities`. What is left is saving, refreshing, scheduling,
  recording and unplanning, and all of them read and set the same rows,
  review and seedbed changes. Splitting it into hooks (rows and saving,
  the calendar, the seedbed links) needs `refreshPlan`, `savePlan`,
  `adoptTasks` and `unplan` cut into smaller steps first, with the app
  open to check each flow. A hook in a `.ts` file is also held to the
  50-line budget of a plain function, so moving these as they are would
  raise the count of long functions. The cards still set five pieces of
  the planner's state themselves (`setActiveSowings`,
  `setTransplantDays`, `setScheduledEdits`, `setSowingSelections`,
  `setError`); named actions would be narrower.
- **The linter is silent in the workspace page for refs.**
  `react/refs` reports nothing in
  `garden-workspace/GardenTimelinePage.tsx`, not even for a ref written
  on purpose during render. It stayed silent after the page's header
  became a component, so the cause is not known.
  `tests/architecture/render-refs.test.mjs` covers ref writes there;
  reads during render are not covered.
- **The workspace page is still one controller.**
  `garden-workspace/GardenTimelinePage.tsx` holds 47 `useState` and
  about 1,950 lines: the drafts and their list, what Actual state
  inspects, recording and correcting, the phone screens and the full
  calendar. Its header reads it through `workspacePageContext.ts`; the
  rest of what it draws, 330 lines of markup that use 110 of its names,
  is still in the page. Hooks for drafts, inspection, recording and view
  state come after the same decision as for the planner above: `submit`
  alone is 147 lines and touches all four.
- **Each UI test file builds the app code for itself.** Twenty-seven files
  share the two harnesses in `tests/support/ui/`, and each builds the same
  bundle through `tests/support/loader.mjs`: about one second of processor
  time a file. With every core free the suite takes 10 s. With two test files
  at a time (`node --test --test-concurrency=2`) it takes 27 s, against 22 s
  when the tests were two large files. A build shared between test files
  would win that back, and has to be keyed on every source file and on
  `package-lock.json`, or a test runs code that is no longer there.
- **Twenty-five larger components still share a file.** `react/no-multi-comp`
  counts 38 extra components. Twenty are helpers under 30 lines, which may
  stay beside the component that uses them. The others each need a small
  decision before they can move to a file of their own:
  - a helper that two components of a file share needs a module of its own:
    `mixedPattern` in `advice/BedSuggestions.tsx`, `useAdviceText` and the
    care tables in `advice/CropAdvice.tsx`, `languageMessage` in
    `catalogue/localization/CatalogueLanguageDialog.tsx`, `isProduct` in
    `catalogue/products/GroundCataloguePanel.tsx`, the two hooks of
    `drafts/DraftHistoryPanel.tsx`, `surface` in
    `planning/PreparationAmendmentFields.tsx`, `lineKey` in
    `seedbed/SeedbedActivityFields.tsx` and `buttonId` in
    `layout-editor/garden/GardenSummary.tsx`;
  - a small wrapper around a large private component, with a props type that
    other files import: `layout-editor/garden/GardenPage.tsx` (`GardenEditor`,
    696 lines), `catalogue/plants/PlantDetailNavigator.tsx`,
    `advice/GardenAdvice.tsx`, `seedbed/RecordedSeedbedView.tsx` and
    `catalogue/localization/CatalogueLanguageField.tsx`. Decide whether the
    type stays with the wrapper or goes with the content;
  - `WorkspaceNav` in `shared/navigation/WorkspaceNavigation.tsx`: in a file
    of its own it adds two links to the import cycle between the menu and
    `shared/ui/Sheet.tsx`, and the linter refuses a higher count.
- **Three style rules nothing checks.** [Code style](code-style.md) asks for
  them in new code; older code was not brought in line and no count holds it:
  - 34 component files import from a repository, 13 of them in the catalogue,
    where a hook or the page should load and save;
  - `useMemo` and `useCallback` are called 56 times in 30 files, and none
    was checked against a measured cost;
  - casts (`as`) were not reviewed for a reason in a comment.
- **Numbers written twice.** `8` in `layout-editor/bed/useBedEditor.ts`
  beside `MAX_MULCH_LAYERS`; the specificity weights 0, 1 and 3 twice in
  `catalogue/plants/cropEditor.ts`; the phone media query in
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
- **Real catalogue.** `scripts/db/export-legacy-catalogue.mjs` was rehearsed on
  a small catalogue only. Compare its per-table counts against production at
  cutover, then delete the script.
