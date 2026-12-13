# Follow-ups

Known bugs, loose ends and unverified claims found while the database was
rebuilt on the 13 December 2026 baseline. Each item says where to look. Remove
an item when it is fixed or decided.

## Bugs

- **Unplanning a seedbed sowing loses the survival-adjusted seed count.** When
  a proposal-based sowing is unplanned while its transplant stays scheduled,
  the restored row shows the unbuffered count (for example 6 instead of 8), and
  scheduling it again saves 6 with no `transplantTarget`. In `unplan` in
  `src/features/planning/DraftActivityPlanner.tsx`, the restored row
  takes `suggestion?.seedbedPlan` and also gets a `sowingBatchId`, so
  `applySowingBuffer` skips it. The test "Unplan returns one activity to the
  editable draft and leaves the matching transplant scheduled" in
  `tests/ui/garden-workspace/timeline.test.mjs` no longer compares counts; restore the
  count assertion when this is fixed.

- **A tight gap flags only the first of its two rows.** When two rows are
  closer than the crop recommends, the preview marks the row guide of the first
  one (`row-spacing` warnings in `domain/layout/patternGeometry.ts` carry the earlier
  row's index). The last row of an area is therefore never drawn as tight. The
  row-gap measurement between the two is marked correctly.
- **A single-crop row shows the general tight-spacing wording.** The area
  header above the canvas (`planting/AreaCanvasInfo.tsx`) says "Some plant or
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
  - `renderTransplantSowing`, `TransplantSowingAdvice`, `SowingWindowAdvice`;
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
- **Unused message keys.** About 56 i18n keys have no literal reference in the
  code (for example `ground.*`, `phase.*`, `catalogue.*`, `workspace.*`). Some
  are used through built-up keys, so check each before deleting.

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
    `TransplantPositionPicker.tsx`, `GreenManureAdvice.tsx`,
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

## Documentation claims not verified

Statements left in place because they could not be checked against the code or
SQL:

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
