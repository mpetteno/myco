# Actual state and Drafts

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
  **View bed map** opens the drawing. **Rename bed** gives it another name.
  **Edit bed** takes you to the draft flow.
- Open **Activities** for **Active** work grouped under Overdue, Today and
  Upcoming, with the [care to do](activities.md#care-to-do) after today's work,
  or switch to **Completed**. Open an entry to read its instructions,
  preview the arrangement, record planned work or add
  [photos](activities.md#photos) of completed work.
  The full calendar is available through **Menu → Calendar**.
- Open **Notes** for the garden notebook, or use **Add note** and **View notes**
  at a specific location. **Drafts** and **Garden settings** are on
  Recap.

## Recorded state by date

**Actual state** opens on **Today**, showing the latest completed record on or before today.
The date field and the days of the month choose a day. The arrows beside **Start** and
**Today** go to the nearest date with activities, among those the filters let through; the
arrows of the month look at other months and leave the day as it is. Each date shows the
latest completed state at that date; future plans never become actual state by
reaching their scheduled date. With no earlier completed record, the page shows
an explicit empty state rather than displaying an unimplemented draft.

A day chosen in the calendar is shown whole: the garden with everything completed
by the end of that day, the number of activities completed on it, and none of them
selected. If an activity had opened its bed, the day goes back to the view the
calendar was on. Beside a whole day the calendar offers only a new draft from it;
choose an activity to correct its record or to undo it. **Show the whole day** leaves the
activity, and **Start** opens the day of the first one.

One calendar combines planned and completed activities. Select an activity to
inspect its exact snapshot; multiple same-day records remain individually
selectable. A planned version is labelled with its date, title, status and scope.
**Today** returns to actual state as of today. Completed activities linked to history appear once;
a linked record removed in the past is explained without making the activity incomplete.

Choose **Inspect bed**
after selecting a bed, then select an area on the drawing to open **Area details**
in place of **Summary** or **Calendar**. Details follow the layout on screen and
show its planting method, crop or seed mix, saved spacing or seeding rate, and mulch
layers. You can also use the arrow keys to select an area, Enter to open details, and
Escape to clear selection. On phones, Back closes the details and keeps the
area highlighted. **Summary** and **Bed summary** open beside the canvas on desktop
and below it on phones, in both **Actual state** and **Drafts**. In **Actual state**,
open **Calendar** or **Summary** to switch between their panels. Selection, pan/zoom,
area focus, mulch display and summaries do not create saves or Undo entries.
Double-click a bed to inspect it. **Open full calendar** opens Activities and
Seasonal guidance with a Back action to the same editor and panel. While the
garden shown is the latest one, the **Calendar** panel lists the
[care to do](activities.md#care-to-do) of the garden, or of the bed inspected, and
the details of a selected area end with the care of that area and the advice its
crops follow.
Use the action controls on today's recorded map to add observations, record how
full a composter is, [rename a bed](#rename-a-bed) or
[record plant outcomes](activities.md#record-pickings-harvests-and-plant-losses).

### Turns drawn from the drafts

A record holds no turns: they say how a draft goes about its work
([Staggered planting](areas.md#staggered-planting)). Actual state draws them all the same on the
garden it shows, so the turns of an area are seen where its plants are.

- A ↻ stands before the name of an area in turns, on the garden's drawing and on the bed's. With
  the area selected, the bar above the bed's drawing says in how many turns it is planted, and
  the drawing writes the number of its turn on every place of the area, planted or still to
  plant.
- **Bed summary** lists the areas in turns under **Turns**, and **Area details** say the turns of
  the selected area. On a phone the bed's screen says both, with the ↻ before the name on the
  area's folded line, and **View bed map** draws them.
- For each area, the draft that counts is the open one changed last that holds the area, or else
  the closed one changed last. So an area whose turns were ended in an open draft has none,
  whatever an older closed draft says, and a garden without drafts has no turns. The database
  answers them (`load_garden_turns`, see [database.md](database.md)).
- They are read again once a draft is saved, closed, reopened or deleted, while Actual state is
  on screen; the turns read last stay drawn meanwhile. A read that fails draws none, quietly.
- Every day shown is drawn with them, a past one and a planned arrangement too, and so is the
  read-only preview of the calendar. They are the turns the drafts hold now: a past day does not
  show the turns of its time.
- The numbers are those of the area's whole layout, as the turns are shared out before anything
  is planted. A draft numbers only the plants that stand, so after a harvest the two can differ.
- They are only drawn. A correction, a new draft from the day shown, a plant outcome and added
  work start from the record as it was saved, and send no turns
  (`src/features/records/hooks/useDrawnInTurns.ts`).

## Drafts: design and schedule

Switch to **Drafts**, select a named draft, then choose **Go to draft**. The
Created by filter starts with your drafts and preselects the most recently
created one. The list shows the newest first, each with its creator
and creation date. You can
filter by another creator or show everyone. Each creator shows by their account
email, from `list_garden_draft_creators`, which answers only for members of the
garden and lists only its current members: a draft by someone who has left shows
**Former member**. Authorship is the creator ID stored on the draft, so the
list of drafts still groups a creator's drafts by that ID when their label is
unavailable; when the labels request fails, the list of drafts says the names could not
be loaded. Click the active draft name to reopen the list of drafts for switching drafts, creating, duplicating, renaming, deleting,
recording without scheduling, and following related activities. Returning to Drafts from Actual state opens the list of drafts. Choosing the same draft restores its mounted editor, retaining selection, incomplete fields and Undo/Redo. Hidden
editors do not respond to editing shortcuts.

Select **Plan draft** in the garden or bed editor header to open the planning
page. From a bed, new activities default to that bed. Scheduling or leaving
the planner returns you to the draft you opened it from.

What was recorded is read in **Actual state**: on the drawing, in its Summary
and in the Calendar. What grew on a piece of ground in earlier years is said by
**Advice** while a draft is open ([Suggestions](suggestions.md)). Use
**Actual state → Calendar** to browse records by date or inspect an activity's
frozen arrangement. Within a day the calendar lists what was
recorded first, in the order it was recorded, then the work that has no record
(planned, cancelled, or completed without changing the garden), in the order it
was scheduled.

Use **Actual state / Drafts** in the bed header to switch between the recorded
bed and its draft. If you haven't opened a matching draft yet, choose one from
the list of drafts to open its version of the bed.

New draft starts from today's latest completed state, or an empty layout with
the garden's initial dimensions when no history exists. **New draft from this
version** explicitly copies the historical or planned arrangement shown.
**Duplicate draft** copies the active saved draft. Copies retain canonical
bed/crop IDs, measurements, planting patterns, catalogue snapshots, mulch and seedbed sowings.
Valid draft changes autosave quietly to `garden_drafts` through
`save_garden_draft`. The `gardens` row stores no layout.

### Later drafts follow

A change to the areas of a draft reaches the open drafts created after it, by itself, in the same
save (`private.follow_in_later_drafts`, in the `later_drafts` migration). Copies keep the ids of
beds and areas, so the same area is known in both.

- An area that is still the same in the later draft takes the change: measures, position, crop,
  distances, mulch and turns. One that was changed there stays as it is.
- Turns are compared apart from the rest of the area. A draft made from the recorded garden has
  none, as a record holds no turns, and its areas still follow.
- A new area appears if its place is free. An area removed goes if it was still the same.
- An area without room leaves the later draft as it is. That draft names it in one quiet line
  above the drawing (`garden_drafts.missed_areas`), until the draft is saved. The next change of
  the earlier draft tries it again.
- Nothing goes to an earlier draft, to a closed one or to one recorded as a whole. Beds are not
  followed: a bed added, moved, resized or renamed changes only its own draft.
- Work already scheduled from the later draft keeps its frozen changes. **Plan draft** shows the
  difference for review.

The later draft gets a new version, as after any save, so an editor open on the old one is told
that the draft changed. The app reads the list of drafts again after such a save.

### Open drafts follow the garden

A draft is the garden as recorded plus what the draft changes. So when the recorded garden
changes, every open draft takes the change where it was still as the garden was, and keeps what
it had made different (`private.follow_recorded`, in the `later_drafts` migration). It happens in
the same save as the record: work done or undone, a harvest, a planting divided into turns, a
record corrected or deleted, a draft recorded whole.

- **Plants** follow place by place in an area with the same planting (crop, rows and size), also
  when the draft changed its mulch or its turns. A place a harvest frees is empty in the draft,
  and its plant comes back when the record is deleted. So a final harvest proposes no work: Plan
  draft has nothing for an empty place until the draft
  [plants it again](areas.md#planting-empty-places-again).
- **Areas, crops, mulch, beds, composters and the size of the garden** follow where the draft
  still had them as the garden had: what is new appears, what went goes, what changed changes.
- What finds no room leaves the draft as it is. One quiet line above the drawing names it, an
  area, a bed, a composter or the size of the garden, until the draft is saved (`missed_areas`,
  with `recorded: true`).
- The seedbed of the draft keeps the links to the crops it still has. A crop that left with the
  garden and comes back, after an undo, comes back without its link.
- The draft the work comes from does not follow: it has the change already, and proposes the
  work again once it is undone. The drafts made before it follow in full. Those made after it
  follow that draft ([Later drafts follow](#later-drafts-follow)), so from the garden they take
  the plants alone: a later draft that clears what the earlier one plants stays cleared.
- A harvest is no draft's work, so every open draft follows it in full, and so they do a
  corrected record, but for the draft it came from. A record deleted on its own leaves the plan
  of its draft.
- A closed draft, and one recorded as a whole, stay as they are.

The draft gets a new version, and the work planned or recorded from it goes with it to that
version. The app reads the list of drafts again after every recording; when the list shows the
open draft at a later version than its editor last saved, the draft is read again and opened in
its place, on the bed that was open (`garden-workspace/hooks/useOpenDraftFollows.ts`). A bed that
shows a plan the draft has not taken stays as it is, and its save says the draft changed.

**Plan draft** compares the saved draft revision with the recorded garden and
opens a review of suggested work. Give each activity an independent date and
add manual work where needed. Activities can target the garden, a bed, or a
single area. **Schedule activities** freezes the reviewed revision and the
change each activity will apply. Until then, **Save draft changes** saves the
unscheduled work review with the draft. Later edits of the draft
leave scheduled snapshots intact; deleting it asks whether its planned work goes too
([Delete planned work](activities.md#delete-planned-work)). See [What Myco calculates and saves](data-lifecycle.md).

Use **Close draft** in the list of drafts once something from the draft is
recorded, through an activity scheduled from it or with **Record this draft
without scheduling**, and none of its activities is still planned. **Plan draft**
has the same button, enabled once all the work it lists is completed. Use **Closed drafts → Reopen draft** to resume
work. The list of drafts also links to the draft's scheduled and recorded activities.

Actual state/Drafts browsing preserves invalid and unapplied fields. Changing draft or
garden, creating a copy, planning, entering correction and leaving the workspace
resolve pending fields/saves first. Sign-out and browser unload protect incomplete
fields, failed saves and local corrections. Only errors and invalid-field feedback
are displayed during normal persistence.

## Implement and record

Work that leaves the garden as it is needs no draft: see
[Add work without a draft](activities.md#add-work-without-a-draft).

Select the activity in Calendar and choose **Record done**. Review the
actual completion date and notes, then confirm. The date is today or earlier,
as it is for corrections, seedbed losses, plant outcomes and notes: only work
already done is recorded. The database refuses a later date in every one of
these, working out today in the browser's time zone, which each request sends.
Planting, mulching and layout
work each apply their own change. Seedbed entries use recorded quantities.
Care and general harvest are logged in Calendar. For a picking, final harvest
or loss at specific positions, use the
[plant outcome controls](activities.md#record-pickings-harvests-and-plant-losses).

Use **Record this draft without scheduling** in the list of drafts to record the
saved draft as a whole garden or a selected bed. Choose today or an earlier
date; the database enforces the same limit. The record keeps source draft provenance. Whole-garden
recording empties the planner's saved rows for that draft.

## Seedbed

In **Plan draft**, choose **Transplant** for the row area and allocate home-grown
seedlings to a date. Choose **Plan sowing** if you still need to sow them.
Set the sowing date in the crop’s **Seedbed sowing** card. The same card can hold
several dates. To share a batch across transplant dates, choose **Use existing
sowing** on each transplant date. The **Seedbed planning** grid uses one square
per seed. When the catalogue has a seedbed survival estimate, the planner can
suggest sowing extra seeds to cover expected losses. Review the estimate and
the actual seedlings available before transplanting.

Use **Add manual sowing** to plan seeds for a crop without a destination. Open
**Suggestions** for regional seedbed-sowing advice. Seeds for a transplant are
planned from its card, not here.

Draft seedbed edits save the area links and manual sowing counts with the named
draft and use the garden's sharing permissions. An area link marks a crop as
transplanted, as every crop added to a row area is until it is switched to direct sowing, in Plan
draft or [in the bed editor](areas.md#transplant-or-direct-sowing), and as a
crop [planted again at an empty place](areas.md#planting-empty-places-again) is; the seeds
for it are planned with the transplant. Every link is
saved with `transplantOnly: true`, and with `sowingManagedInPlanner: true` when
the planner also schedules the sowing; the app and the database refuse any other
value. A seedbed crop is checked as in a plant snapshot: its name and ids stop at
128 characters and its cultivar's name at 100. Removing a bed, an area or a
crop from the draft drops the links to it, also when Undo of a planned activity
removes them; the database refuses a draft with a link to a crop that is no
longer in that row area. Regional sowing suggestions are calculated for the
selected date. The Actual state balance is calculated from its recorded events.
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
The recorded ledger is the `garden_seedbed_events` table, described in
[Database](database.md#planning-and-history).

## Rename a bed

Select a bed on today's **Actual state** and choose **Rename bed** in its
summary. On a phone, open the bed from Recap. In a draft, select the bed on the
garden map and choose **Rename bed** beside it. A bed's name is a label, so a new
one is no work: it makes no activity and no record, and there is nothing to
confirm or date. Earlier days, frozen plans and corrections offer no renaming.

A bed that only the draft has takes the name in that draft, as any other change
that Undo takes back. A recorded bed takes it everywhere, from either place; if
the draft called it something else, the draft takes the new name too. The **Name**
field in the bed's **Settings** does the same: a new size saved with it stays a
change of the draft, and is kept if the name cannot be saved.

Which beds are recorded is read from the recorded garden. Until the workspace
has read it, the draft's editor cannot tell where a new name goes: **Rename
bed** is off, and the **Name** field of the settings is off. Both say why, that
the recorded garden is still loading or that it could not be loaded: the tool
under its name in its tooltip, and the field in a line under it
(`DraftBedNames` in `garden/types/bedNames.ts`, from the workspace's
`utils/draftScreens.ts`; a tool beside a drawing takes the words as `reason`,
`canvas/components/CanvasControl.tsx`). The size is still saved, with the name the bed has. A
failed read, of the garden's work or of its latest record, is also said by the
workspace's own message above the draft, which offers **Reload**; on a phone
the recap says it, with **Try again**. In Actual state, a day whose record
could not be read says so where the garden would be drawn, with **Reload**,
and never that no garden was recorded by that date.

The new name is written wherever the bed still has the old one: on every
recorded day, in the drafts (open or closed), in planned and completed work, and
in the seedbed's history. Planned work on the bed can still be recorded, and no
draft proposes the change as work. A draft, or an earlier day, that calls the
bed something else keeps its own name for it. To take a new name back, rename the bed again;
no recovery copy is kept.

An editor open on a draft in the same window saves first, then takes the new
name in place: its selection, unfinished fields and Undo steps stay, and Undo
does not bring the old name back. If that save fails, the bed is not renamed.
An editor open elsewhere meets a newer version at its next save
and offers to reload. The server checks the record the person was looking at, so
if someone else has changed the garden the dialog offers **Reload**. The database
function is `rename_garden_bed`. It writes only the rows that hold the old name,
and the checks of a stored layout pass a scene that differs from the one before
by the names of its beds alone (`private.only_bed_names_differ`), so a layout
stored under an earlier, looser check can still take a name.

## Correct and delete history

Choose **Correct record** on **Actual state** to start a correction on **Drafts**, headed **Correcting record** and the date.
The calendar stays on **Actual state** and the ordinary draft remains mounted underneath.
The shared header labels correction mode; Save and Cancel sit in the bottom
actions, with Reload available through More.
Corrections are local until **Save correction** reviews and updates the selected
record. **Cancel correction**, leaving correction mode or reloading after a
conflict asks before discarding local work. Bed-scoped corrections protect other
beds. Saving returns to read-only inspection.

The server checks the record's version and keeps the previous version as a
recovery copy in `garden_record_revisions`. Unlike a bed's new name, corrections never propagate into
later records, drafts or frozen plans. **Delete history record** confirms and
soft-deletes only that record (one someone deleted first stays deleted, and the
request succeeds). It is for records made without an activity, such as a draft recorded whole or a
harvest. A record made by an activity has [**Undo activity**](activities.md#undo-an-activity) in its
place, because the record deleted alone would leave the work in every later one. The recovery
copies are a write-only log: no one reads them in the app, members have no
access to them, and a restore is done by hand by the deployment owner. **Delete draft** removes the
draft and, unless its box is cleared, the activities still planned from it
([Delete planned work](activities.md#delete-planned-work)). What is recorded stays.

Failed writes retain fields and reuse request identities on retry. Concurrent
changes require an explicit reload/review rather than overwriting another editor.
Close a failed activity form and refresh the version shown before reviewing
a changed activity again. Refresh failure after a committed action does not repeat it.

## Editor state and panels

Drafts and read-only previews use independent canvas state. Switching away
ends resize mode while preserving pending fields. Summary, Advice, Calendar,
Garden settings and Add bed use the workspace sidebar where applicable.
Select the toolbar button again or choose **Close** to close the panel. Every way
out of a panel with something typed in it that would be lost asks first: save it,
discard it or stay. The focus goes back to the button that opened the panel.
**More** opens as a dialog. Preserved editors use distinct panel, field, help
and focus-target IDs, including while a correction opens a second editor.

In Drafts, **Garden settings → Garden size** changes the current draft's
dimensions. The same menu provides garden name, location and sharing. Manage
draft names in the list of drafts.
