# Architecture and handoff

The garden has three independent kinds of state. **Drafts** are editable
arrangements, **scheduled activities** are reviewed changes frozen against a
draft revision, and **recorded events** describe actual work and arrangements
on specific dates. Keep these boundaries when changing persistence or navigation.

## Follow the code

Paths below are relative to the repository root.

| Area | Start with | Follow the data |
| --- | --- | --- |
| Startup and account | `src/main.tsx`, `src/app/App.tsx` | `features/auth` gates the workspace. `shared/supabase/client.ts` creates the authenticated client. |
| Garden selection and navigation | `features/gardens/GardensWorkspace.tsx`, `useGardens.ts` | The workspace holds the active garden and navigation trail. `shared/navigation` provides the menu and contextual Back behavior. |
| Actual state and Drafts | `features/garden-timeline/GardenTimelinePage.tsx` | `GardenInspectionPage.tsx` displays recorded or frozen snapshots. `PhoneGardenWorkspace.tsx` provides Recap, Activities and Notes. `GardenDraftPage.tsx` manages the picker and editable layout. `timelineRepository.ts` calls the draft and activity RPCs. |
| Layout editing | `features/garden/GardenPage.tsx`, `features/bed-editor/BedPage.tsx` | `useGardenLayout.ts` and `useBedEditor.ts` coordinate edits. `beds`, `area-editor`, `planting` and `mulch` hold geometry and model rules. `plan-camera` holds view transforms. |
| Work planning | `features/garden-timeline/DraftActivityPlanner.tsx` | `draftActivityPlan.ts` and `draftPlanStorage.ts` manage unscheduled rows. `ground-work/preparationAmendments.ts` derives preparation suggestions. `work-calendar` builds the full work and harvest views. `history` handles recorded events and corrections. |
| Plant outcomes | `features/garden-timeline/TimelinePreview.tsx`, `PlantOutcomeActions.tsx` | `plantOutcomes.ts` resolves occupied positions and aggregates dated statistics. `record_garden_plant_outcome_batch` validates the current scene and records the outcome. |
| Seedbed and advice | `features/seedbed/SeedbedPage.tsx`, `RecordedSeedbedView.tsx` | `seedbed` links destinations and records quantities. `suggestions` computes contextual advice using catalogue, location, date and history. |
| Catalogue | `features/catalogue/CataloguePage.tsx` | `catalogue-reference`, `seed-mixtures`, `mulch-catalogue` and `ground-work` manage specialist references. `catalogue-localization` and `catalogue-photos` layer on translated content and photos. |
| Observations | `features/garden-notes/GardenNotes.tsx`, `features/composters/ComposterDetails.tsx` | Notes and fill readings use their own repositories. `shared/photos` handles browser image preparation and display. |
| UI conventions | `src/app/styles.css`, `src/shared/ui` | Shared controls and panels, keyboard utilities, English/Italian interface strings, theme and canvas palettes. The in-app Help content lives in `features/guide`. |

Feature and shared paths in the table are under `src/`. Navigation is React
state within the workspace. It keeps draft editors mounted while inspecting
actual state or visiting other workspace screens. Hidden or inactive editors
must release shortcut handling and avoid competing for focus or field IDs.

## Persistence and state ownership

