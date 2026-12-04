# Garden inspection and named drafts

Each garden has two pages. **Actual state** shows the actual state and dated activities.
**Drafts** lets you design arrangements and plan each draft's seedbed. The
**Garden / Seedbed** buttons sit in the center of the header, followed by the
**Actual state / Drafts** selector. The selected view carries across both pages.
From a bed, use **Back to garden** to reach the selectors. The canvas fills
the remaining screen, with camera controls and contextual actions at the bottom. There is no special Working draft and no combined version
selector. Garden name, location, sharing and owner-only deletion are available in
**Garden settings** in the bottom garden actions, separately from draft layout settings.
On smaller screens, the app menu contains theme selection and draft Undo and Redo.

## Recorded state by date

**Actual state** opens on **Today**, showing the latest completed record on or before today.
Day arrows, a date input and month navigation browse time. Each date shows the
latest completed state at that date; future plans never become actual state by
reaching their scheduled date. With no earlier completed record, the page shows
an explicit empty state rather than displaying an unimplemented draft.

One calendar combines planned and completed activities. Select an activity to
inspect its exact snapshot; multiple same-day records remain individually
selectable. A planned version is labelled with its date, title, status and scope.
**Today** returns to actual state as of today. Month navigation clamps the day to
the last day of the target month. Completed tasks linked to history appear once;
a removed linked record is explained without making the task incomplete.

Inspection is read-only, including its bed and area views. Area details shows the recorded planting method, crop or seed mix, saved spacing or seeding rate, and mulch layers. Selection, pan/zoom,
area focus, mulch display and summaries do not create saves or Undo entries.
Choose **Inspect bed** after selecting a bed. Calendar opens from the bottom
toolbar and sits beside the canvas on desktop and below it on phones. Double-clicking
a bed opens its read-only inspection. **Open full calendar** opens Work and
Seasonal guidance with a Back action to the same editor and panel.

## Drafts: design and schedule

Switch to **Drafts**, select a named draft, then choose **Go to draft**. The
Created by filter starts with your drafts and preselects the most recently
created one. The picker lists drafts newest first and shows each draft’s creator
and creation date. You can
filter by another creator or show everyone. Click the active draft name to reopen the picker for switching drafts, creating, duplicating, renaming, deleting,
recording without scheduling, and following related activities. Returning to Drafts from Garden opens the picker. Choosing the same draft restores its mounted editor, retaining selection, incomplete fields and Undo/Redo. Hidden
editors do not respond to editing shortcuts.

From the garden or bed editor, open **Calendar → Plan draft**. The bed editor
defaults planning to the current bed. The calendar takes the place of the bed
tools while open and restores them on close. Selecting a past date, record or
planned activity previews it beside the calendar. **Go to draft** restores
the same editor, camera, selection and incomplete fields.

New draft starts from today's latest completed state, or an empty layout with
the garden's initial dimensions when no history exists. **New draft from this
version** explicitly copies the inspected historical or planned arrangement.
**Duplicate draft** copies the active saved draft. Copies retain canonical
bed/crop IDs, measurements, planting patterns, catalogue snapshots, mulch and seedbed sowings.
Valid draft changes autosave quietly to `garden_drafts`; they never update the
legacy working layout on `gardens`.

**Plan draft** reviews the date, garden/bed scope, title, activity, notes, recap
and checklist. By default it creates a new activity. Choose an existing pending
activity for this draft to explicitly replace that plan's snapshot. Reviewed
instructions are retained unless edited or regenerated. The server freezes the
authoritative saved draft at the reviewed revision. Planning keeps Drafts open;
continuing to edit or deleting the draft cannot change the scheduled snapshot.
Related activities in the chooser link to their read-only planned versions on **Actual state**.

Garden/Drafts browsing preserves invalid and unapplied fields. Changing draft or
garden, creating a copy, planning, entering correction and leaving the workspace
resolve pending fields/saves first. Sign-out and browser unload protect incomplete
fields, failed saves and local corrections. Only errors and invalid-field feedback
are displayed during normal persistence.

## Implement and record

After physically implementing an arrangement, select its activity on **Actual state** and
choose **Record done**. Review the completion date and notes and explicitly
confirm the work was done. This atomically records the frozen arrangement and
completes the activity, preserving its title and checked instructions. The source
draft remains available. Metadata/checklist edits and rescheduling preserve the
snapshot; cancellation creates no history.

