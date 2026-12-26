# Planning and recording work

Use **Drafts** to edit named garden arrangements and **Actual state** to inspect
recorded layouts and scheduled activities. Actual state opens on Today with the latest completed
state. Drafts autosave valid changes quietly; errors and invalid-field feedback
retain recovery controls. Page switching preserves the active draft, unapplied
fields and Undo. See [Actual state and Drafts](actual-state.md) for history and storage.

Opening **Plan draft** requests a review of the saved draft and computes
suggestions; **Advice → Upcoming work** shows the review it read last for the
same draft, version, day and history when that is under a minute old, and
requests one otherwise. The review creates no activities. Saving the
unscheduled review stores it with the draft, for every member of the garden.
Scheduling writes activities to the shared calendar. Recording writes completed work and any dated changes. See
[What Myco calculates and saves](data-lifecycle.md).

## Schedule a draft

Choose a named draft and select **Plan draft** in the header. The planner compares
the saved draft with today's recorded garden and suggests layout, planting,
mulch, and seedbed work. The draft calendar sits beside the bed groups on desktop
and above them on phones. It shows chosen, suggested, scheduled, and recorded dates
and lists work with no date under **Undated**. The month grid uses short activity
names or counts on narrow screens. Select a day for full details. A bed's
header shows how much work still needs planning. **All planned** means every
activity is scheduled or completed. **All completed** means all were recorded.

**Use suggested dates** above the list gives every activity without a date the day
suggested for it, those timed from another activity's day too, such as the
preparation of a bed. The dates you chose stay, a transplant with no plants
chosen gets none, and **Undo** takes away the dates it added that you did not
change since, until the plan is saved or one of its activities is scheduled. Two
activities of one card do not get the same day (`suggestedDates.ts`).

Choose a date and use **Schedule** to save one activity, or **Schedule activities**
to save the draft’s activities together. **Record done** confirms one finished
activity directly from the draft, including any actual seedbed quantities. Review
its instructions, remove work you want to defer, or add an activity for the whole
garden, a bed, or an area. **Save draft changes** and **Save and leave** save
unscheduled dates, notes, and manual activities with the draft, so every member of
the garden sees them on any device, and apply confirmed editor removals to the
saved draft. If another member saved the plan since you opened it, saving says so
and offers **Reload plan**, which shows their changes and keeps what you typed.

Open an activity card to see its dates and controls. For a row-area transplant,
open the crop’s card, choose a day on its calendar, and select positions on the
map. **Select a range** changes every plant from the first you press to the last,
as a Shift-click does. The Tab key stops once at the plants and the arrow keys
move between them. The map keeps the rows and the order of the plants, not the
distances, so that every plant can be pressed with a finger. Enter the
home-grown count and the app shows how many are purchased.
Schedule the date or select another day in the same card. You can return later
to schedule the remaining positions or edit a scheduled batch in place. A
transplant always goes in by positions: when the rows of its area cannot be laid
out, Plan asks you to fix the area with **Edit bed** first.

Each home-grown transplant date shows its own suggested sowing date. Use **Plan
sowing** to add a batch in the crop’s **Seedbed sowing** card. Choose its date
on the shared calendar or link an existing sowing that will supply this
transplant. **Seedbed planning** in **Plan draft** manages extra seeds and sowings
without a destination.
In **Record done**, confirm the positions actually transplanted and the actual
home-grown count. Missed positions become available again. **Actual state** shows
the confirmed plants, and the seedbed balance reflects home-grown seedlings only.

Already scheduled work appears in Plan when reopened. **Move back to draft** takes an
activity off the calendar and returns it to the editable list with its previous
date, title, notes, and checklist saved with the draft. The draft's layout and
seedbed edits stay in place, and linked work remains scheduled independently.
It works on every card while seedbed changes are unsaved, and waits while a
removal from the draft is unsaved.
Select **Schedule activities** when you're ready to put the activity back on the
calendar. **Remove from draft** is for work that is not scheduled: saving it also
removes the beds and areas that work would add. On a transplant it takes that crop
out of the draft area with its seedbed link, and an area left with no crop or mulch
is removed. Work of a bed that is gone is
listed under the bed's name, or under **Removed bed**.

