# Advice in drafts

The garden layout editor’s **Advice** sidebar is for choosing what to plant in
an area, whether or not the area is free now. It asks for a season and a bed,
and previews the choices of the bed’s areas. **Open bed Advice** carries the
area and season into the bed editor, where you can apply a choice. What there is
to sow or transplant in a draft is in **Plan draft**.

Advice is for planning what comes next, and says nothing of how to look after
what stands there: that is read on the recorded garden, under the
[indications of an area](activities.md#care-after-planting). The bed editor and
the focused area editor use the same advice: what was on the ground, a line when
the draft leaves ground bare, then **What to plant** in groups of one line each.
Historical record editors omit suggestions.

Advice uses the garden’s regional calendar, crop and cultivar guidance,
companions, rotation rules, and recorded crops on the same physical ground.
Set the region in **Garden settings**. Missing references are shown explicitly.

## The season asked about

Ideas are for one of two stretches of the year: **spring to summer**, February
to June, or **autumn to winter**, July to January. The field offers the one going
on and the next three, and opens on the one usually being planned: from January
to March the spring of the year, from April to August its autumn, from September
on the spring of the next. A crop is in season when its calendar is open in any
month of the stretch. The history is read up to the first day of the stretch, or
up to today once it has begun.

## What was here

With no area chosen, the garden's advice lists the areas of the bed, each in
one line: what was grown last and what to keep away. The chosen area shows the
longer form. What is there now is in neither: the drawing shows it.

- Each earlier year, vegetables by name and green manure as one word, whatever
  was in it. Ground with no earlier year says that nothing is recorded from
  before, also when what stands on it now gives a family to keep away.
- **Keep away**: the families still to wait for, each until a year. The wait is
  the one of the crops of the family that grew there, so tomatoes of 2026 with a
  wait of three years keep their family away until 2029. A family whose crops ask
  for no wait is named only for the crop straight after it. A card's own reason
  goes by the wait of the crop it offers, which can be longer.
- The part of the ground nothing is known of.

A crop counts from a tenth of the ground.

## What is calculated and what is saved

**The ideas are calculated in your browser.** The app loads catalogue
references and recorded garden history from Supabase, then evaluates the
current draft, selected area or mixed-row component, and the season asked about.
Changing the layout, target or season recalculates the result using the data
already loaded. A relevant revision change or Retry reloads the inputs, and
so does coming back to the window once the history is more than a minute old. Suggestions can change when those inputs change. The ideas,
their reasons and the season are temporary.

**Use this crop**, **Use this mixture** and **Replace this crop** change the working draft and
use normal autosave. In **Plan draft**, saved unscheduled planner entries
are saved with the draft. **Schedule activities** writes reviewed work to the
calendar, and **Record done** saves completed work. See
[What Myco calculates and saves](data-lifecycle.md).

What a crop asks for once it is in the ground is
[care after planting](activities.md#care-after-planting): a draft shows only the
care of the planting day, as a line of the planting work, and the rest is worked
out from the recorded garden as **Care to do**.

## Choosing an activity date

**Plan draft** shows the next regional window in the upcoming 12 months for the
activity being scheduled. Multi-crop activities use the shared window.
When there is no shared window or some crops have no timing guidance, each
crop’s timing is shown and the activity date stays open for manual selection.

Catalogue administrators can set **Moon preference** on crops and cultivars.
Crops start at **Any phase**. Cultivars inherit the crop’s preference unless
they specify **Any phase**, **Waxing**, or **Waning**. The Plan calendar
highlights days that match the selected phase within the regional window.
Choosing a date also shows its moon phase, including crescent and gibbous phases.
Conflicting phases, unavailable lunar data, or no phase match highlight every
eligible day in the window.

The suggested day is the weekend day nearest the middle of the first highlighted
stretch, or its midpoint if it contains no weekend. Use that day or pick another
in the calendar, then confirm **Schedule**. Each activity saves one calendar
date. Check preparation work, seedbed balance, and conditions on the ground
before planting.

The calendar includes [U.S. Naval Observatory phase times](https://aa.usno.navy.mil/data/MoonPhases)
for 2025–2035. The app maps primary phases to the garden’s day in Europe/Rome
and determines waxing or waning at local noon. Run
`node scripts/data/import-moon-phases.mjs 2025 2035` to refresh the bundled data,
or pass a new inclusive year range to extend coverage.

### Transplants from the seedbed

Plan uses sowing dates picked in the open form and already scheduled sowings
from the same draft. It matches the crop or cultivar and destination area. If
several batches match, select the one supplying the transplant. When there’s
no destination match, any unassigned batch of the same crop or cultivar can be
linked explicitly.

Plan uses chosen, scheduled, or recorded transplant dates to suggest dates for
the seedbed batches supplying those transplants. In the transplant calendar,
assign plants to a date to make it part of the plan. The seedbed calendar
highlights the selected batch’s suggested sowing date with a thick border.
A sowing date can trigger a readiness warning for transplanting. Changing the
outdoor date updates linked calendars and flags dates that fall outside the
new recommendation. You can still choose a date manually.

Plan estimates the seedbed sowing window for each crop or cultivar by counting
back from the transplant date using the
maximum and minimum growing times. When a sowing batch supplies multiple
transplants in the draft, its calendar looks for days that fit the transplant
dates you’ve chosen. The suggestion uses the regional sowing window and the
same moon and weekend preferences. On a transplant date that uses home-grown seedlings,
**Open sowing** shows the linked batch, **Use existing sowing** links another,
and **Plan sowing** adds a new batch without a date to the crop’s **Seedbed
sowing** card, where you choose its date.
Confirm activities separately with **Schedule** or together with **Schedule activities**.

Plan adds activities automatically from draft editor changes. Use **Add
activity** to enter work manually. **Remove from draft** stages an activity
removal. Undo it before saving, or choose **Save draft changes** to apply it.
Removing the activity for an existing bed move restores its recorded position.
Removing the activity for a newly added bed deletes the bed. Changes to
planting and mulch revert to the corresponding recorded values.

Removing a manual sowing takes its seeds out of the draft seedbed. In **Seedbed
planning** it asks first, as it is saved at once. The crop can
still be transplanted using available seedlings. Plan lists the crops and the
seeds to remove. Undo the removal or choose **Save draft changes** to update the
draft seedbed. Review the refreshed activities before scheduling.

Removing a transplant batch returns its positions to the pool you can schedule.
**Remove from draft** on a transplant, once saved, takes that crop out of the
draft area with its seedbed link, and an area left with no crop or mulch is
removed. To change the crops planned for the area in any other way, edit the
draft layout.

Catalogue administrators can set the minimum and maximum number of days from
sowing to transplanting. Cultivars inherit both values unless they specify their
own range. A range has both ends or none; the database refuses one end alone. The starter ranges come from the growing-time estimates in
[Rutgers Cooperative Extension FS787, Table 3](https://extension.rutgers.edu/fs787).
Adjust the ranges for local conditions and check seedling readiness before
transplanting.

### Turns of a staggered planting

The turns of an area [planted a part at a time](areas.md#staggered-planting) are dated one after
the other (`src/domain/activities/turnTiming.ts`):

- The first goes on the first weekend of the transplanting season still ahead, not in its
  middle, to leave room for the others.
- Each next one follows the day of the turn before, whether done, scheduled, chosen or suggested,
  by the days between turns, on the nearest weekend within 3 days. The days between turns come
  before the moon the crop prefers, which the calendar still shows.
- A turn that falls after the season goes to the next season of the same year, as lettuce that
  skips the summer. With none, it has no date, and the card says how many turns fit.
- A turn already late goes on the coming weekend, and no two turns share a day.
- A crop the regional calendar does not list has no season: its turns after the first follow the
  days between turns alone, and name no regional window.

The days between turns are those of the area, else those of the cultivar or crop in the catalogue.
They are indicative: they know nothing of the local climate and soil, nor of how fast the plants
grow this year.

## Choosing plants and green manure

Choose an area in Advice to see the crops and seed mixtures for it: a click on
the drawing opens the area's fields, except on a phone. A crop is offered
without its cultivars, which are chosen in the area's own fields. A line says the
name and the months it goes in, of planting out or of sowing where it grows,
whichever opens first, and of the seedbed for a crop with neither. Opened, it
explains seasonal timing, known rotation and companion benefits and cautions,
and row fit where spacing is known, the warnings first; then the dates of each
way of starting it, and **Before planting**: its days in the seedbed, its turns,
the wait for its family, its base dressing and its planting depth. Garden planting advice uses direct-sowing
and transplant windows; green-manure mixtures and what is already sown broadcast
use direct-sowing windows. Row crop cards can display seedbed-sowing windows as
additional guidance. The Seedbed page shows seedbed-sowing windows for linked
crops. Explicitly empty calendar entries are unavailable activities; missing
entries remain unknown. Month ranges include their endpoints and may cross
December.

On ground sown broadcast, as after a green manure, a crop offers **In rows** and,
when it can be sown directly in the season, **Broadcast**. A crop without planting
distances, as the green manures are, offers **Broadcast** only. Rows stay rows;
the area editor changes the method of any area.

The line of what the draft has in the area already says **Already in the draft**,
with the same reasons as any other, and in a mixed area the spacing warnings of
its pattern. Its button is off, as there is nothing to change, except on ground
sown broadcast, where the crop can still be put in rows.

A green manure is judged as one mixture. Its season is said once, and no reason
or warning names one of its crops: no companions, no same-family caution, no
fit. How to grow it is read on the recorded garden, not here. The seed weight of
each crop is still worked out in the area's fields and in the sowing work, as the
seed has to be measured.

Notes about the advice itself are shown in two places: where the garden is (no
region set, or no calendar for it) under the season, and the rest (a mixed
pattern that cannot be laid out, a pattern crop that is gone) above the ideas.

An explicitly unavailable calendar removes the Apply action. Other warnings are
shown when you review the choice, and ordinary draft validation still applies.

**Use this crop**, **In rows**, **Broadcast** or **Use this mixture** changes the
working plan, preserving area identity, geometry, and mulch. Existing validation
and autosave still apply. Broadcast sowing requires an explicit sowing density
before it can save. Suggestions never record work as completed. An area must be
selected or added before applying planting choices.

## Groups of ideas

There is one line for each crop and one for each mixture. A crop is in one of
four groups:

1. **Recommended**: in season, without a caution, and favoured by the rotation or
   a companion.
2. **To try**: up to three crops never grown in the garden, in season and without
   a caution, each of another family, families never grown first.
3. **Fine here**: the others without a caution. Closed while one of the groups
   above has something.
4. **Better not**: those with a caution, such as a rotation, companion,
   same-family, calendar or fit warning. Closed, with the reason on each.

The mixtures have a group of their own after these, **Green manure**, and the
line of one better not sown says so.

In a group what the draft has in the area comes first, then the crops grown
before; then season, missing season or spacing data, favourable rotation and
companions, and name. A closed group that holds what the draft has is open. Each
group shows five lines, and **Show more** the rest.

## Crops of the same family

Different crops of one botanical family within 2 m of each other in the same bed are a caution, as
they share pests and diseases (`RELATIVES_DISTANCE_CM` and `domain/advice/cropRelatives.ts`).
The distance is the shortest way between the ground of the two crops, edge to edge: their whole
areas, or their own rows and sections in an area that mixes crops. 2 m itself is still too close.

- Areas of the same crop are one planting, whatever their cultivars: no caution.
- A pair whose companion rules say it goes well together is left out. A rule that is a caution,
  or no rule at all, keeps it.
- Crop ideas compare each choice with the plan of the bed as it is being edited, not with the
  records, so moving or removing the neighbour in the draft is enough. One reason names the
  family and the crops, and places the choice below those without cautions.
- Bed summary lists, for each family, the crops that have a relative too close.
- Other beds do not count, nor do living mulches.
- Green manure takes no part, neither its crops among themselves nor beside another area.

The caution never blocks a choice or a plan.

## Replacing one crop in a mixed pattern

In a mixed area's **Advice**, choose **Replace crop in** to target a numbered row
entry or section. **Replace this crop** changes only that entry's saved crop,
which goes in without a cultivar. Repeated occurrences of the same sequence entry change
together; separate entries containing the same crop retain their own references.
Selecting the target is write-free and its stable ID follows reordering.

The replacement retains every entry ID, chosen plant distance, row direction,
row count, target row distance, section proportion, area bound, clearance override
and mulch layer. It also requires the complete plant positions and counts to
remain identical. A crop that needs different geometry or leaves fewer than two distinct selections has no Apply
action. Adjust the pattern in Areas when a layout change is wanted. Incomplete
patterns must be completed before applying replacement suggestions.

Catalogue distances remain advisory: the shortlist and current selection explain
when retained plant, row or transition gaps are below captured recommendations.
Missing reference spacing remains unknown while valid chosen distances can be
retained. Green-manure mixtures remain a whole-area method change through Areas.

Rotation evidence covers only the chosen section or the union of that entry's
row strips, including repeated rows. Crop ideas check companions against the
crops the draft has elsewhere in the same bed, including the other entries of
the pattern. Green-manure areas are not among them, and a seed mixture gets no
companion reason.
Bed summary calculates its own companion advice from the current row plan. Care
details follow the selected entry.

Applying a replacement is one normal autosave and Undo/Redo step. Suggestions
captured for another target or an older pattern are rejected and recomputed.
Opening advice, changing targets and choosing another season never change saved planting,
record completed history or regenerate existing activity text.

## What history establishes

Ground coordinates combine each recorded bed's position with its area's
position. Rotation evidence follows that ground through splitting, resizing,
bed movement, deletion, and replacement, regardless of IDs. Touching edges do
not overlap. A rotation reason says on what part of the target its crop was, and
a crop that covered less than a tenth of it is no reason. Each seed-mixture
component contributes to crop history.

A green manure is turned in for the next crop, so it makes no wait and does not
hide the vegetable grown before it. A rotation rule in its favour still counts,
and a crop after a green manure of its own family carries a note that is not a
caution, where its family has the tick **Note its green manure before its own
crops** in the [catalogue](catalogues.md) (`plant_families.green_manure_note`,
read from the reference tables by the family's id in
`domain/advice/rotationReasons.ts`): the sample catalogue has it on for the
brassicas. A family without the tick has no note, whatever its name, and
neither has advice worked out before the reference tables are loaded. Neither
names the crops of the green manure.

Only completed, nondeleted records on or before the day the advice is for participate.
Each record supplies its saved scene of the whole garden. Unchanged
checkpoints extend one crop observation rather than creating new sowing events.
The latest preceding crop is resolved independently for overlapping portions.

Snapshot dates describe observations, not inferred sowing or harvest dates.
An unchanged last state may still contain a crop: verify availability before
replacing it. Where a subsequent record removes a crop, that record supplies a
conservative upper bound for rotation intervals. An open observation has no
known removal date. Missing crop history never establishes safe rotation.

Rotation relationships prefer cultivar, then crop, then family specificity;
equally specific conflicting rules resolve to caution. Catalogue rotation
intervals also check recent same-family observations. No default interval is
invented when none is supplied.

When no explicit rule matches a candidate and recorded predecessor, matching
family IDs produce an automatic rotation caution. This is the same calculated
own-family default shown in catalogue Avoid after. Explicit family/crop/cultivar
rules take precedence, including favourable exceptions. Candidate families use
current catalogue references; recorded evidence retains its saved family IDs.

An applicable rotation-interval warning suppresses the duplicate automatic
family caution for that observation. Explicit rule explanations and independent
interval warnings remain visible together, so a favourable exception does not
silence a rotation interval. Automatic cautions cite the real record;
they do not create synthetic stored rules or rewrite history. Missing history
continues to mean unknown rather than safe rotation.

## Care and reliability

The catalogue's guidance is split by when it is read. What planting a crop takes
is under **Before planting** in Advice; sunlight, watering, feeding and the
months a crop is usually harvested in are under the recorded area, as
[care after planting](activities.md#care-after-planting) says. Bed preparation
suggestions use the planned footprint and recorded history. See
[preparation and maintenance](activities.md#preparation-maintenance-and-harvest).

Whether to mulch a crop is read where the layers of an area are laid and in the
plan of a draft, not in Advice. See
[Advice on mulching](activities.md#advice-on-mulching).

A calendar harvest window does not establish crop ripeness. Uncovered
or unassigned ground in the working plan is said on a line, to think of mulch or
green manure; it does not establish today's physical soil condition. Watering
and feeding are never labelled overdue without recorded activities.

The bed editor loads and works out the crop ideas only while they are open, so
the first opening shows **Loading suggestions…** for a moment. Closed and
opened again they keep the chosen season. While they are open, editing
recomputes advice locally. Work recorded, a record corrected and a record
deleted each mark the history out of date, so the evidence is read again,
and a catalogue save reloads the references. The
advice and the planner's base dressings read one shared copy of the garden's
history. Window focus reads it again only when it is more than a minute old,
never the catalogue, which every screen reads from one shared copy, and a screen hidden behind another
reads nothing until it is shown again. While a reload runs, and after it
fails, the last answer stays on screen: open sections stay open and amounts
typed in the planner are kept. See
[Loaded data](architecture.md#loaded-data).
Snapshots and reference data are paginated. Late responses are discarded after
leaving or switching gardens. A history or reference failure is said as an
alert of its own, in the bed editor and in the garden's crop ideas alike, with
**Retry suggestions**, which reads each again (in the bed editor, a catalogue
that cannot load is said once, by the editor, with **Retry references**); it does not block plan editing or turn
missing evidence into favourable advice.

Suggestions and the chosen season are not persisted. Advice is available in
English and Italian.
