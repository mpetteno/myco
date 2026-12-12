# Planning and recording work

Use **Drafts** to edit named garden arrangements and **Actual state** to inspect
recorded layouts and scheduled activities. Actual state opens on Today with the latest completed
state. Drafts autosave valid changes quietly; errors and invalid-field feedback
retain recovery controls. Page switching preserves the active draft, unapplied
fields and Undo. See [Garden and Drafts](history.md) for history and storage.

Opening **Plan draft** or **Advice → Upcoming work** requests a review of the
saved draft and computes suggestions. The review creates no tasks. Saving the
unscheduled review uses this browser. Scheduling writes activities to the shared
calendar. Recording writes completed work and any dated changes. See
[What Myco calculates and saves](data-lifecycle.md).

## Schedule a draft

Choose a named draft and select **Plan draft** in the header. The planner compares
the saved draft with today's recorded garden and suggests layout, planting,
mulch, and seedbed work. Choose a separate date for each activity. Review its
instructions, remove work you want to defer, or add an activity manually for
the whole garden, a bed, or an area. **Save draft changes** keeps your unscheduled
dates, notes, and manual activities in this browser and applies confirmed editor
removals to the saved draft. **Save and leave** does the same. Use **Schedule
activities** when you are ready to add those activities to the calendar.

Already scheduled work appears in Plan when reopened. **Unplan** takes an
activity off the calendar and returns it to the editable list with its previous
date, title, notes, and checklist saved in this browser. The draft's layout and
seedbed edits stay in place, and linked work remains scheduled independently.
Select **Schedule activities** when you're ready to put the activity back on the
calendar. Recording the whole draft makes that draft version read-only in Plan.
Editing the layout creates a new draft version that you can plan again.

Select an activity in the Actual state calendar, or follow its link from the
draft picker, to inspect the frozen arrangement and activity scope. **Edit
planned activity** changes the date, title, notes, or checklist. **Cancel
planned activity** leaves a cancelled entry on its scheduled date. To change
what a scheduled draft activity applies, use **Unplan** in the draft's Plan.

## Green manure

On a green manure sowing row in **Plan draft**, choose **Autumn green manure**
or **Spring green manure** to schedule sowing and cutting together. The planner
uses the area's mixture and sowing density for the seed amounts. Autumn plans
suggest checking the plants in April–May. Spring plans suggest checking six to
nine weeks after sowing for fast-growing mixtures. Use the seed packet and the
plants' growth stage to choose a cutting date. The calendar keeps your selected
date when the check window is updated using the recorded sowing date.

Use **Record done** on the cutting activity once the cover crop has stopped
growing and the cuttings are on the soil surface. It ends the live planting and
adds a **Green manure cuttings** mulch layer to the same area in actual history.
Use **Unplan** on the cutting activity before removing its pending sowing.

## Work instructions and completion

New plans generate editable recaps and checklists from the reviewed draft.
Planting uses saved counts, components and broadcast quantities; mulch uses saved
layers. Care and harvest instructions ask the user to assess what is needed.
Changing scope retains manual instructions; Generate explicitly replaces them
from the reviewed draft. Generated instructions become part of the task when
you schedule. Edits to an existing task save with that task. Generated sentences
currently use English. The calendar, activity forms and checklist controls
support Italian.

Checking instructions records progress without completing the activity. After
implementing a scheduled arrangement, select it in Calendar and choose **Record done**.
Review the actual completion date and notes and explicitly confirm. The task's
title and checked state are retained. Completion uses the frozen snapshot,
independently of further source-draft edits. The named draft remains available.

After recording the last pending activity, open the draft picker and select
**Close draft**. A draft can be closed once it has completed work and no pending
scheduled activities. Closed drafts are kept under **Closed drafts**. Select
**Reopen draft** to return one to the active list and resume editing or planning.
The calendar keeps the draft's completed work.