When the calendar refuses one of the activities, Plan names it and opens it. When
someone else changed the plan or its garden since you opened it, **Reload plan**
reads it again and puts back what you typed. An activity that they scheduled or
removed is not brought back, even if you were changing it. Removals, seedbed
choices and changes to scheduled transplants that you did not save are undone. A
sowing refused for that reason offers **Reload plan** in its own dialog, which
opens again with the number you typed.

Recording the whole draft makes that draft version read-only in Plan.
Editing the layout creates a new draft version that you can plan again.

Select an activity in the Actual state calendar, or follow its link from the
list of drafts, to inspect the frozen arrangement and activity scope. **Edit
planned activity** changes the date, title, recap, notes or checklist. **Cancel
planned activity** leaves a cancelled entry on its scheduled date; the full
calendar lists it once the status **Cancelled** is chosen. To change
what a scheduled draft activity applies, use **Move back to draft** in the draft's
Plan.

## Green manure

On a green manure sowing row in **Plan draft**, choose **Autumn green manure**
or **Spring green manure** to add a separate cutting activity. Choose its date
and schedule it after scheduling or recording the sowing. **Schedule activities**
can schedule both together. **Sowing only** plans no cut. A sowing date is
suggested from September to November for autumn and from March to May for spring. The planner
uses the area's mixture and sowing density for the seed amounts. Autumn plans
suggest checking the plants in April–May. Spring plans suggest checking six to
nine weeks after sowing for fast-growing mixtures. Use the seed packet and the
plants' growth stage to choose a cutting date. The calendar keeps your selected
date when the check window is updated using the recorded sowing date.

Use **Record done** on the cutting activity once the cover crop has stopped
growing and the cuttings are on the soil surface. It ends the live planting and
adds a **Green manure cuttings** mulch layer to the same area in actual history.
The catalogue must contain a mulch material whose `role` is
`green_manure_cuttings`; otherwise scheduling the cut reports that the cuttings
material is unavailable.
Use **Move back to draft** on the cutting activity before removing its pending sowing.

The cut is recorded only after its sowing, on that day or later, while the area
still holds the mixture as sown and has room for one more mulch layer (eight at
most). A planned sowing with a cut cannot be cancelled or moved past the cut, and
a cut cannot be moved before its sowing. After a cancelled cut, **Plan the cut
again** adds a new one.

## Work instructions and completion

A plan generates editable recaps and checklists from the reviewed draft.
Planting uses saved counts, components and broadcast quantities. Mulch uses
saved layers. Care and harvest instructions ask you to assess what is needed.
Changing scope retains manual instructions. **Generate from saved plan** regenerates the work
from the reviewed draft. Newly generated work uses the active interface
language and available catalogue translations. Scheduling saves the reviewed
text with the activity. Saved instructions can be edited with **Edit planned
activity**.

Checking instructions records progress without completing the activity. After
implementing a scheduled arrangement, select it in Calendar and choose **Record done**.
Review the actual completion date and notes and explicitly confirm. The activity's
title and checked state are retained. Completion uses the frozen snapshot,
independently of further source-draft edits. The named draft remains available.

After recording the last pending activity, open the list of drafts and select
**Close draft**. A draft can be closed once something from it is recorded, by
completing an activity scheduled from it or with **Record this draft without
scheduling**, and no activity from it is still planned. Closed drafts are kept
under **Closed drafts**. Select
**Reopen draft** to return one to the active list and resume editing or planning.
The calendar keeps the draft's completed work.

Completion applies the scheduled change only. A layout activity can prepare
a bare area, planting adds the crop, and mulch applies its own layers. Care
and harvest record the work without changing the layout. Seedbed sowing uses
the recorded quantity, and transplanting uses confirmed positions. If prerequisites are missing or the
result would be invalid, the activity stays pending. A completion that changes
the garden (layout, planting, mulch, a transplant or a green manure cut) also
stays pending if its date is before the latest record.

**Record this draft without scheduling** is available in the list of drafts.

## Inspect and edit

Open **Calendar** from the bottom toolbar in **Actual state**. It sits beside
the drawing on desktop and below it on phones. In a bed, Calendar shows that
bed’s activities and whole-garden work. **Open full calendar** provides Activities and
Seasonal guidance. In **Drafts**, open **History** for recorded crops, mulch,
and completed work while keeping the draft drawing editable.

