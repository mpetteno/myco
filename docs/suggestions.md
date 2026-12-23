# Advice in drafts

The garden layout editor’s **Advice** sidebar shows **Upcoming work** and
**Crop ideas**. Upcoming work reviews the saved draft against recorded history
and lists unscheduled direct sowing, seedbed sowing, and transplanting.
Open **Plan activity** to schedule a single item. The header **Plan draft** button
still opens the full draft review. Crop ideas previews choices for a selected
bed and area. **Open bed Advice** carries the area and advice date into the
bed editor, where you can apply a choice.

The bed editor and focused area editor use the same advice. The current crop
and upcoming planting windows appear above the shortlist. Important cautions
are visible on each card. Expand the reasons, ground history, or care guidance
for more detail. The advice date defaults to today. Change it to plan ahead,
or choose **Today** to reset it. Historical record editors omit suggestions.

Advice uses the garden’s regional calendar, crop and cultivar guidance,
companions, rotation rules, and recorded crops on the same physical ground.
Set the region in **Garden settings**. Missing references are shown explicitly.

## What is calculated and what is saved

**Crop ideas are calculated in your browser.** The app loads catalogue
references and recorded garden history from Supabase, then evaluates the
current draft, selected area or mixed-row component, and the advice date.
Changing the layout, target or date recalculates the result using the data
already loaded. A relevant revision change or Retry reloads the inputs, and
so does coming back to the window once the history is more than a minute old. Suggestions can change when those inputs change. The shortlist,
its reasons and the advice date are temporary.

**Upcoming work** requests a fresh review of the saved draft when its inputs
change, and again on coming back to the window once the review is more than a
minute old; that read keeps the list shown, and says nothing if it fails. The server compares the draft with recorded state and the app builds
the list of unscheduled planting, seedbed sowing and transplant work with
timing and readiness guidance. Opening Advice or browsing those results
creates no scheduled or completed work.

**Use this crop**, **Use this mixture** and **Replace this crop** change the working draft and
use normal autosave. In **Plan draft**, saved unscheduled planner entries
are saved with the draft. **Schedule activities** writes reviewed work to the
calendar, and **Record done** saves completed work. See
[What Myco calculates and saves](data-lifecycle.md).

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
same moon and weekend preferences. From a transplant that uses the draft’s seedbed,
**Open seedbed sowing** takes you to its matching batch. **Add seedbed sowing**
brings the batch into a focused planner view. The shortcut fills a blank date
when a suggestion is available. You can also choose the date manually.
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
To change the crops planned for the area, edit the draft layout.

Catalogue administrators can set the minimum and maximum number of days from
sowing to transplanting. Cultivars inherit both values unless they specify their
own range. A range has both ends or none; the database refuses one end alone. The starter ranges come from the growing-time estimates in
[Rutgers Cooperative Extension FS787, Table 3](https://extension.rutgers.edu/fs787).
Adjust the ranges for local conditions and check seedling readiness before
transplanting.

## Choosing plants and green manure

Select an area to see a shortlist of crops, cultivars, and seed mixtures. **Show
more** reveals the remaining choices. Each candidate explains seasonal timing,
known rotation and companion benefits/cautions, and row fit where spacing is
known. Garden planting advice uses direct-sowing and transplant windows.
Broadcast areas and green-manure mixtures use direct-sowing windows only.
Row crop cards can display seedbed-sowing windows as additional guidance.
The Seedbed page shows seedbed-sowing windows for linked crops.
Explicitly empty calendar entries are unavailable activities; missing entries
remain unknown. Month ranges include their endpoints and may cross December.

The shortlist sorts by the following criteria in order. Each breaks ties left
by the previous criterion.

1. In season for the selected month.
2. No caution, such as a rotation, companion, calendar or fit warning.
3. No uncertainty from missing season or spacing data. Missing history, or
   portions of the target with unknown history, is shown as a notice and does
   not change the order, since it is the same for every candidate.
4. Calendar status in this order: in season, unknown, outside the window,
   unavailable. A mixture uses its least favorable component status.
5. Favorable rotation, then favorable companions.
6. Candidate name, then ID.

Notes about the advice itself come in three groups, each shown in its own place:
where the garden is (no region set, or no calendar for it) under the advice date;
the ground (the crops recorded on it, part of it with no known history, a crop
still growing there) in the ground's history; the rest (a mixed pattern that
cannot be laid out, a pattern crop that is gone) above the shortlist. Crop ideas
from the garden's Advice show every note but the crops recorded on the ground.