A whole-garden completion captures the full snapshot. A bed completion merges
only that bed into the recorded state on that date. Conflicting physical geometry
rejects and rolls back completion. Existing metadata-only tasks remain visible;
**Attach draft to activity** reviews an explicit named draft attachment while
retaining the old activity's instructions. A saved draft can also be recorded
without scheduling from the draft picker, with scope/date/title/notes review and
explicit confirmation.

## Seedbed

While editing a garden area, select **Start in seedbed** for a crop or cultivar.
Its calculated plant count contributes to one rectangle for that crop or
cultivar in the draft's **Seedbed** view. Each square represents one seed.
Resize or edit the garden area to change its contribution.

Use **Add manual sowing** to plan seeds for a crop without a destination. Extra
seeds for a crop already linked to garden areas appear as a buffer in the same
rectangle. Open **Garden areas** for the contributing counts or **Suggestions**
for regional seedbed-sowing advice.

Draft seedbed edits save with the named draft and use the garden's sharing
permissions. In **Calendar → Plan draft**, choose **Seedbed sowing** to schedule
the draft's reviewed quantities. **Record done** confirms how many seeds you
actually sowed and adds those quantities to **Actual state → Seedbed**.

Choose **Transplant** in **Plan draft** to schedule the garden destinations
marked for seedbed sowing. At completion, enter how many plants you moved to each
area and any extra losses or discards. Myco saves the garden record and deducts
those quantities together. Area details include the recorded transplant count
alongside the planned arrangement.

In **Actual state → Seedbed**, **Record loss or discard** adjusts the balance for a
crop or cultivar on the selected date. Use the calendar to see what remained on
earlier dates. Pending and cancelled activities never affect the balance.
Apply migration `202611240045_recorded_seedbeds.sql` after 044 before deploying
the recording workflow.

## Correct and delete history

Choose **Correct record** on **Actual state** to enter **Correcting record** mode on **Drafts**.
The calendar stays on **Actual state** and the ordinary draft remains mounted underneath.
The shared header labels correction mode; Save and Cancel sit in the bottom
actions, with Reload available through More.
Corrections are local until **Save correction** reviews and updates the selected
record. **Cancel correction**, leaving correction mode or reloading after a
conflict asks before discarding local work. Bed-scoped corrections protect other
beds. Saving returns to read-only inspection.

The server checks the event revision and retains a recovery copy. Corrections
never propagate into later records, drafts or frozen plans. **Delete history
record** confirms and soft-deletes only that event; linked activities remain
completed. Recovery copies have no restore interface yet. **Delete draft** removes
only the editable source, preserving scheduled/recorded snapshots.

Failed writes retain fields and reuse request identities on retry. Concurrent
changes require an explicit reload/review rather than overwriting another editor.
Close a failed activity form and refresh its inspected version before reviewing
a changed task again. Refresh failure after a committed action does not repeat it.

## Editor regression audit

Garden uses an inline view selector. The bed header shows dimensions, plant count
and contextual Back. Drafts and read-only previews use independent canvas state.
Switching away ends resize mode while preserving pending fields. Garden and bed
calendars use the editor’s regular sidebar layout.

Draft layout More exposes Garden size. Real garden name, location and sharing
are available from the Garden settings button. Draft names are managed in the picker.
Preserved editors use distinct panel, field, help and focus-target IDs, including
when a historical correction opens a second bed editor.

## Storage and rollout

Migrations 040 and 041 are applied and verified on live Supabase (24 November
2026). Migration 040 supplies named drafts, frozen task snapshots/provenance,
owner/editor-checked RPCs, and a security-invoker task summary view. Existing
historical revision and scene-composition mechanisms remain in use. Legacy task
endpoints reject frozen plans so old clients cannot substitute another layout.

Migration 041 copies every existing legacy working document into an ordinary
named draft, leaving `gardens`, existing drafts, tasks and history unchanged.
Private `garden_draft_imports` receipts prevent duplicate imports and recreation
after deliberate draft deletion. The importer has an empty search path and no
anonymous/authenticated execution grant; the frontend never calls it.

The atomic 041 rollout preserved values in all 39 existing public tables, their
constraints/permissions/RLS policies/triggers and existing function definitions.
The only intended data addition was one imported named draft and its receipt.
All 30 live workflow/access checks rolled back their fixtures and verified all
40 public tables unchanged afterward. The live importer source matches the local
migration. Local SQL and reports are retained under Git-ignored `local/`.

Migration 042 adds a garden-scoped creator label lookup for the draft picker. Draft authorship comes from the original stored creator ID. If a creator’s label is unavailable, the picker still groups their drafts by that ID.