The calendar's activity list follows the selected date, and its filters apply to the list
and month markers. Select a planned activity to see its frozen arrangement.
**Today** returns to the current recorded state. Linked completions appear
once and overdue status follows the local date.

Open **Activities** in the full calendar for an agenda that starts with the current
garden. Use **Gardens** to include selected or all accessible gardens, then
filter by bed, status or activity type. The list shows the newest dates first.
Use **All dates**, **Whole month** or a day on the grid to change the date
range. The calendar keeps what it shows while it reads again; **Refresh
calendar** reads every covered garden's work again and says so when it
fails, and a chosen garden that is no longer available says so too. Use the activity's controls to inspect, edit, cancel or complete it.
**Record done** on the card of work that is due or overdue opens the confirmation
over the calendar.

Use **Plan activity** to open the draft planner for the selected date. If
there is no open draft, choose one first. In the planner, **Add activity**
lets you enter an activity with its own scope, title, notes and checklist
alongside the proposed layout work.
On phones, **Filters** and **Tools** group the full calendar's controls,
and the garden's [Activities tab](actual-state.md#phone-workspace) provides a
shorter agenda for the current garden. On a computer, **Menu** → **Today's work**
is that shorter agenda: inside a garden it lists the garden's overdue work and the
work planned for today, and an activity chosen there opens over the full calendar,
after the steps the menu's **Calendar** takes (the open draft saved, a dialog
closed, a correction ended). Looking at the list moves nothing. Every filter sheet on a phone (the
full calendar's, Actual state's agenda's, the notes') works one way: it opens
on the filters in use, its changes wait until **Apply filters**, **Clear filters** empties
the sheet alone, and closing it keeps the filters as they were.

The canvases of Actual state allow bed/area selection, focus, pan/zoom, mulch and
summaries. Today's bed map also lets you record plant outcomes. **Correct record** opens the Drafts editor in
explicit correction mode. **Save correction** changes only that record; **Cancel correction**
requires confirmation for local changes. Later records and drafts stay unchanged.

On Drafts, select an area and **Focus area**, or double-click it on desktop, to
zoom within the bed. Scrolling moves the view; a pinch, or the wheel with Ctrl or Cmd,
zooms at the fingers or the pointer; Pan view drags the view; Fit bed restores it. Camera changes create no saves or Undo entries.
The bed editor opens its controls on the right by default on desktop. On phones,
they are pages over the drawing. **Close**, or the phone's Back, asks first when bed fields are
not applied; on desktop, pressing the panel's own button again hides it and keeps them.
Garden settings and Add bed use the sidebar, and **More**
opens as a dialog. Advice
keeps suggestions separate from editable areas and bed settings. The 5 cm grid,
measurements, clearances, patterns and mulch remain unchanged. Localized display
text never rewrites canonical catalogue snapshots.

## Preparation, maintenance and harvest

The ground is prepared by the layout work that creates a bed or changes an
area: a plan schedules no separate ground preparation or product application.
Record those as care or other work. The planner distinguishes layout-changing
work from care and harvest records. Date suggestions use the relevant planting
or removal activity where a preparation or maintenance rule has a timing
relationship. In Plan draft, layout work suggests a date 10–15 days before the
earliest transplant batch with plants assigned in the areas it changes, or
before the earliest chosen direct-sowing date when there is no transplant.
Open the layout work to see the suggestion and choose the date to put on the
draft calendar.

Layout work can suggest one soil amendment using catalogue crop guidance,
the planned footprint and recorded history. Direct sowings and upcoming
transplants are included, even before a transplant date is chosen. The
planner can suggest an amendment for the full bed or a specific area and
estimates a quantity from the category rate and surface area. Review the
quantity before adding the editable work item. You can also choose a
category, optionally name a product, and enter an amount manually. These
entries are saved in the activity checklist.