| Data | Authority and lifecycle |
| --- | --- |
| Garden identity and access | `gardens` holds name, location, owner, initial dimensions, version and legacy layout fields. `garden_members` grants editor access. Normal draft layout changes go through `garden_drafts`. |
| Editable layout | `garden_drafts` stores a versioned JSON document with dimensions, beds, areas, mulch, ground work and draft seedbed data. New drafts can start from recorded state. Existing legacy working layouts were imported once by migration 041. |
| Crop ideas | `useBedSuggestions` loads reference data and recorded history. `suggest` evaluates the current draft and advice date in the browser. The ranked shortlist, reasons and advice date are temporary. Applying a suggestion uses the normal draft save path. |
| Scheduling review | `review_garden_draft_activities` compares the saved draft revision with recorded state. The browser builds proposals and timing guidance from that review. Saved unscheduled dates, instructions and planner rows use browser local storage scoped to user, garden and draft. Scheduling persists the reviewed activities and frozen arrangement. Unplanning can return work to the local review. |
| Scheduled and recorded work | Planned tasks and their snapshots live in `garden_tasks`. Completion and direct recording create or update records through transactional RPCs. `garden_layout_events` stores dated snapshots, including scoped bed records. Inspection uses the effective scene at the selected date. |
| Plant outcomes | `garden_layout_events.plant_outcome` holds the occurrence date and crop-grouped positions, counts and optional weights. Removal snapshots apply at the current layout date. Activity lists use the occurrence date. Statistics combine active outcome records, completed transplants and seedbed events. |
| Seedbed | Draft demand is derived from linked areas plus manual sowing. Actual balances follow dated sowing, transplant, loss and discard events. Completion of a transplant records both the garden change and seedbed deductions. |
| Calendar views and sync | Work reads saved tasks and recorded events. Harvest hints are calculated from snapshots and catalogue windows. `garden_calendar_subscriptions` stores the owner’s filters and subscription identity. The Edge Function generates the feed when requested. |
| Catalogue and locale | The server stores canonical entries, language-specific translations and photo attachments. Saved plans contain canonical snapshots with stable IDs and measurements. Interface locale is user Auth metadata, theme is per device. |
| Observations | Garden Notes and composter fill readings are persisted independently of plan edits. Note photos use the private `garden-note-images` bucket. Catalogue photos use the private `catalogue-images` bucket. Both use the same cleanup job. |
| Editor presentation | Camera, selection, clipboard, invalid form text and bounded Undo/Redo are editor state. Valid geometry changes and Undo/Redo travel through normal autosave. Camera changes never write layout data. |

For the actions that trigger each save, see
[What Myco calculates and saves](data-lifecycle.md).

## Invariants when making changes

- Work in centimetres through model and persistence code. Convert to pixels at
  the canvas boundary. Keep 5 cm alignment, containment, no-overlap checks,
  per-edge clearances and valid crop/row capacity across move, resize, split,
  copy and save. Update client and PostgreSQL validation together when changing a
  saved format. Keep older plans and history readable.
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

Run `npm test`, `npm run typecheck` and `npm run build` from the repository root. To focus on one
domain, use `node --test tests/history/draft-activity-planner-database.test.mjs`
or choose another suite in `tests/`. Tests import TypeScript through fixtures.
They cover model geometry, jsdom interactions, mocked Supabase requests and real
migration SQL exercised in PGlite. Inspect which migration range each database
fixture loads when adding a dependency. TypeScript and bundling are separate
checks from the tests.

For interaction changes, exercise a desktop and narrow browser view with an
isolated garden. Follow Drafts → bed → area → Actual state → Drafts, including
an unfinished field, Undo, and a failed save or conflict. For schema changes,
exercise a fresh migration chain and representative existing documents. Use
a test Supabase project to verify Auth, roles, Storage, and deployed RPCs where
those services are affected. See [deployment](deployment.md) for release smoke checks.

## Carrying work to another harness

A clean clone contains the app, migrations, tests and these guides. The previous
checkout kept private working notes, validation reports and the source CSVs for
the sowing calendar and companion-care imports in `local/`, excluded through
Git's local exclude file. The committed SQL contains the imported changes.
Those source files and previous reports require a separate transfer if needed.
Use `.env.example` to recreate browser configuration for the appropriate
project. Confirm its deployment and migration state independently.

See the [dev backend setup](deployment.md#run-myco-locally-with-supabase-dev)
for isolated testing and the [UI/UX archive](ui-ux-review.md) for historical
design and browser checks.
