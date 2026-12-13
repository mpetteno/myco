# Garden inspection and named drafts

**Actual state** shows the recorded garden and its dated activities. **Drafts**
holds editable arrangements and seedbed plans. On the drawing screens, use
**Garden / Seedbed** to switch canvases and **Actual state / Drafts** to switch
versions. From a bed, use **Back to garden** to reach the garden-level controls.
Camera controls and contextual actions sit below the drawing.

## Phone workspace

The phone workspace opens on **Recap** for a newly opened garden. It shows
the latest recorded date, crop and plant totals, recent completed work, and
lists of beds and composters when available.

- Use **View garden map** or **Seedbed** to inspect the recorded drawing or
  stock. Open a bed from the list to see its area details, notes and statistics.
  **View bed map** opens the drawing. **Edit bed** takes you to the draft flow.
- Open **Activities** for **Active** work grouped under Overdue, Today and
  Upcoming, or switch to **Completed**. Open an entry to read its instructions,
  preview the arrangement or record planned work that has an attached snapshot.
  The full calendar is available through **Menu → Calendar**.
- Open **Notes** for the garden notebook, or use **Add note** and **View notes**
  at a specific location. From Recap, **Garden actions** opens **Drafts** or
  **Garden settings**.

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

Choose **Inspect bed**
after selecting a bed, then select an area on the drawing to open **Area details**
in place of **Summary** or **Calendar**. Details follow the layout on screen and
show its planting method, crop or seed mix, saved spacing or seeding rate, and mulch
layers. You can also use the arrow keys to select an area, Enter to open details, and
Escape to clear selection. On phones, **Hide controls** closes the panel and keeps the
area highlighted. **Summary** and **Bed summary** open beside the canvas on desktop
and below it on phones, in both **Actual state** and **Drafts**. In **Actual state**,
open **Calendar** or **Summary** to switch between their panels. Selection, pan/zoom,
area focus, mulch display and summaries do not create saves or Undo entries.
Double-click a bed to inspect it. **Open full calendar** opens Work and
Seasonal guidance with a Back action to the same editor and panel.
Use the action controls on today's recorded map to add observations, manage
composters or [record plant outcomes](activities.md#record-pickings-harvests-and-plant-losses).

## Drafts: design and schedule

Switch to **Drafts**, select a named draft, then choose **Go to draft**. The
Created by filter starts with your drafts and preselects the most recently
created one. The picker lists drafts newest first and shows each draft’s creator
and creation date. You can
filter by another creator or show everyone. Click the active draft name to reopen the picker for switching drafts, creating, duplicating, renaming, deleting,
recording without scheduling, and following related activities. Returning to Drafts from Actual state opens the picker. Choosing the same draft restores its mounted editor, retaining selection, incomplete fields and Undo/Redo. Hidden
editors do not respond to editing shortcuts.

Select **Plan draft** in the garden or bed editor header to open the planning
page. From a bed, new activities default to that bed. Scheduling or leaving
the planner returns you to the draft you opened it from.

Open **History** in the draft toolbar to see the last recorded crops and mulch
beside the editable drawing. Select a bed to see what previously grew on the
ground covered by its draft position. Completed work follows the bed it was
recorded against, and includes whole-garden work. In the Seedbed draft view,
**History** shows the recorded balance and recent sowings, transplants, losses
and discards. Use **Actual state → Calendar** to browse records by date or
inspect an activity's frozen arrangement.

Use **Actual state / Drafts** in the bed header to switch between the recorded
bed and its draft. If you haven't opened a matching draft yet, choose one from
the picker to open its version of the bed.

New draft starts from today's latest completed state, or an empty layout with
the garden's initial dimensions when no history exists. **New draft from this
version** explicitly copies the inspected historical or planned arrangement.
**Duplicate draft** copies the active saved draft. Copies retain canonical
bed/crop IDs, measurements, planting patterns, catalogue snapshots, mulch and seedbed sowings.
Valid draft changes autosave quietly to `garden_drafts`; they never update the
legacy working layout on `gardens`.

**Plan draft** compares the saved draft revision with the recorded garden and
opens a review of suggested work. Give each activity an independent date and
add manual work where needed. Activities can target the garden, a bed, or a
single area. **Schedule activities** freezes the reviewed revision and the
change each activity will apply. Until then, **Save draft changes** keeps the
unscheduled work review in this browser. Later edits or deletion of the draft
leave scheduled snapshots intact. See [What Myco calculates and saves](data-lifecycle.md).

Use **Close draft** in the picker once the draft has completed work and no
pending scheduled activities. Use **Closed drafts → Reopen draft** to resume
work. The picker also links to the draft's scheduled and recorded activities.

Actual state/Drafts browsing preserves invalid and unapplied fields. Changing draft or
garden, creating a copy, planning, entering correction and leaving the workspace
resolve pending fields/saves first. Sign-out and browser unload protect incomplete
fields, failed saves and local corrections. Only errors and invalid-field feedback
are displayed during normal persistence.

## Implement and record

Select the activity in Calendar and choose **Record done**. Review the
actual completion date and notes, then confirm. Planting, mulching and layout
work each apply their own change. Seedbed entries use recorded quantities.
Care and general harvest are logged in Calendar. For a picking, final harvest
or loss at specific positions, use the
[plant outcome controls](activities.md#record-pickings-harvests-and-plant-losses).

Existing whole-garden and bed activities retain their original completion
behavior. **Attach draft to activity** links an older activity to a named draft
while retaining its reviewed instructions. Use **Record this draft without
scheduling** in the draft picker to record the saved draft as a whole garden or
a selected bed. Choose today or an earlier date. Migration 066 enforces the
same limit in the database, using the browser's timezone sent with the request.
The record keeps source draft provenance. Whole-garden recording clears the
local unscheduled planner review for that draft.

## Seedbed

In **Plan draft**, choose **Transplant** for the row area and allocate home-grown
seedlings to a date. Choose **Plan sowing** if you still need to sow them.
Set the sowing date in the crop’s **Seedbed sowing** card. The same card can hold
several dates. To share a batch across transplant dates, choose **Use existing
sowing** on each transplant date. The **Seedbed planning** grid uses one square
per seed. When the catalogue has a seedbed survival estimate, the planner can
suggest sowing extra seeds to cover expected losses. Review the estimate and
the actual seedlings available before transplanting.

Use **Add manual sowing** to plan seeds for a crop without a destination. Extra
seeds for a crop already linked to garden areas appear as a buffer in the same
rectangle. Open **Garden areas** for the contributing counts or **Suggestions**
for regional seedbed-sowing advice.

Draft seedbed edits save the area links and manual sowing counts with the named
draft and use the garden's sharing permissions. Linked sowings use the reviewed
seed quantities. Regional sowing suggestions are calculated for the
selected date. The Actual state balance is calculated from recorded events.
Use **Plan draft** in the header to schedule seedbed sowing with
the draft's reviewed quantities. **Record done** confirms how many seeds you
actually sowed and adds those quantities to **Actual state → Seedbed**.

Choose **Transplant** in **Plan draft** to schedule selected positions within an
area. At completion, confirm which positions you transplanted. For home-grown
seedlings, enter any losses or discards. Myco saves the garden record and deducts
those quantities together. Area details show the plants recorded as of that day.

In **Actual state → Seedbed**, **Record loss or discard** adjusts the balance for a
crop or cultivar on the selected date. Use the calendar to see what remained on
earlier dates. Pending and cancelled activities never affect the balance.
See the [migration chain](deployment.md#apply-the-sql-schema) for the recorded
ledger, individually dated sowings and transplants, and survival guidance.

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

## Editor state and panels

Drafts and read-only previews use independent canvas state. Switching away
ends resize mode while preserving pending fields. Summary, History, Calendar,
Garden settings and Add bed use the workspace sidebar where applicable.
Select the toolbar button again or choose **Hide controls** to close the panel.
**More** opens as a dialog. Preserved editors use distinct panel, field, help
and focus-target IDs, including while a correction opens a second editor.

In Drafts, **Garden settings → Garden size** changes the current draft's
dimensions. The same menu provides garden name, location and sharing. Manage
draft names in the draft picker.

## Storage and historical rollout

Migrations 040 and 041 were verified on the live Supabase project on 24 November
2026. See [deployment](deployment.md) for the full current schema. Migration 040 supplies named drafts, frozen task snapshots/provenance,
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