Review the scope, product, dose and timing before scheduling. Layout work uses
the frozen area change reviewed in Plan. The catalogue
provides [product and preparation references](catalogues.md#products-and-preparation).

**In harvest season**, in the full activities calendar and in the Calendar panel
of Actual state, uses the applicable recorded
layout and regional catalogue windows. It includes matching crops and living
mulch and lists their beds. Future dates use the latest recorded layout
available as of today. Check plants in the garden before harvesting.
**Seasonal guidance** shows recurring catalogue windows. Both views
calculate guidance when opened. Save an activity to schedule work.

## Record pickings, harvests and plant losses

Open today's **Actual state**, select a bed and choose **Inspect bed**. On a
phone, open the bed from **Recap**, then choose **View bed map**. Use **Select
plants** and choose a planted row area. Select occupied positions on the map,
or use **Select all**, the crop selectors or **Select by row**. On a phone held
upright these buttons are under the map; elsewhere they are beside it.

| Action | What it records |
| --- | --- |
| **Record picking** | A picking from the chosen plants. Their positions stay occupied for future pickings. |
| **Mark harvested** | A final harvest that clears the selected positions. |
| **Mark dead** | A plant loss that clears the selected positions. |

Choose today or an earlier occurrence date and optionally add a comment.
Pickings and final harvests accept an optional weight in whole grams for each
selected crop or cultivar. A single batch can cover multiple crops in the same
row area. The activity uses your occurrence date. Position removals apply to
the current recorded layout and preserve earlier layouts. The record is saved on
the occurrence date, or on the day of the latest record when that is later, so
work of the days after it can still be recorded. To enter a past season, record
its work from the oldest to the newest. If the current
layout changed, reload plant positions and review the selection before saving.

Open the completed entry in **Activities** or **Calendar** for its details.
**Plant statistics** in garden and bed summaries and area details show recorded
transplants, harvests, losses, picking records and weights overall and by crop.
Garden totals also include seeds sown in the seedbed. Picking counts measure
recorded batches, and final harvest and loss counts measure plants.

## Photos

Work can have up to three photos. Take them or choose them, several at once too, in
the form that records the work:
**Record done**, a picking, a harvest or a plant loss, a seedbed loss or
discard, and **Record this draft without scheduling**. To add them later, use
**Add photo** on the entry in the Calendar panel of Actual state or in
**Activities**, and on phones also in the details of completed work;
**Edit photos** adds others or takes them away. Everyone who can open the garden
sees the photos and may change them. Work still planned, and cancelled work, takes
none.

The photos are of the activity when there is one, so they stay when that
activity's record is deleted. Otherwise, as for a harvest, they are of the record
and go with it. A change of the photos gives the work no new version. When
someone else changed them since you opened the form, saving says so and
overwrites nothing.

A photo is prepared and kept as a [note's](saved-gardens.md#garden-notes) is. Photos
are uploaded first, and the request that records the work names them in their order: all is
saved together or not at all, so work is never recorded without a photo that
was sent with it. `save_garden_work_photos` changes the photos of work recorded earlier.
A garden's file [carries the photos](saved-gardens.md#moving-a-garden) too.

## Calendar sync

The garden owner can open the full **Calendar → Activities → Calendar sync** and
choose which activity types and statuses to include: planned, completed or
both. Cancelled work is never in the feed, and a new subscription starts with
planned work of every type. On phones, open
**Tools** in Activities to reach **Calendar sync**. **Enable sync** saves
the subscription and shows a link to add in Google Calendar or Apple Calendar.
Use **Save sync settings** to change what an existing subscription includes.

Myco generates the read-only feed from saved activities when the calendar
service requests it, each as an all-day event. Changes made in Myco appear after that service refreshes
the subscription. Anyone with the link can see the garden's name, and the
titles and dates of what the subscription includes: activities, and completed
records that no activity planned. **Reset link** replaces the URL, and **Disable sync** revokes it.
Calendar apps may retain events they already downloaded. See
[deployment](deployment.md#calendar-sync) for backend setup.

A failed request says what went wrong and offers **Reload sync settings**,
which holds the sheet until the feed is read again. A save or **Disable sync**
made after the feed changed is refused: another device reset the link, or an
earlier press went through and its answer was lost. The sheet reads the feed
again, drops filters that were not saved, and then says the feed changed after
it was loaded; when that read fails, it says why instead. A garden deleted
meanwhile reads as no longer available, and a lost connection says to check
it. The feed is read again when the window gets its focus back, as the
garden's other data is; that read fails quietly once the sheet has loaded.

## Storage

Planned activities are rows of `garden_activities`, and completed work is
stored as records in `garden_records`.
[Database](database.md#planning-and-history) describes both tables and the
functions that write them. Draft editing, work review and recording have
separate write paths.
See [architecture](architecture.md#persistence-and-state-ownership) for the
repositories and authority of each record.