The first five choices are visible by default. An in-season option can outrank
an out-of-season option even if the in-season option carries a rotation
warning. An explicitly unavailable calendar removes the Apply action. Other
warnings are shown when you review the choice, and ordinary draft validation
still applies.

**Use this crop** or **Use this mixture** changes the working plan, preserving area identity,
geometry, and mulch. Existing validation and autosave still apply. Green manure
switches to broadcast sowing and requires an explicit sowing density before it
can save. Suggestions never record work as completed. An area must be selected
or added before applying planting choices.

## Replacing one crop in a mixed pattern

In a mixed area's **Advice**, choose **Replace crop in** to target a numbered row
entry or section. **Replace this crop** changes only that entry's saved crop or
cultivar reference. Repeated occurrences of the same sequence entry change
together; separate entries containing the same crop retain their own references.
Selecting the target is write-free and its stable ID follows reordering.

The replacement retains every entry ID, chosen plant distance, row direction,
row count, target row distance, section proportion, area bound, clearance override
and mulch layer. It also requires the complete plant positions and counts to
remain identical. A crop that needs different geometry, violates existing
clearance overrides or leaves fewer than two distinct selections has no Apply
action. Adjust the pattern in Areas when a layout change is wanted. Incomplete
patterns must be completed before applying replacement suggestions.

Catalogue distances remain advisory: the shortlist and current selection explain
when retained plant, row or transition gaps are below captured recommendations.
Missing reference spacing remains unknown while valid chosen distances can be
retained. Green-manure mixtures remain a whole-area method change through Areas.

Rotation evidence covers only the chosen section or the union of that entry's
row strips, including repeated rows. Crop ideas check companions against
still-recorded crops elsewhere in the same bed, including any recorded
components outside the target footprint. For a mixture they also check
relationships between its components. Bed summary calculates its own
companion advice from the current row plan. Care details follow the selected
entry.

Applying a replacement is one normal autosave and Undo/Redo step. Suggestions
captured for another target or an older pattern are rejected and recomputed.
Opening advice, changing targets and browsing dates never change saved planting,
record completed history or regenerate existing activity text. English and Italian
messages are provided.

## What history establishes

Ground coordinates combine each recorded bed's position with its area's
position. Rotation evidence follows that ground through splitting, resizing,
bed movement, deletion, and replacement, regardless of IDs. Touching edges do
not overlap. Partial overlaps are shown as a percentage of the target area.
Each seed-mixture component contributes to crop history.

Only completed, nondeleted records on or before the advice date participate.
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

Care sections show catalogue sunlight, feeding, watering, and planting-depth
guidance. The planner can suggest a first watering date from the planting date
and estimate a total when the crops share a documented rate. For mixed areas
with different rates, review the crop-by-crop guidance. Bed preparation
suggestions use the planned footprint and recorded history. See
[preparation and maintenance](activities.md#preparation-maintenance-and-harvest).

A calendar harvest window does not establish crop ripeness. Uncovered
or unassigned ground in the working plan prompts consideration of mulch or
green manure; it does not establish today's physical soil condition. Watering
and feeding are never labelled overdue without recorded activities.

The bed editor loads and works out the crop ideas only while they are open, so
the first opening shows **Loading suggestions…** for a moment. Closed and
opened again they keep the chosen date. While they are open, editing
recomputes advice locally. Returning from history reloads the
evidence, including corrected/deleted records, and a catalogue save reloads
the references. The
advice and the planner's amendments read one shared copy of the garden's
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

Suggestions and date overrides are not persisted. Advice is available in
English and Italian.