Completion applies the scheduled change only. A layout activity can prepare
a bare area, planting adds the crop, and mulch applies its own layers. Care
and harvest record the work without changing the layout. Seedbed sowing and
transplanting use recorded quantities. If prerequisites are missing or the
result would be invalid, the activity stays pending. A layout-changing
completion also stays pending if its actual date precedes a later recorded
garden snapshot.

Existing whole-garden and bed activities retain their original completion
behavior. Older metadata-only tasks can be attached to a saved draft using
**Attach draft to activity**. **Record this draft without scheduling** remains
available in the draft picker.

## Inspect and edit

Open **Calendar** from the bottom toolbar in **Actual state**. It sits beside
the drawing on desktop and below it on phones. In a bed, Calendar shows that
bed’s activities and whole-garden work. **Open full calendar** provides Work and
Seasonal guidance. In **Drafts**, open **History** for recorded crops, mulch,
and completed work while keeping the draft drawing editable.

**Show month grid** reveals the month picker. The activities list follows the selected date, and its filters apply to the list and the month markers. Select a planned
activity to see its frozen arrangement. Today shows the actual state as of
today. Linked completions appear once and overdue status follows the local date.

The inspection canvases allow bed/area selection, focus, pan/zoom, mulch and
summaries, with no layout mutations. **Correct record** opens the Drafts editor in
explicit correction mode. Save correction changes only that record; Cancel
requires confirmation for local changes. Later records and drafts stay unchanged.

On Drafts, select an area and **Focus area**, or double-click it on desktop, to
zoom within the bed. Wheel/pinch zoom follows the pointer/fingers; Pan moves the
view; Fit bed restores it. Camera changes create no saves or Undo entries.
The bed editor opens its controls on the right by default on desktop. On phones,
panels open below the drawing. **Hide controls** closes the panel and keeps
unapplied bed fields. Garden settings and Add bed use the sidebar, and **More**
opens as a dialog. Advice
keeps suggestions separate from editable areas and bed settings. The 5 cm grid,
measurements, clearances, patterns and mulch remain unchanged. Localized display
text never rewrites canonical catalogue snapshots.

## Preparation, maintenance and harvest

Bed and area plans can include ground preparation, planting removal and product
applications. The planner distinguishes layout-changing work from product,
care and harvest records. Date suggestions use the relevant planting or removal
activity where a preparation or maintenance rule has a timing relationship.
Review the scope, product, dose and timing before scheduling. Preparation that
changes the layout uses the frozen area change reviewed in Plan. The catalogue
provides [product and preparation references](catalogues.md#products-and-preparation).

The full Work calendar also shows harvest guidance derived from recorded crops,
their catalogue windows and the applicable recorded layout. Check plants in the
garden before harvesting. **Seasonal guidance** shows recurring windows from the
catalogue. Both views calculate guidance when opened. To put work on the calendar,
save an activity. To log the harvest as done, explicitly record it.

## Calendar sync

The garden owner can open the full **Calendar → Work → Calendar sync** and
choose which activity types and statuses to include. **Enable sync** saves
the subscription and shows a link to add in Google Calendar or Apple Calendar.
Use **Save sync settings** to change what an existing subscription includes.

Myco generates the read-only feed from saved activities when the calendar
service requests it. Changes made in Myco appear after that service refreshes
the subscription. Anyone with the link can see the included activity titles
and dates. **Reset link** replaces the URL, and **Disable sync** revokes it.
Calendar apps may retain events they already downloaded. See
[deployment](deployment.md#deploy-calendar-sync) for backend setup.

## Storage and prerequisites

Use the full [migration chain](deployment.md#apply-the-sql-schema). Migration 046
introduces independently dated and scoped draft activities, 049 adds unplanning,
050 adds paired green manure work, and 055–060 extend ground work and related
preparation. Draft editing, work review and recording have separate write paths.
See [architecture](architecture.md#persistence-and-state-ownership) for the
repositories and authority of each record.
