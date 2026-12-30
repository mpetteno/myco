# Planning and recording work

Use **Drafts** to edit named garden arrangements and **Actual state** to inspect
recorded layouts and scheduled activities. Actual state opens on Today with the latest completed
state. Drafts autosave valid changes quietly; errors and invalid-field feedback
retain recovery controls. Page switching preserves the active draft, unapplied
fields and Undo. See [Actual state and Drafts](actual-state.md) for history and storage.

Opening **Plan draft** requests a review of the saved draft and computes
suggestions. The review creates no activities. Saving the
unscheduled review stores it with the draft, for every member of the garden.
Scheduling writes activities to the shared calendar. Recording writes completed work and any dated changes. See
[What Myco calculates and saves](data-lifecycle.md).

## Schedule a draft

Choose a named draft and select **Plan draft** in the header. The planner compares
the saved draft with today's recorded garden and suggests layout, planting,
mulch, and seedbed work. The draft calendar sits beside the bed groups on desktop
and above them on phones. It shows chosen, suggested, scheduled, and recorded dates
and lists work with no date under **Undated**. On a wide screen a day of the month
names its first two activities, a planting by its crop and cultivar and mulch by its
name with them, and counts the rest; on a narrow one it shows their number. Select a
day for all of them, by bed.

The plants of a row area go in as a **Transplant**, unless the **Planting method** on its card is
switched to **Direct sowing**, here or under the crop in the bed editor
([Transplant or direct sowing](areas.md#transplant-or-direct-sowing)). Each crop added to a row area, copied and pasted ones too, starts so
(`withTransplantLinks`), and a switch to direct sowing stays while the area keeps its crop. In an area with
several crops each has a card and a method of its own
([Each crop by its own method](mixed-crop-planting.md#each-crop-by-its-own-method)).

A bed lists its plants first, by area. Plantings and mulch are titled with the crop
and cultivar of their area; an activity saved with the draft or scheduled keeps the
title it had, shown with the number its area has now ([Area numbers](areas.md#area-numbers)). The areas of a bed
that need the same mulch, the same materials in the same order and amounts, have one mulch
activity for all of them: **Mulch · Areas 2–7**, or **Mulch · Whole bed** when that is every area.
It is scheduled and recorded with the list of its areas (`areaIds`), and changes no other. Areas
already scheduled or recorded are left out, and a mulch taken back to the draft joins the areas
that need the same one. One of several layers can be
[laid a layer at a time](#mulch-laid-a-layer-at-a-time).

The ground of the areas a layout prepares one by one is one activity too, **Layout work**, whose
[base dressing](#base-dressing) lists the areas by what they ask for, and so are the
[plants that go](#clearing-mulch-and-plants) from the areas of a bed. Both are scheduled with their
`areaIds` as a shared mulch is, and leave out the areas already scheduled or recorded
(`sharedWork.ts`).

The header of a bed, of **Whole garden** and of the seedbed shows how much work still
needs planning. **All planned**, in amber, means every activity is scheduled or
completed. **All completed**, in green, means all were recorded. Inside it, the card of
work that is done is green too, and so is each turn done of an area
[planted in turns](#staggered-planting), while the rest is still to do. A proposed
[dressing](#dressing-a-bed-used-again) that asks for nothing is not counted.

**Use suggested dates** above the list gives every activity without a date the day
suggested for it, those timed from another activity's day too, such as the
preparation of a bed. The dates you chose stay, and **Undo** takes away the dates it added that you did not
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
open the crop’s card and choose a day on its calendar: it starts with every plant, and another
day moves them there. To plant on several days, take plants off the map and choose the next day for
them. **Select a range** changes every plant from the first you press to the last,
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
removes the beds and areas that work would add. For work that replaces a recorded area, such as one
[planted again](areas.md#planting-again-after-a-harvest), the line above the button names the areas that would go, since the recorded
ones come back in their place. On a transplant it takes that crop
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
Work done from the draft stays listed in Plan whatever the version, so a draft closed and
reopened, then changed, still shows all of it. Work cancelled from an earlier version leaves the
list, unless it is a green manure cut that can be planned again.

Select an activity in the Actual state calendar, or follow its link from the
list of drafts, to inspect the frozen arrangement and activity scope. **Edit
planned activity** changes the date, title, notes or checklist. **Cancel
planned activity** leaves a cancelled entry on its scheduled date; the full
calendar lists it once the status **Cancelled** is chosen. **Delete activity** leaves nothing: see
[Delete planned work](#delete-planned-work). To change
what a scheduled draft activity applies, use **Move back to draft** in the draft's
Plan.

## Staggered planting

An area [planted in turns](areas.md#staggered-planting) has one transplant card for each crop,
with the list of its turns: the plants of each, its date and the
[suggested one](suggestions.md#turns-of-a-staggered-planting). **Use suggested dates** takes them
all. **Show its plants** shows the turn on the drawing of the card, where its plants can be
changed like those of any transplant.

- Each turn is an activity of its own, with its number in the title. It is scheduled, recorded
  and taken back to the draft on its own, and its instructions count its plants only. **Record turn**
  on its line records it on the day it was planted, today or before, scheduled or not.
- A turn recorded on another day moves the suggested dates of those after it. A turn already on
  the calendar stays on its day: its line gives the new suggested date and a button to move it.
- The draft has the number of turns and nothing else. `src/domain/activities/cropTurns.ts` reads
  from the transplants of the draft, scheduled or done, which turns are taken: each, by its day,
  takes the turn it holds most plants of, and the plants left are shared out again among the turns
  left. So a resized area, or a new number of turns, only changes the plants not yet scheduled.
- A turn recorded with fewer plants leaves the others to the turns that follow. After the last
  turn, they are one transplant without a number.
- **Close draft** waits for the last turn. **Record this draft without scheduling** counts every
  plant as planted, and says so.
- A place harvested since is empty in the draft too
  ([Open drafts follow the garden](actual-state.md#open-drafts-follow-the-garden)), and no turn
  fills it. [Planted again](areas.md#planting-empty-places-again), it goes to the turns left, or
  to one transplant without a number.

### Divide a planting into turns

A planting recorded all at once, when only a part of it was in the ground that day, becomes the first
turn of its area with **Divide into turns** on its green card in **Plan draft**. The question starts
from the turns of the area, or from those of the catalogue, and draws the plants of the first turn.

- The activity stays done on its day, as a transplant of the plants of the first turn, with their
  title and instruction. Its other lines, its notes and photos, the mulch and the work of other days
  stay as they are.
- The plants of the other turns leave that day and every later record, and their turns are in the
  work to do, each with its date. Nothing has to be removed or planted again.
- The draft is saved first, with its area planted in turns; when the division is refused after that,
  the planting is still whole.
- It is offered for an area of one crop that is laid out in the draft as it stands in the garden, with
  every plant in the ground and no seedlings from the seedbed. When later work needs those plants,
  such as a harvest, the app names what to take away first.

The database function is `split_garden_planting`, and the rules are in
`src/domain/activities/splitPlanting.ts`.

## Mulch laid a layer at a time

A mulch of several layers is one activity, which lays them all. **Lay the layers on different days**
on its card in **Plan draft** divides it into one for each layer, in all its areas: **Mulch · Whole
bed · Straw, layer 1 of 2**, then **Leaves, layer 2 of 2**. Each has its own date, is scheduled,
recorded, also on a past day, and taken back to the draft on its own, and its instructions name its layer only.
**Lay the layers together** makes them one activity again, while two or more are still to lay
and none is on the calendar. Both save the draft and write the activity anew.

- The layers go from the ground up. **Record done** of a layer waits for those under it, and the
  database refuses it too (`P4528`), also on a day before theirs. Two layers can be recorded on the
  same day.
- Layers already on the ground, the same as those wanted, are not laid again: a mulch with straw recorded and
  leaves added asks for the leaves only. Any other mulch on the ground goes with the first layer laid.
- Actual state and the drawings show the layers laid so far, with the colour of the top one.
- Removing a layer's activity from the plan takes that layer out of the draft and leaves the others.
- To undo a layer, undo those over it first.
- The areas say it with `mulchByLayer: true`, which only a draft has, as the
  [turns](#staggered-planting) of an area. `src/domain/activities/mulchLayers.ts` divides the
  mulch and `private.mulch_layer_change` does the same when a layer is scheduled, with its number in
  `mulchLayer`. The change of the activity keeps it as `layer: { number, of }`.

## Clearing mulch and plants

Mulch taken off and plants taken out are work of their own, listed first in the preparation of
their bed: **Take off the mulch · Area 3** and **Remove the plants · Lettuce · Area 3**. The bed
editor has a tool for each ([Several areas at once](areas.md#several-areas-at-once)).

- The areas of a bed that lose their mulch have one activity, **Take off the mulch · Areas 2–5** or
  **· Whole bed**, scheduled with the list of its areas as any mulch they share. A mulch replaced
  by another stays one **Mulch** activity.
- The plants that go from the areas of a bed have one activity as well, **Remove the plants ·
  Areas 2, 7–8**: those of the areas that go, of the areas the draft empties and the
  [spent](areas.md#spent-plants) ones it takes out of areas that keep their crop. Its instructions
  have a line for each area, which names what grows there. It is scheduled with the list of its
  areas and `plantRemoval`. The plants of one area alone keep a card named after their crop.
- An area the draft no longer has, and that still holds plants or mulch in the recorded garden, is
  not taken away as layout work. Its plants and its mulch are cleared by these two activities, each
  on its day and in either order, and the area leaves the garden with the last of them. Its changes
  say so with `leaves: true`, and its instructions name it by the number it had. Rows whose plants
  were all harvested hold no plants; dead plants and those at the end of their cycle still stand
  there. Bare ground that goes is layout work, as before.
- The mulch of the areas that go is one activity of its own, apart from that of the areas that stay:
  it is done before the ground is laid out, the other after.
- What the areas that go still hold is cleared inside the preparation of their bed: a **Layout
  work** card holds the cards of those clearings (`clearsLeavingArea`) and, last, that of the bed's
  layout work, named **Preparing the ground** there. They are drawn alike, each with its own day,
  status and box for **Record selected**, and the box beside the card chooses them all. The closed card says how much is still to do (**3 to
  do**) and turns green once it is all done. A bed with no layout work has the card all the same,
  for its clearings alone. The card is drawn by the list (`BedActivityList.tsx`) and is no
  activity: the bed's line counts each of its steps as work of its own, and the layout work keeps
  its title everywhere else. What is cleared from an area that stays is a card of its own.
- An area laid out where one still has to go waits for it: **Record done** says what to record
  first (`recordingWaitsFor` in `waitingWork.ts`), and the database refuses it (`P4529`). The layout
  work is fitted to the garden without the areas that go (`private.without_leaving_areas`), so it
  can be scheduled before they are cleared.
- Plants taken out of an area that keeps its crop, those the draft removed as
  [spent](areas.md#spent-plants), are named after how many go: **Remove 3 plants · Lettuce ·
  Canasta · Area 4**, or **Remove 5 plants · Areas 3–4** when they are all that goes from several
  areas. The instructions say how many go and what they are (dead, at the end of their cycle). The
  change has the facet `plant-removal` and lists the positions, and the work is scheduled with
  `plantRemoval`, apart from a transplant planned for the same area.
- Plants are taken out of the garden as it is on the day the work is recorded. Those marked dead or
  at the end of their cycle, or harvested, after **Remove the plants** was scheduled do not make
  it late: it takes out the plants that stand that day. Work that finds none of its plants is
  refused (`P4530`); remove it from the draft. Of several areas, one whose plants are all gone by
  then is left as it is.
- Plants are taken out wherever their area is by then, so before or after the layout work that
  moves it. Recorded together with the ground, the plants of several areas go first when one of
  the areas goes with them.
- **Undo activity** puts the plants or the mulch back, the plants with their marks, and the area
  with them when it had gone. It is refused once its place is used.
- Once the work is recorded, the other open drafts that still had those plants, or that mulch,
  lose them too, and have them back when it is undone
  ([Open drafts follow the garden](actual-state.md#open-drafts-follow-the-garden)).
- **Remove from draft** on either puts the recorded area back in the draft. What the draft put in its
  place makes room: an area it added goes, which the line under the button names, and a recorded
  one returns to where it was (`undoDraftActivityChanges.ts`).
- An activity planned before, which takes a whole area away as layout work, still does, and stands
  for both clearings of that area.

## Record several activities together

Tick the activities in **Plan draft**, or **Select all** of a bed, and choose
**Record selected** to record them as done on one day, today or before. They can
be drafts or already scheduled. **Record selected** asks the day and one
confirmation, and each activity enters the history on its own.

They are recorded in the order they are done: what clears an area that goes, layout
work, then the plants and the mulch that leave areas that stay, the plants, the mulch
and the rest (`orderWorkDone`). It is all or
none: when one is refused, Plan names it with the reason and records nothing. A
planting is refused, for example, when the layout work of its area is neither
recorded nor chosen with it, and any change of the garden when a later one is
already recorded.

A transplant goes in with all the plants it has in the plan, and an area planted in turns with its
next turn; use **Record done** or **Record turn** when fewer were planted, or when some came from the
seedbed and were lost. Seedbed sowings have no box, because each asks what was really sown. The materials of a
[base dressing](#base-dressing) are recorded as planned; correct them afterwards on
the completed activity. A green manure cut gets its box
once its sowing is recorded. Notes and photos can be added to each activity
afterwards.

## Add work without a draft

Work that leaves the garden as it is, such as laying irrigation or putting up
nets, needs no draft. Choose **Add activity** in the left bar of Actual state,
beside **Add note**, in its Calendar panel, in **Activities** of the full
calendar, or on a phone in the Activities tab and in a bed. The dialog opens on
the day shown and on the bed open or selected on the drawing; with none, on the
whole garden. The left bar leaves the button to the Calendar panel while that is open.
Give it a title, choose **Care** or **Other**, and the whole garden or a bed of
the garden as last recorded; notes and a checklist are optional. Care of a bed also
takes the materials spread on it (**Add a material**), for the whole bed or some of
its areas, so what was spread before Myco kept it can be entered on its day.

**This work is already done** records it at once on its date, today or before,
with its photos. The box ticks itself for a day before today and can be changed.
The date can be before work already recorded, and before the garden's first
record, because the garden does not change. Without the box the work goes into the calendar,
where it is edited, cancelled and recorded as any other. Once saved, the
activity opens; from the left bar, the Calendar panel opens with it. It has no
drawing to show, so its words are shown instead.

Planting, mulch and changes to beds, areas and composters go through a draft.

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

A plan writes the instructions of each activity from the reviewed draft
(`activityWork.ts`, `proposalWork.ts`):

- **Planting** gives the plants of each crop and how they stand, as the plan draws
  them: the rows and the distance between them, the distance between plants and
  from the edge of the area (`plantingText.ts`). In a mixed area it adds the letter
  of the crop and its place in the pattern. A crop whose care says so gets a last
  line on the fertilizer in the planting hole, with no amount (`plantingHole.ts`),
  and then one line for each [care of the planting day](#care-after-planting).
- **Layout work** has one line for a new bed, with its size and number of areas.
  For a bed that changes, it has one line for each kind of change, with the numbers
  of the areas.
- **Mulch** gives the layers and the surface, "bottom to top" when there are several. Areas
  mulched alike share one line.
  A living mulch is sown or planted.
- **Care and harvest** ask you to assess what is needed. Other work has no line.

The instructions of work still in the draft follow it: they are written again when
the draft changes. A line that you change or remove stays as you left it, and so do
those you add (`workItems.ts`). **Write again from the plan** drops your changes and
writes them all anew. Each line written from the plan has an id that says what it is
about (`auto:` and a name), which becomes `edited:` once a person changes it; the names
of the removed ones are kept with the row (`removedWork`). A list that is all
yours, with no line known as removed, is left as it is: work moved back to the
draft no longer tells which lines of the plan you took away. The lines of a
green manure cut are lines of the plan like the others. A line written from the
plan names its area by a mark, shown as the number the area has now; a line a
person changed says the number they left in it
([Area numbers](areas.md#area-numbers)).

Scheduling saves the text with the activity, and from then on it changes only
with **Edit planned activity**. There too, **Write again from the plan** is offered
for work that follows from what its areas grow, not for a preparation. New text uses
the active interface language and available catalogue translations. A plan writes no
recap. A care saved from [Care to do](#care-to-do) has one, the notes of its care in the
catalogue, and a recap saved before stays readable and editable.

A list of two lines or more has boxes to tick, and a single line has none.
Checking instructions records progress without completing the activity. After
implementing a scheduled arrangement, select it in Calendar and choose **Record done**.
Review the actual completion date and notes and explicitly confirm. The activity's
title and checked state are retained. Completion uses the frozen snapshot,
independently of further source-draft edits. The named draft remains available.

After recording the last pending activity, open the list of drafts and select
**Close draft**. A draft can be closed once something from it is recorded, by
completing an activity scheduled from it or with **Record this draft without
scheduling**, and no activity from it is still planned. **Plan draft** has the
same button under its activities. It is enabled once all the work the plan lists is
completed and the plan's changes are saved. Closed drafts are kept
under **Closed drafts**. Select
**Reopen draft** to return one to the active list and resume editing or planning.
The calendar and **Plan draft** keep the draft's completed work.

Completion applies the scheduled change only. A layout activity can prepare
a bare area, planting adds the crop, and mulch applies its own layers. Care
and harvest record the work without changing the layout. Seedbed sowing uses
the recorded quantity, and transplanting uses confirmed positions. If prerequisites are missing or the
result would be invalid, the activity stays pending. A completion that changes
the garden (layout, planting, mulch, a transplant or a green manure cut) can also
be recorded on a day before other work already recorded: it goes after the work of its own day,
and every later record takes it in. It stays pending when the garden was not ready for it on
that day, when later work changed the same place, or when a draft recorded whole, a bed's
record or a harvest made since already says what is there.

### Undo an activity

**Undo activity** takes back work recorded by mistake. It is on the green cards of completed work in
**Plan draft** (for a turn, after **Show its plants**), and in Actual state and the full calendar once
the activity is chosen. One confirmation names the activity and its day, and says when its photos
or the note written on completion go with it.

The work leaves its day and every later record, as if it had not been done; everything else in
those records stays. Its draft proposes the work again: an area recorded whole that has turns
since is proposed in its turns, for example. Work that its draft does not propose, such as care or a
seedbed sowing, is planned again on its date; so is work whose draft was deleted. A seedbed loss or
discard was never planned, so it only goes. The other open drafts
[follow the garden](actual-state.md#open-drafts-follow-the-garden) back to how it was.

When later work depends on it (a harvest from those plants, a planting in an area it prepared,
a transplant of those seedlings), nothing changes and the app names the first work to take away.
The database function is `undo_garden_activity`.

### Delete planned work

**Delete activity** is beside **Cancel planned activity** on work still planned, and is there on
cancelled work too. It asks first, then removes the activity for good: nothing stays in the
calendar, in the list of the draft or in the calendar feed. Use it for work planned by mistake, or
left by a draft that is gone. Work of a draft that is still open is suggested again in **Plan
draft**. A green manure sowing cannot go while its cut is planned: delete the cut first.

Work done is never deleted this way: use [**Undo activity**](#undo-an-activity).

**Delete draft** offers the same for all the draft put in the calendar. When the draft has planned
activities, the question has a box, ticked at first, **Also delete its planned activities from the
calendar**, and says how many there are. Clear it to keep them: they stay planned, without a draft.
Work done, and work cancelled, stays either way. The server deletes the draft and its activities
together, or neither.

## Inspect and edit

Open **Calendar** from the bottom toolbar in **Actual state**. It sits beside
the drawing on desktop and below it on phones. In a bed, Calendar shows that
bed’s activities and whole-garden work. **Open full calendar** provides Activities and
Seasonal guidance.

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
is that shorter agenda: inside a garden it lists the garden's overdue work, the
work planned for today and the [care to do](#care-to-do), and an activity chosen there opens over the full calendar,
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
area, which also says what to spread ([Base dressing](#base-dressing)). A plan
proposes two more kinds of ground work: the
[clearing of mulch and plants](#clearing-mulch-and-plants), first in the
preparation of a bed, and a [dressing](#dressing-a-bed-used-again) for a bed
used again that no layout work prepares. Record any other preparation or
product application as care or other work. The planner distinguishes layout-changing
work from care and harvest records. Date suggestions use the relevant planting
or removal activity where a preparation or maintenance rule has a timing
relationship. In Plan draft, layout work suggests a date 10–15 days before the
earliest transplant batch with plants assigned in the areas it changes, or
before the earliest chosen direct-sowing date when there is no transplant.
Open the layout work to see the suggestion and choose the date to put on the
draft calendar.

### Base dressing

Layout work says what to spread to feed the ground it prepares. The **Base dressing**
box of its card puts together the areas that ask for the same and gives each group
every material of the catalogue with its amount, and a **Suggested mix**, which is
chosen at first. Choose another material or **Nothing to spread**. The lines
**To spread** below follow the choice, with the total for the bed; their amounts can
be changed or removed, and **Add a material** adds one of your own.
**Restore the suggested amounts** takes your changes away (`dressingPlan.ts`).

How much of a material a square metre takes follows the crop, in this order: the
amount of the cultivar, the amount of the crop, then the organic-feed level of its
care ([Plant catalogues](catalogues.md#crops-cultivars-and-reference-guidance)).
`domain/catalogue/baseDressing.ts` holds the amounts of each level:

| Organic feed | Compost | Mature manure | Pelleted manure |
| ------------ | ------- | ------------- | --------------- |
| Abundant     | 4 kg    | 4 kg          | 250 g           |
| Medium       | 2.5 kg  | 3 kg          | 150 g           |
| Low          | 1 kg    | not suitable  | not suitable    |

They are cautious figures from gardening guides and product labels, which do not
agree with each other, worked out without knowing the soil: the box says so, and Help
explains the calculation (topic `dressing`, whose doses a test keeps equal to these). A category or a product with a rate of its own uses that
rate for abundant feeders and the same shares of it for the others: its label
knows its strength. A granular fertilizer is listed only as a product with the rate
of its label.

- **The mix** is half compost and half manure for abundant feeders, half compost
  and half pellets for medium ones, and compost alone for low ones or when neither
  suits the crop. The proportions are the app's own estimate. When the care of the
  crops names a category for their preparation, that material is suggested alone.
- **An area with several crops** takes the average of their doses, and none of a
  material that does not suit one of them.
- **A crop the catalogue says nothing about** gets no amount; the box names it.
- **Green manure** is not fed.

What was spread counts for twelve months, by position in the garden and not by bed or area.
A dose is reduced by the share of a full dose the ground still has: half a dose
of compost leaves half a dose of manure. Older dressings are shown and do not count.
Ground that the latest record shows under compost or green manure cuttings has nothing
chosen at first, and the box says why.

The materials stay with the activity in its frozen areas. **Record done** asks what was
really spread, filled in with the planned amounts. The completed activity shows
it, and **Correct what was spread** changes it later; an activity completed without
materials offers **Enter what was spread** (`save_garden_amendments`). Both are in the
calendar and on the green card of the work in **Plan draft**. The record and its day stay as they are, so
later work that depends on the activity does not stop the correction, as it does **Undo activity**.

### Dressing a bed used again

When areas of a recorded bed get new crops and no layout work prepares them, the
planner proposes a **Dressing** of that bed, a care activity for those areas only,
timed as a preparation. It does not change the garden. **Not needed** puts it aside
for good, and a dressing planned or done from the draft is not proposed again. One
that nothing is chosen for has no date, is not scheduled and does not keep the draft
from being closed.

**In harvest season**, in the full activities calendar and in the Calendar panel
of Actual state, uses the applicable recorded
layout and regional catalogue windows. It includes matching crops and living
mulch and lists their beds. Future dates use the latest recorded layout
available as of today. Check plants in the garden before harvesting.
**Seasonal guidance** shows recurring catalogue windows. Both views
calculate guidance when opened. Save an activity to schedule work.

## Care after planting

The catalogue holds what each crop asks for once it is in the ground: its
[care rules](catalogues.md#care-after-planting). Care on a bed can say which of
them it carries out. The activity then keeps the rule as first written, whatever
version of it each crop follows, the crops it is done for, the areas of its bed it
is done on and, for the second step of a care done in two, `step: 2`
(`care`, `domain/activities/careLink.ts`). It is said when the
activity is added and stays with it: the date, the words and the checklist change
as for any other work, and the rule may leave the catalogue later. Other care, and
care of the whole garden, names no rule.

The care that is due is worked out from the planted garden, the catalogue and the
care already done, and is never stored. What a garden's people decide about it is
(`garden_care_marks`, `domain/calendar/careMarks.ts`): a care they do not follow
for a crop, and an occurrence they skip, which names its bed, the areas of it and
the day it counts as dealt with, so the care comes back as if it had been done
that day. Every member sets these marks (`mark_garden_care`) and takes them back
(`unmark_garden_care`); a mark keeps the id the app gave it, so a request sent
again writes nothing twice, and a care is not followed for a crop once.

Care that counts its days from planting starts from the day the crop was put in
its area. A list of work says of each planting and transplant that is done which
crop choices it put in which area (`planted`, `domain/activities/plantedCrops.ts`):
all those of an area sown whole, or the one crop a transplant or a sowing of one
crop names.

Care asked on the planting day itself, a rule that starts on day 0 and does not
repeat, is part of the work that plants (`domain/calendar/plantingDayCare.ts`). In
**Plan draft** the instructions of a planting, a sowing or a transplant end with one
line for each such care of the crops it puts in the ground: the care, its crops
and what the catalogue says to do. Like the line of the planting hole, it joins
the row where it is shown and scheduled, follows the catalogue until a person
changes or removes it, and is then saved with the activity. A rule with a season
is left out of work planned for a day outside it. This care is not listed with
the care to do. When it is done in two, its line says the second step too, with the
day that follows from the day of the work, and the second step is listed with the
care to do.

The card of a planting, a sowing or a transplant in **Plan draft** also says the
rest of the care of its crops (`PlantingCare.tsx`):

- Until the planting is done, once it has a day, **Care after planting** lists what
  the crops will ask for (`domain/calendar/careAfterPlanting.ts`): each rule on the
  first day it comes if they are planted that day, with how often it comes back,
  then their advice, folded. A transplant card counts from the first day of its
  transplants still to do. The days are those the care to do would give with that
  planting day and nothing dealt with yet; they move when the day is changed. The
  list is read: nothing of it is saved or goes on the calendar.
- Once it is done, the card shows the [care to do](#care-to-do) of those crops in
  that area, as today's work lists it, with the same buttons, and **Skip all**,
  which skips every row listed that no activity plans, in one save that one Undo
  takes back. Under it, **Care later on** lists the care that comes after the next
  seven days, a line each, and the advice is folded.

Care is no work of the draft: it is not among its activities, and **Close draft**
does not wait for it. A card and its bed turn green when their work is done,
whatever care is left, so the care to do is said on their lines, which stay when
they are folded: a yellow **2 cares to do** beside the card's summary, and the sum
of its cards beside the bed's progress (`useCareCounts.ts`,
`planning/utils/plantedPlace.ts`). It counts the rows of **Care to do** that no
activity plans, due now or in the next seven days; a place two lines planted, a
sowing done again for one, counts once on the bed's line.

### Care done in two

A rule with a second step (`then_name`,
[Care after planting](catalogues.md#care-after-planting)) is asked a step at a time
and planned as two activities, each with its own day and each done on its own:

- The second step comes `then_days` after the first, or on the last day of the
  season when the rule counts no days (`careThenDay`).
- It is asked once the first is done. When the first is work of the planting day,
  it is counted from the planting instead, and stays for two weeks like any care
  asked once (`plantingDayThenDay`). Done by an activity, it stays until it is done
  or skipped.
- A first step that is skipped, or never done, asks for no second one. **Skip** and
  **Do not follow** name no step: they put both aside.
- **Schedule** and **Done** on the first step offer **Also schedule** the second,
  ticked, with its day, which can be changed but not put before the first. Saving
  adds both activities, bed by bed. It is not offered when the second is already in
  the calendar.
- A row of the first step says what follows it, and the second step is named by its
  own name everywhere.

### Care to do

**Today's work**, in the menu of a garden, and the **Activities** tab on a phone
list **Care to do** after the work of the day. It is worked out each time it is
shown (`domain/calendar/careDue.ts`), for every crop that stands in an area of the
garden as last recorded:

- A crop stands in a row area while one of its plants lives there, and in an area
  sown broadcast with it. Bare ground, green manure and plants that are dead or at
  the end of their cycle ask for no care (`careStanding.ts`).
- Its planting day in an area is the day of the last planting or transplant that is
  done and put it there: its own cultivar's, else its crop's. Without one, only
  care by season is asked for.
- Each rule the crop follows is asked when it is next due (`careOccurrence.ts`). A
  rule without days or season is advice and is not listed; neither is care of the
  planting day, which belongs to the planting work. Care by days needs a planting
  day. Care that repeats comes back its number of days after the last time it was
  done or skipped, never before its first day, and waits for its season. Care with
  an interval alone first comes one interval after planting. Care asked once comes
  on its day and stays for two weeks; asked once by season alone, it is due for the
  whole season until it is done, and again the next season. After its last day a
  rule asks for nothing.
- Care is **To do** from its day on, however long ago that was: it is never
  overdue. Care still to come is listed for the next seven days, as **Next** with
  its day.
- Care an activity already plans, for the same rule, crop, bed and area, is **In
  the calendar** on the activity's day, and is not put aside from the list.

The occurrences are put together in rows. A row is one rule as its crops follow
it, with each bed and its areas: everything that is due is one row, care to come
is one row for each week, from Monday, and care planned is one row for each day. A
rule written for a family is one row for all its crops; a crop or a cultivar with
its own version of it has its own row. A row says when the care was last done for
its crops and on how many days of this year.

**Done** and **Schedule** open one dialog on the row: the day, each bed with its
areas ticked, and notes. **Done** records the care on today or an earlier day,
**Schedule** plans it for a day. Saving adds one care activity for each bed with an
area ticked (`careWork.ts`), named after the care, with what the catalogue says to
do as its work text and with the rule, the row's crops there and the areas ticked.
A bed left unticked keeps its care to do. In the calendar and on a phone they are
one activity for each bed.

A top dressing also takes a **Material**: a kind of product of the catalogue or one
of its products, or none. The kind the care names is chosen to start with. Each bed
then has an amount, in grams or kilograms, for the ground of its areas ticked. A
product with its own dose fills it: the dose for a square metre times that ground,
rounded as for a [base dressing](#base-dressing) (`domain/activities/amendmentAmounts.ts`).
A kind of product alone fills nothing, and the amount is typed. The care catalogue
holds no doses. The material is one line of the materials spread on the bed's
activity, as in [work added without a draft](#add-work-without-a-draft).

A row in the calendar has **Record done** alone: it completes the planned care
activities of all its beds on the day chosen, with their materials as planned.
Care that repeats offers **Also schedule the next time**, with the day it comes
again after the day entered, in **Done** and in **Record done**: the same care is
then planned again for that day, bed by bed.

The activities are saved one after the other (`useCareWork`), each as a change of
the screen the dialog is drawn in: the garden's page, or the plan of a draft. When
one fails, the dialog stays, says how many were saved and holds its fields; **Try
again** sends only what is left, each with the request it had, so no bed is written
twice. A bed that was saved has already left the row.

**Skip** puts a row aside this time: one mark for each of its beds and each crop
there, on today, or on the care's own day when it is still to come
(`careChoices.ts`). **Do not follow** stops the care for each crop of the row;
**Care not followed**, under the list, names these with **Follow again**. Both are
saved at once, and the **Undo** message takes the last one back.

Care is indicative: it is worked out from the catalogue and the days since
planting, without the weather, the soil or the state of the plants, and for a
treatment the label of the product decides. Help says so first (topic `care`,
whose summary and button names a test keeps), and the care catalogue holds no
doses for that reason.

The calendars show the same care:

- The **Calendar** panel of Actual state has the list too, under the agenda, while
  the garden shown is the latest one: care is asked of the garden as it stands now.
  Opened on a bed, it lists the care of that bed alone, with the crops that stand
  there, and what is recorded or put aside from it is of that bed. The care not
  followed is listed with the care of the whole garden.
- The full calendar marks with ✚ the day of each care to do, each on its next day
  alone and not on the days it would come again: today for care that is due, and
  the legend says so. **Care to do** in the agenda lists the care of the day
  chosen, of the month, or of all the dates. Care an activity plans is not repeated
  there: it is that activity, with its own **Record done**. The care is that of
  the garden whose workspace opened the calendar (`useCalendarCare`): it is listed
  while the filters cover that garden and the active work of every kind or of
  care, and a bed chosen in the filters limits it to that bed. The care of another
  garden is in its own workspace.
- The area selected in a bed of Actual state, and each area of a bed opened from
  **Recap** on a phone, say their own care under the details and the statistics of
  the area (`AreaCare`): **Care to do** lists every care of the crops that stand
  there, whenever it comes, and what is recorded or put aside from it is of that
  area alone.
- Under it, folded, **Care guidance** (`AreaGuidance`) says how to look after the
  crops that stand there: sunlight, watering, feeding, the months they are
  usually harvested in by the calendar of the garden's region, and the rules
  without days or season they follow (`careAdvice`), which are never due, so they
  are read here and in the catalogue. An area sown with a green manure has
  **Green manure care** instead, for its mixture as a whole: the notes the
  catalogue has for it, or without any what holds for every green manure. An area
  whose crops ask for nothing says nothing, and so does an earlier garden.
- The summary of a bed has the same indications for all the bed holds
  (`PlaceGuidance`), under its plant statistics: each crop once, on a line of its
  own to open when there are several, and each green manure mixture once.

## Advice on mulching

A crop's [mulch rules](catalogues.md#mulch-rules) say whether to mulch it, with a
loose material or a sheet, and when. They are advice on the layers of an area, not
care to do: no activity carries one out, and they are left out of the care after a
planting, of the care advice and of the lines of the planting work.

The days a rule's mulch is laid are counted from a planting of the crop
(`mulchDays`, `domain/calendar/mulchAdvice.ts`):

- A sheet goes down in the week that ends on the planting day, when that day is in
  the months of the rule.
- A loose material waits the rule's days after the planting, those of a direct
  sowing when the rule gives them and the crop was sown, then for the months of the
  rule. It can be laid until the rule's last day or the end of that season,
  whichever comes first, and for as long as the crop stands when the rule names
  neither. Planted when the season is over, it waits for the next one, unless the
  last day comes before.
- A rule that says better without has no days.
- A rule that names neither form is timed as a loose material, and as a sheet for
  a mulch of a plan whose layers are all sheets: a film laid before the planting is
  not early.

A crop that stands in an area without any layer of mulch is recalled in the
[care to do](#care-to-do) from the first of those days (`mulchReminderDay`), for an
advised mulch that is loose or of either form: a sheet cannot go under plants that
are in. It is not recalled while a mulch on the calendar lays a layer on its area
(`mulchLaidPlaces`, read with the list of work). The row says the rule on a line and
that a mulch is laid in a draft; it has **Skip** and **Do not follow** alone, as
no care activity carries a mulch out. The day and the way of the planting are those of the last planting or
transplant that is done (`careStanding.ts`); without one, the rule is recalled by
its season alone, once each season. Skipping it once puts it aside for that
planting, or for that season.

In the plan of a draft, a mulch that lays a layer is advised by the crops that grow
in its areas (`mulchWorkAdvice`, `domain/activities/mulchWork.ts`):

- Each crop is timed from its earliest planting in its area that the plan has a
  day for, a turn included, else from the planting the recorded garden says.
  Without either there are no days.
- The layers the work lays are those the area did not have, or its one layer when
  the mulch is laid [a layer at a time](#mulch-laid-a-layer-at-a-time). They are a
  sheet or loose by how their material is estimated; a living mulch is neither and
  fits every rule.
- A crop's days are those of its first rule that the layers fit. When its rules all
  ask for the other form, it has no days and says the form it wants; when one says
  better without, it says so.
- The work is advised for the days that suit all its crops: from the latest of
  their first days, so that none is mulched too early, to the earliest of their
  last ones, or that first day alone when they do not meet. Its timing
  (`mulchTiming`) starts today at the earliest, suggests its first day, and shows
  thirty days of a mulch that has no last day. **Use suggested dates** gives a
  mulch its day after the plantings have theirs.

The row of the mulch says it under **Mulch advice** (`MulchRowAdvice.tsx`): each
crop with its rules, a line each for whether to mulch, laid as what and when
(`mulchRuleText`), the rule's notes and its source, then the days these layers are
advised and the planting they are counted from. Under them, in yellow, is each way
the work goes against the advice (`mulchWarnings`): its day is before the first
day of a crop or after the last, its layers are not laid as the rules of a crop
ask, or a rule says the crop is better without. A mulch shows these lines in place
of the one other work shows for a day outside its advice. They stop neither the
scheduling nor the recording, and stay on the card of a mulch that is on the
calendar.

While a bed is drawn, whether to mulch is read where the layers are laid,
without a day, as nothing has one yet. The bed's advice is about what to plant
and says nothing of it.

- The line that opens the mulch layers of the selected area, and **Mulch several
  areas** above its layers, say a line for each mulch rule of the crops there
  (`useCropMulchLines`): whether to mulch, laid as what and when. The line of one
  area does not name its crop; when the crops of the area are advised differently
  each line names its crop, without the cultivar. Several areas name crop and
  cultivar on each line. The crops of a green manure have none. The rules come with the reference tables every
  screen shares, read when an area has a crop.

## Record pickings, harvests and plant losses

Open today's **Actual state**, select a bed and choose **Inspect bed**. On a
phone, open the bed from **Recap**, then choose **View bed map**. Use **Select
plants**, then tap plants on the map, in one area or in several: those already
selected stay selected. **Select in** says where **Select all** and the crop
selectors work: in the whole bed or in one area, which can also be tapped on the map.
It follows the last plant tapped. Distances and turn numbers are hidden meanwhile, not to cover the plants. **Select by row** works in one area. On a phone held
upright these buttons are under the map; elsewhere they are beside it.

| Action | What it records |
| --- | --- |
| **Record picking** | A picking from the chosen plants. Their positions stay occupied for future pickings. |
| **Mark harvested** | A final harvest that clears the selected positions. It also takes plants at the end of their cycle, such as potatoes or onions. |
| **Mark dead** | A plant loss. The plant stays where it stands, marked dead, and counts as lost from that day. |
| **Mark at end of cycle** | Plants that gave what they had to give. They stay where they stand, marked, and can still be harvested for good. |

Actual state says what happened to the plants, and taking them out of the ground is work: a dead
plant, or one at the end of its cycle, stays on the map with its [mark](areas.md#spent-plants)
until a draft [removes it](#clearing-mulch-and-plants). A dead plant cannot be selected again.
The selectors take the living plants and those at the end of their cycle; while one of these is
selected only **Mark harvested** is offered, and a line says why. A mark made by mistake goes
with its record: delete it from the calendar.

Choose today or an earlier occurrence date and optionally add a comment.
Pickings and final harvests accept an optional weight in whole grams for each
selected crop or cultivar, for all its plants together. One record can cover several
crops and several areas of the same bed, and the form says how many plants are of each
area. The activity uses your occurrence date. Freed positions and marks apply to
the current recorded layout and preserve earlier layouts. The open drafts free the same
places ([Open drafts follow the garden](actual-state.md#open-drafts-follow-the-garden)), so a
final harvest proposes no work in them. The record is saved on
the occurrence date, or on the day of the latest record when that is later, so
work of the days after it can still be recorded. To enter a past season, record
its work from the oldest to the newest. If the current
layout changed, reload plant positions and review the selection before saving.

Open the completed entry in **Activities** or **Calendar** for its details.
**Plant statistics** in garden and bed summaries and area details show recorded
transplants, harvests, losses, plants at the end of their cycle, picking records and weights overall and by crop.
Garden totals also include seeds sown in the seedbed. Picking counts measure
recorded batches, and final harvest, loss and end of cycle counts measure plants. A plant marked at
the end of its cycle and harvested later counts in both. A weight of plants
of several areas cannot be divided: it counts for the bed and the garden, and each of
those areas shows it apart, as **Weight together with other areas**.

## Photos

Work can have up to three photos. Take them or choose them, several at once too, in
the form that records the work:
**Record done**, a picking, a harvest, a plant loss or an end of cycle, a seedbed loss or
discard, work added as already done ([Add work without a draft](#add-work-without-a-draft)),
and **Record this draft without scheduling**. To add them later, use
**Add photo** on the entry in the Calendar panel of Actual state or in
**Activities**, and on phones also in the details of completed work;
**Edit photos** adds others or takes them away. Everyone who can open the garden
sees the photos and may change them. Work still planned, and cancelled work, takes
none.

The photos are of the activity when there is one, so they go when
the activity is undone. Otherwise, as for a harvest, they are of the record
and go with it. A change of the photos gives the work no new version. When
someone else changed them since you opened the form, saving says so and
overwrites nothing.

A day with several activities completed also takes **Final photos of the day**, up to
three of the whole garden and three of each bed. Find them above the activities in the
Calendar panel of Actual state, and in **Activities** with one day chosen. They are of
the garden or, with a bed open or chosen in the filters, of that bed; the garden's day
shows those of its beds too. The calendar of a draft's plan has them under the day chosen,
of the garden and of every bed worked that day, whatever draft the work came from. They are of the day, not of its work: when the work is
deleted or moved to another day they stay, and a day without work takes no new ones.

A photo is prepared and kept as a [note's](saved-gardens.md#garden-notes) is. Photos
are uploaded first, and the request that records the work names them in their order: all is
saved together or not at all, so work is never recorded without a photo that
was sent with it. `save_garden_work_photos` changes the photos of work recorded earlier, and
`save_garden_day_photos` those of a day.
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
records that no activity planned. A title is given with the numbers of its areas in place. **Reset link** replaces the URL, and **Disable sync** revokes it.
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
