# Follow-ups

Known bugs, loose ends and unverified claims found while the database was
rebuilt on the 13 December 2026 baseline. Each item says where to look. Remove
an item when it is fixed or decided.

## Bugs

- **Unplanning a seedbed sowing loses the survival-adjusted seed count.** When
  a proposal-based sowing is unplanned while its transplant stays scheduled,
  the restored row shows the unbuffered count (for example 6 instead of 8), and
  scheduling it again saves 6 with no `transplantTarget`. In `unplan` in
  `src/features/garden-timeline/DraftActivityPlanner.tsx`, the restored row
  takes `suggestion?.seedbedPlan` and also gets a `sowingBatchId`, so
  `applySowingBuffer` skips it. The test "Unplan returns one activity to the
  editable draft and leaves the matching transplant scheduled" in
  `tests/history/timeline-ui.test.mjs` no longer compares counts; restore the
  count assertion when this is fixed.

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
  - `private.valid_mulch_layer` does not check `weightPerUnit` (the client does).
- **Future dates.** `complete_garden_activity` and
  `record_garden_seedbed_adjustment` accept dates in the future.
- **Plan removal.** A draft can clear a bed's plan once it has a version 6
  plan. The old schema refused that; decide whether it should.
- **Starter mulch names.** `private.valid_mulch_layer` and
  `src/features/mulch/mulchEstimate.ts` (`legacyStarterSettings`) treat
  materials named `cartone` and `telo sintetico` as sheets when they have no
  estimate mode. Once every production material has `estimate_mode` set, drop
  both rules.

## Dead or legacy client code

- **Version 5 area plans in memory.** The client still uses the version 5 shape
  as the normal form it validates through. The database accepts only version 6,
  and the editor always saves 6. The shape survives in:
  - the `BedAreaPlan.version: 5 | 6` type;
  - the version 5 branch of `validateAreaPlan` and `upgradeAreaPlanToV6`;
  - `plan.version === 5` branches in `planting/areaMeasurements.ts` and `planting/spacingMargins.ts`;
  - `BedPlantingPlan` (versions 1 to 6) in `planting/plantingPlan.ts`.
- **`sections` row pattern.** The database and the client still accept the
  `sections` pattern, although the editor cannot create one. Keep it or remove
  it from both sides.
- **Row-level transplant UI in the draft planner:**
  - `renderTransplantSowing`, `TransplantSowingAdvice`, `SowingWindowAdvice`;
  - transplant removal through `stageRemoval` and `Removal.positionsOnly`.

  These are reachable only when `transplantArea` returns nothing for a
  transplant row, and no test covers them now.
- **Probably unreachable branches.** In `DraftActivityPlanner.tsx`,
  `SeedbedChange.sow` is now always paired with `countOnly`, so the
  `sow && …` arm in the `garden` memo and `sow ||` in `newTransplantScopes`
  look unreachable.
- **Optional field that is always present.** `transplantReservations?` and its
  fallback in `positionReservations` remain, although `review_garden_draft`
  always returns the field.
- **Unused message keys.** About 56 i18n keys have no literal reference in the
  code (for example `ground.*`, `phase.*`, `catalogue.*`, `workspace.*`). Some
  are used through built-up keys, so check each before deleting.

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
