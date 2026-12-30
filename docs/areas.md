# Unified bed areas

A row area holds a pattern: a single crop, alternating whole rows or alternating
plants within every row. [Mixed crop planting](mixed-crop-planting.md) specifies
the patterns. In Harvest crop → Plant rows,
choose Pattern, select two to eight crops/cultivars, and choose Repeat (default),
Shifted or Mirrored for within-row planting. The number of rows is independent
of the number of crops. Reorder entries and adjust their chosen plant distances;
within-row positions use the largest chosen gap on the 5 cm grid.
Incomplete or impossible edits stay in the draft while the last valid plan stays
saved. Changing to Single crop or Broadcast sowing reviews which crop to keep;
Green manure still requires a seed mixture and density.

Every crop/cultivar has a distinct colour across the whole garden, with matching
entry swatches and sequence examples. The same selection uses the same colour
in every bed, area and pattern. The palette extends beyond eight colours, and
light/dark themes share the same assignments. Colours are derived for display
without saving additional planting fields.
Single-crop areas use the same palette and solid 5 px points as mixed patterns.
Muted forest, teal, plum, slate, olive and earth shades keep the markers visible
against soil and mulch, with matching light/dark variants. Plant markers are plain, with no
outline, glow or shadow, and the drawing has no direction arrows or
crop-coloured shading. The canvas uses actual row
measurements for every pattern. Internal area separation lines also appear in
the garden overview, above mulch and below plants. Shared edges are drawn once;
the bed keeps its exterior outline. Area/bed resizing, neighbour adjustment,
splitting, Copy/Paste and Undo/Redo retain component snapshots and proportions.
Area actions offers Copy area and Paste area on all devices. Splitting restarts
the complete pattern independently in each half and requires both halves to fit.

A plan is checked and drawn along one path, in three files of `src/domain/layout`:

- `areaPlan.ts` is the model: the plan, its areas and what each
  holds.
- `patternLayout.ts` lays out the rows of an area and counts its
  plants before any point is built. Where the rows lie comes from
  `rowPositions` (`balancedAreaLayout.ts`), whatever grows in them; each crop
  is then one `spread` of its plants along the rows, so one crop and a mixed
  pattern share the same row maths.
- `areaPlanValidation.ts` holds `validateAreaPlan`, the one check
  a plan passes to be saved. It checks the plan's fields, each area and what it
  holds, then asks the layout whether the rows fit. Every crop a plan holds, in
  a row pattern or in a sowing, passes the same `validCropSnapshot`.

`previewPlan(plan, bed)` (`planPreview.ts`) is the one preview every canvas,
bed and garden summary, work text and piece of advice reads. It runs the same check on
the plan's rows and draws them (`planPreviewRows.ts`) from the same layouts,
so a plan that can be saved can always be drawn. It looks at the rows only, so
a problem in a broadcast area, in the mulch or in the plan's own fields does
not hide the plants; whether a plan can be saved stays `validateAreaPlan`'s
question. Each row area's points, row guides, occupancy regions, spacing
warnings and counts are under its id, in the plan's order, and every point and
guide is also in one list for drawing. `{ planned: true }` previews every
position of the layout, planted or not, as the clearances measure it. A
preview is kept for the plan object and bed size it was made for, so a plan is
never changed in place: a change makes a new plan. The measurements
(`areaMeasurements.ts`, `areaGapMeasurements.ts`) read one area of a preview,
and `plantTotalsByCrop` counts plants and areas by crop for both summaries.

A bed has one `areaPlan` document. The editor always saves format 6, and the
database accepts no other version:

```ts
{ version: 6, respectAreaSpacing: false, areas: PlanArea[] }
```

A row always holds a `pattern`, in the editor as in the saved plan; a row of
one crop holds a `single` pattern.

Every area has a stable ID, rectangle in bed coordinates, purpose
(`crop` or `green_manure`) and an ordered `mulch` array. Its planting `kind` is:

- `rows`: a `pattern` holding one crop/cultivar snapshot or several, with the
  direction, chosen row count and row spacing. Uses the shared row geometry, the
  captured crop border distance and optional per-edge `clearancesCm`. Rows always use
  Harvest crop purpose.
- `broadcast`: a crop/cultivar or mixture snapshot, density and density unit.
  Density always uses `g_m2` (grams per m²), for crops and mixtures. The editor
  shows g/m² on the density field and has no unit selector. Quantity is density
  × area in m². Mixture component weights use the saved percentages.
- `unplanted`: bare prepared ground (`prepared: true`, purpose `crop`), which
  can retain mulch. A layout or preparation activity can establish the footprint
  before planting is recorded, and removing a planting in Plan draft can leave
  one in the draft. The area editor has no control that creates this kind.

Recorded row areas can also carry occupied-position IDs
(`occupiedPlantPositions`, each `row:crop:column`). Partial transplants
and plant outcomes use those IDs to retain the original pattern while showing
the plants present in the recorded area. While some plants of an area stand, each place without
one, not planted yet or cleared, is drawn as a faint ring (`emptyPlaces` of the preview), and
**Area details** counts them. An area with no plant left shows none.

Beside the fields every area has (`id`, `name`, `kind`, `purpose`, `mulch`, the optional `mulchByLayer` and
its rectangle), each kind holds only its own, and the app and the database
refuse any other: `rowDirection`, `rowCount`, `rowSpacingCm`, `pattern` and the
optional `maxPlants`, `succession`, `clearancesCm`, `occupiedPlantPositions`, `spentPlantPositions` and
`removedPlantPositions` ([Spent plants](#spent-plants)) for `rows`; `sowing`,
`density` and `densityUnit` for `broadcast`; `prepared` for `unplanted`. A
sowing density is above 0 and at most 1,000,000 g/m². Only drafts have
`succession` and `mulchByLayer`: a record refuses them, and scheduling leaves them out.

**Green manure** always uses a seed mixture with broadcast sowing. Broadcast sowing can also use Harvest
crop purpose. A
mixture is a separate catalogue composition of crops/cultivars, rather than a
botanical hierarchy level. Seed mixtures are used only for Green manure.

## Patterns and separate areas

Use **separate areas** for spatial crop blocks. Separate areas have independent
rectangles, row settings, crop clearances and mulch, and each area's border
clearances apply at its own edges.

Use separate areas for carrots followed by an onion block, or crop blocks whose
row count, direction, dimensions or mulch need to differ. Use within-row planting
for carrots and onions alternating plant by plant in the same rows. A pattern is one area; separate
rectangles are one each.

## Area numbers

An area is known by its id and shown by its number, "Area 2": its place among the areas of its
bed, which follows the drawing. A bed as wide as it is long, or wider, counts from the left, and
areas that start at the same distance from the top. A longer bed counts from the top, then from
the left. A view turned to fit a phone turns the numbers with it.

- `src/domain/layout/areaOrder.ts` puts the areas of a plan in this order after every change in
  the bed editor (`bedPlanState.ts`) and in the garden (`gardenEdits.ts`), so the position in the
  list is the number wherever an area is named.
- `private.areas_in_place` keeps the same order in every document the database stores: drafts,
  records and the drafts frozen in planned work.
- The texts the app writes for the work of an area do not hold its number. The title, the recap,
  each instruction written from the plan and the title of the record that completes the work hold
  a mark where the number goes, `{#}` (`AREA_MARK` in `src/domain/activities/areaMark.ts`):
  "Plant lettuce · Bed 1 · Area {#}". The numbers are data beside the text: `areaNumbers` on the
  activity and on its record, `area_numbers` in the database, "3" or "2–4, 6".
- Every place that shows such a text shows it through `withAreaNumbers(text, numbers)`, of the
  same file, which puts the numbers where the mark is: the calendar, the plan of a draft, the
  list of activities, the forms, the notices and the refusals. The calendar feed does the same
  on its side (`titleWithAreaNumbers` in `supabase/functions/calendar-sync/ical.ts`). No text is
  read for a number: a title that says "Area 8" in a person's words is left as it is.
- The `area_numbers` migration keeps the numbers whenever the areas change: planned work follows
  its draft, and completed work the garden as recorded last. The work keeps its version, as no
  text changed. An area that is gone keeps the number it had last.
- A mulch, a planting or a removal of plants that several areas share names them all, those in a
  row by the first and the last: "Areas 2–4, 6", or "Aree 2–4, 6" in Italian (`areaNumbers`,
  `private.area_numbers`). Its numbers follow the areas like the others, unless one of its areas
  is gone.
- A draft's plan shows its rows with the numbers of the draft's drawing, which may have areas the
  garden does not have yet (`workAreaNumbers`, `rowAreaNumbers` and `planItemTitle`; work
  already on the calendar through `reviewInPlace` in `src/domain/activities/planReview.ts`).
- A field shows the text with its numbers, and that is what a person edits (`shownTexts`). A text
  left as it was shown is saved as it was written, with its mark; a changed one is saved as
  typed, and from then on says the number the person wrote (`typedTexts`). A person who types
  the mark itself gets the numbers of the work in its place wherever the text is shown.
- A text too long to be saved whole is cut as it is shown and saved without the mark
  (`markedText`), so that what is shown is what the limit allowed.
- An instruction for the layout work of several areas, and a line of shared work that names one
  of its areas, write the numbers the areas had when it was written.
- Everywhere else the numbers of several areas are a list in the person's language, lowest
  first: "areas 1, 2, and 4", or "aree 1, 2 e 4" in Italian (`areaNumberList`). The summaries of
  mulch, the place of a care or of a base dressing and the advice on mulch say them so.

## Editor

Use **Add area**: its fields open in the **Areas** panel (on a phone, choose
**Edit area**). Row direction (**Rows run**), **Number of
rows** and target row distance appear before **Pattern** where applicable, for
both single and mixed planting. The controls share one
**Purpose** selector first. For Harvest crop, the **Planting method** selector
below it offers **Plant rows** or **Broadcast sowing**. Green manure uses broadcast
sowing automatically and hides the method selector. Area names automatically
use the selected cultivar name, crop name when no cultivar is selected, or seed
mixture name. There is no Area name field. Choose planting settings and optional
mulch layers. Crop planting has a
**Crop** field, which finds a crop by its name or its family's, and a **Cultivar
(optional)** field with the cultivars of that crop. A saved cultivar remains visible if later removed from
the catalogue. Under them a **Format (optional)** field says which kind of seed
or plant goes in the area (F1, grafted, organic): it offers the
[formats](catalogues.md#formats) the catalogue lists for the cultivar or, when
the cultivar has none of its own, for the crop, and is disabled while there are
none. Choosing a format changes nothing else of the area, its distances
included. Choosing another crop or cultivar keeps the format while the new
choice offers it and drops it otherwise; a format the catalogue no longer lists
stays on the area as a saved reference. The format is part of what is planted,
as the distances are: changing only the format of an area already planted
proposes its planting work again, and a mistake in a recorded one is fixed with
**Correct record**. Plant totals, colours, the seedbed and the statistics go by
crop and cultivar, so two formats of one cultivar count as the same plant.
Green manure shows only a **Seed mixture** selector, which has no format. Harvest
areas have the **Crop**, **Cultivar** and **Format** fields alone, with no sowing-material
selector. Seed mixtures are exclusive to Green manure. Switching from a mixture
to Harvest crop clears its density so a crop-specific rate can be entered.
If a crop is available, new areas begin with its row settings. With only seed
mixtures available, they begin as Green manure broadcast drafts requiring a density. A crop or
mixture must exist before an area can be created. Choosing Green manure switches
rows to broadcast sowing; choose Harvest crop before selecting rows again.

Switching method keeps the rectangle, purpose and mulch; its label follows the
planting selection. Newly selected
broadcast sowing requires an explicit density before it autosaves. Seed mixture
proportions are edited only in the shared catalogue; the area shows its captured
composition and calculated weights. A changed catalogue does not update saved
snapshots; selecting a catalogue entry again adopts the current revision.

**Focus area** or a desktop double-click enlarges an area within the bed page.
Neighbouring areas remain visible and selectable. Scrolling, with two fingers on a
trackpad or with the mouse wheel, moves the view. A pinch, the wheel with Ctrl or
Cmd held, or **Zoom in** and **Zoom out** zoom; wheel zoom follows the pointer and
pinch follows the fingers. Turn on **Pan view** to drag the view with a mouse or one
finger; on a touch screen two fingers can zoom and pan together. With the focus on
the drawing, Shift and the arrow keys move the view and + and - zoom. **Fit bed**
restores the full bed. These view changes never save geometry or add undo steps.

**Area position & size** edits the rectangle in bed coordinates. **Plant
clearances** sets the distances from that rectangle’s edges to the centres of the
outermost plants.
Top, Right, Bottom and Left follow the bed axes regardless of view rotation or
row direction. Each uses 5 cm increments and starts at the saved border
distance of the crop (15 cm when the snapshot has none). It can be set wider or
narrower, down to 0, which puts the outer plants on the edge itself; two
neighbouring areas both at 0 can then have plants on the same spot. Emptying a
field gives that side its starting distance back.
The controls show actual gaps, which are larger only for a row or a plant alone.
They and the bed summary measure the planned layout, every position, whether
planted or cleared; when a row of the bed cannot be laid out, neither
shows a value.
Reset clearances removes all overrides. Broadcast sowing still uses the full area.

Canvas guides between neighbouring row areas show the full gap between facing
plants, combining both actual border clearances and any empty space between
area edges. Thus 15 cm + 25 cm is shown as 40 cm, whichever area is selected.
The clearance fields still show the individual area's values. Both bed axes,
partial shared edges and multiple neighbouring areas are supported. Guides do
not pass through an intervening area or treat corner contact as a shared edge.

A row area's optional overrides use `clearancesCm: { top?, right?, bottom?, left? }`
in cm. Moving, resizing, splitting, copying and Undo preserve these values;
resizing never scales them; it changes them only to keep
[locked plants](planting.md#locking-the-plants-of-an-area) in place. Crop changes retain overrides, whatever the border
distance of the new crop. A changed catalogue keeps saved choices
and clearances. Invalid edits remain drafts; the last valid plan stays saved.
The database validates the same field: only row areas may carry it, and each
value is a multiple of 5 cm, from 0 up.

Desktop controls stay beside the canvas. Phone controls overlay it and close
when focusing an area. A bed opens with no area selected, unless it was opened
for one.
Selection, resize controls, measurement warnings and save feedback do not resize
or recenter the canvas. Focused areas keep their camera during edits and resize previews.
**Advice** opens separately from Areas, Summary and bed Settings.
It keeps its planning season across panels, and a suggestion applies only when chosen.

The side panel is one reducer (`layout-editor/bed/utils/bedPanel.ts`): its tool
(Summary, Settings, an area's fields, a form for
[several areas](#several-areas-at-once), or Advice), whether it is open, closed or
follows the screen width, and the advice view; `bedPanelView` gives everything
the page reads from it. Pressing the tool that shows closes the panel. Selecting
an area on the canvas opens its fields, from Advice as from the Summary, but not on a phone; there the help of the
drawing does not promise that Enter opens them (`choosingOpensFields`), and the toolbar offers **Edit area**. The area chosen is read
aloud ("Area 2 selected: Carrot, 2 rows"), as is a bed on the garden's drawing
(`SelectionStatus`).
The removals of the bed editor, each with its Undo message and the place of the
focus, are in `useBedRemovals.ts`.
Every deselection (Escape, Delete, Undo, Redo, removing every area) leaves an
area's fields for the Summary, so the arrow keys to another area never bring
them back. The plan, its Undo history (the last 20 steps), the selected area,
the area showing resize handles and the last action's problem are a second
reducer (`bedPlanState.ts`), with one event per operation: an added area is
selected with handles and a pasted one without; selecting another area hides
the handles; Undo and Redo keep a selection whose area is still there; across a
resize from Settings each plan keeps its bed size, so Undo and Redo save the
plan and the size together. The reducer also keeps the plan the garden last
took. The action that makes a new plan saves it at once when it fits the bed,
and shows the garden's answer; a plan that does not fit, or that the garden
refused, stays unsaved until the next change, or Undo and Redo, tries again.
While it is unsaved, Back and closing the tab ask first, and the garden editor,
signing out and a correction ask the bed page through its handle
(`BedPageHandle`) whether its plan is unsaved. `useBedPage` puts the page
together for `BedPage` to draw, and stops a resize while rendering once the
editor is hidden or left for another screen.
The editor hands each part the slice it reads: `useBedEditor` gives the plan as
shown, the catalogues, what the advice is for, Undo and Redo, leaving and the
changes, and `useBedPage` adds the crop ideas, the side panel, the message a copy or paste left, and the
groups of the header, the canvas and the inspector. While an area is moved or
resized on the canvas, the canvas applies the change once, to the neighbours a
resize pushes too, and the plants and the measurements follow that one result;
the areas are drawn from it while a resize handle is held, and a moved area is
dragged as it is. With nothing in progress the canvas draws the plan's own
preview.

Mulch belongs to the area and has no independent rectangle. Zero to eight layers
run bottom to top; deleting the final layer is allowed. The top layer renders
across the area with 5 cm clearance around individual row plants. Broadcast
areas render as a filled surface, without fabricating individual plant positions.
Seed quantities appear separately from row plant counts in the bed and garden summaries.

The 5 cm grid, non-overlap, neighbour resizing, autosave, pending-save navigation
and invalid-draft protection apply across all methods. A bed holds as many areas as fit in it. Resizing rows must preserve their clearances and chosen row counts;
broadcast areas can shrink to a 5 cm rectangle. Splitting copies
content but creates independent area/layer IDs, and shares a [maximum number of
plants](planting.md#maximum-number-of-plants) between the halves. Resizing changes seed quantity
without changing density or mixture composition.

Resizing a bed scales all its areas on the 5 cm grid, including their shared
edges and attached mulch. Garden handles and numeric bed settings use the same
rules. Plant snapshots, IDs, chosen row counts, spacing and sowing density stay
unchanged; plant counts and seed quantities follow the resized areas. Resizing
stops before an area loses the minimum space for its plants and chosen rows.
Areas are judged by their full layout, not by what is in the ground: a row area
whose layout holds no plants does not stop a resize. A row area that records which
positions are planted keeps its size; prepare it before resizing the bed.
The bed and area geometry save together and Undo/Redo restores the full snapshot.
In the bed editor, a resize from Settings is one Undo step: Undo restores the
size and the areas together, and earlier steps stay available. A resize that
leaves the plan unchanged (a bed with no areas) is undone from the garden.

The area settings pane contains fields, action controls, short hints and
validation messages. Seed totals and saved mixture component weights are read-only fields;
missing required selections and row-spacing warnings remain visible.

A value that cannot be saved is marked at its own field, which says what to
enter (`domain/layout/planFieldProblems.ts` names the fields, in the order they
are shown). While a number is typed its reason waits until the field is left; a
field that the app left without a value, such as the crop of a new mixture, says
so at once. The red bar over the drawing gives one line each to a catalogue that
failed to load (named, with Retry beside it), the last refused action, and why
the plan is not saved: what belongs to no field, such as rows that do not fit,
or the area and the field to correct while that field is not on the screen. It
is a polite status, and on a phone the panel that covers the drawing shows it
too. Leaving with a value to correct asks first, and the question names the area
and the field; **Keep editing** opens the area's fields and goes to it.

The forms for a position or a size round to 5 cm and say which measure they
rounded; a measure they refuse is marked at its field, and nothing is saved.

## Several areas at once

Four tools beside the drawing change several areas together: **Mulch several areas** lays
[the same layers of mulch](mulch.md#the-same-layers-on-several-areas) on them, **Several
areas in turns** starts or ends their [staggered planting](#staggered-planting), and **Remove the
plants** and **Take off the mulch** clear them:

- **Remove the plants** leaves each area in its place as bare ground, under its name and its mulch
  (`withoutPlants`). Only planted areas can be chosen. When an area chosen has
  [spent plants](#spent-plants), **Which plants** asks whether all the plants go or only those dead
  or at the end of their cycle.
- **Take off the mulch** takes every layer away and leaves the plants. Only mulched areas can be
  chosen.
- Both are for drafts only, as the turns are, and both become
  [preparation work](activities.md#clearing-mulch-and-plants) in the plan.

- A tap on an area of the drawing chooses it, with an outline, and another tap leaves it out.
  On a computer, a click with Shift, Ctrl or Cmd held on a second area starts choosing with the
  selected one, for the tool used last. The panel has **All areas** and a list of them, closed on a
  computer, where the drawing shows those chosen, and open on a phone. There
  Shift and a click tick, or clear, every area from the last one pressed.
- Going from one tool to another keeps the areas chosen, those the other tool can change.
- On a phone the drawing shows first, and the button under it, which counts the areas chosen,
  opens the form.

What is applied is one change: one Undo, also offered in the message that follows, takes it back
from every area. Escape, the button or closing the panel stops choosing and changes nothing; on
a phone, closing the panel goes back to the drawing with the areas still chosen and the form as
it was.

None is selected, moved or resized meanwhile: the areas chosen are the page's
(`layout-editor/bed/hooks/useChosenTogether.ts`), and the plan knows nothing of them until the
change is applied.

A fifth tool, **Plant empty places again**, works the same way on places instead of areas
([Planting empty places again](#planting-empty-places-again)).

## Transplant or direct sowing

In a draft, **How it is planted** under each crop of a row area says how that crop goes in:
**Transplant**, as every crop starts, or **Direct sowing**, along the rows of that crop and at the
places the drawing shows. An area of alternating rows can so have one crop sown and the other
transplanted. It is the **Planting method** of the crop's card in Plan draft
([Each crop by its own method](mixed-crop-planting.md#each-crop-by-its-own-method)): both read and
write the links of the draft's seedbed ([Seedbed](actual-state.md#seedbed)), a link for a crop that
is transplanted and none for one sown in place.

- The choice is one change of the garden (`crops-established` in `src/domain/gardens/gardenEdits.ts`,
  `withCropMethod` in `src/domain/seedbed/cropMethods.ts`), saved with the draft. It is not a step of the
  bed's own Undo: choosing the other method takes it back. A link that stays is not written again, so
  it keeps what the planner marked on it.
- A crop newly chosen joins as a transplant, whatever the crop before it was. While the plan shown is
  not saved the field waits, and shows a crop the draft does not have there yet as the transplant it
  will be (`cropMethod`).
- A crop that grows in that area of the garden as recorded has no field, as the draft plants nothing
  of it (`standsAsRecorded` in `src/domain/layout/standingPlants.ts`); it has one once the draft has a
  plant at a place that is empty there ([Planting empty places again](#planting-empty-places-again)).
- In an area [planted in turns](#staggered-planting), sowing its last transplanted crop in place first
  ends the turns, as a step of the plan that Undo takes back with the turns and the transplants of
  every crop (`bedCropMethods.ts`). Turning the turns on links every crop of an area that has none
  linked.
- Work of the crop that is already on the calendar or done stays what it is: a transplant scheduled
  before the crop was switched is still a transplant, and Plan draft has a sowing only for the
  places that are left. Moved back to the draft, it is planned by the method chosen.
- There is no such field while a record is corrected, nor on a broadcast area, which is sown.

## Staggered planting

**Plant in turns**, under the maximum number of plants of a row area, plants a part of the
area now and the rest later in the season, to harvest over a longer time.

- **Turns** is how many times plants go in, from 2 to 52. It starts with the number the
  [catalogue](catalogues.md#crops-cultivars-and-reference-guidance) has for the crop, else 3.
- **Between turns** is the days from one to the next. Left empty, the area uses the
  days the catalogue has for the crop, shown in the field. With neither, the turns after the first get no suggested date, and the
  field says so.
- **Lay the turns the other way** makes them follow each other across the area instead of along
  it, so the turns that were rows are columns, and back.
- A line says how many plants go in at each turn, and the drawing shows on every plant the
  number of its turn.
- A ↻ stands before the area's name on the drawings, and the bed's summary and the bar above the
  drawing say in how many turns it is planted.

The plants are shared out in equal parts, the first turns taking one more when they do not
divide. The turns follow each other along the longer side of the area, or along the shorter once
laid the other way, so plants of one age stand together. Each crop of a mixed pattern is shared out on its own, so every turn has all
the crops. There are never more turns than plants. `src/domain/layout/succession.ts` does this.

**Several areas in turns**, beside the drawing, gives the same turns to the areas chosen
([Several areas at once](#several-areas-at-once)). Each is planted in turns by itself, and the
list of the areas says how its plants are shared out. The form starts empty: **Turns** and
**Between turns** then stand for the numbers of each area's own crop, and the form names the areas
whose crop has no days. The drawing shows the turn of every plant, as entered so far, before
**Apply** changes anything. **Plant all at once** ends the
turns of the chosen areas that have them. A broadcast area has no turns and cannot be chosen.
While a record is corrected there are no turns, and no such tool.

It is for seedlings, bought or from the seedbed. Its crops are a **Transplant** in Plan draft, and
choosing **Direct sowing** there, or [in the bed editor](#transplant-or-direct-sowing), turns it off; in an area with several crops, only once the last
of them is sown. A crop sown beside others in turns goes in all at once. Turning it off
leaves the area as a transplant, with the plants left in one. A place stays free once its plant
is harvested: the draft [follows the garden](actual-state.md#open-drafts-follow-the-garden), so no
later turn fills it unless the draft [plants it again](#planting-empty-places-again).

It is saved as `succession: { turns, intervalDays?, turned? }`, where `turned` is only ever `true`. It says how the draft goes about the
work, not how the area is planted: changing it proposes no work on an area already planted, and
no record has it. [The plan](activities.md#staggered-planting) has the turns and their dates.

Actual state shows the turns all the same. It draws on the recorded garden the turns of the
garden's drafts: for each area, those of the open draft changed last that holds it, or else of
the closed draft changed last. They are drawn and never saved with a record
([Turns drawn from the drafts](actual-state.md#turns-drawn-from-the-drafts)).

## Spent plants

A plant marked dead or at the end of its cycle in Actual state
([Record pickings, harvests and plant losses](activities.md#record-pickings-harvests-and-plant-losses))
stays where it grew until work takes it out. The recorded area says which
(`spentPlantPositions`, a state `dead` or `finished` for some of its occupied positions), and
`src/domain/layout/spentPlants.ts` holds the rules:

- On every drawing a dead plant is a small cross and one at the end of its cycle a faded dot with
  an outline, both in the colour of the crop (`plantingMarksDrawing.ts`). An empty place stays a
  faint ring.
- A number of plants counts the living ones. Summaries add **3 dead · 10 at end of cycle** beside
  it, by crop and cultivar (`spentText`), and the garden totals count the living only.
- A draft holds no marks. It shows those of the garden recorded today, for an area with the same
  rows and size (`withRecordedMarks`), so marking a plant never changes a draft and proposes no
  work.
- **Remove the plants** with **Only those dead or at the end of their cycle** writes the places it
  frees in the draft (`removedPlantPositions`, `withoutSpentPlants`). They are empty places from
  then on, the other plants stay, and one Undo takes it back. An area with no such plant cannot be
  chosen, and one whose plants are all spent is cleared whole.
- Changing the crop or the rows of the area drops the list (`withStandingPlants`): the planting is
  new.

Plan draft makes work of it, [**Remove 3 plants**](activities.md#clearing-mulch-and-plants).

## Planting again after a harvest

A final harvest, or plants taken out, leave a recorded area with its rows and the positions
still planted (`occupiedPlantPositions`), none once everything is out. A draft
made from that record starts the same way, and `withStandingPlants`
(`src/domain/layout/standingPlants.ts`) says what a changed planting leaves
standing:

- In an area with no plant left, any change to the crop or the rows is a new
  planting: every position is planned.
- In an area with some plants left, a change of crop is planned in full, while a
  crop of a mixed pattern that stays keeps its plants and its gaps. New
  distances alone keep the plants recorded.

The comparison is with the plan last saved, so an unfinished change drops
nothing. A correction of a record skips all this: its plants are those that stood
that day, whatever crop they are corrected to. The database lets another crop be
transplanted into an area with no plant left, and refuses it while some stand.

An area planned again with the same crop in the same rows is no change, so Plan
draft proposes no work for it. **Plant this area again**, among the area's actions, is for that. It puts
in its place one like it that is still to plant, with the same crops, distances, mulch and turns
(`replantedArea`), and Undo brings the recorded one back. Plan draft then has the
[clearing](activities.md#clearing-mulch-and-plants) of the recorded area, the layout work for the
new one, its mulch and its planting. The history does not change. The button shows for an
area the garden recorded today has planted. A record holds no turns, so a draft made from one
has to be given them again.

## Planting empty places again

A place whose plant was harvested or taken out is empty in the recorded garden, and in the open
drafts, which [follow the garden](actual-state.md#open-drafts-follow-the-garden): a faint ring on
the drawing while other plants of its area stand. A draft says where it has a plant
(`occupiedPlantPositions`, absent when every position has one), so an empty place proposes no
work.

**Plant empty places again**, beside the drawing of a bed in a draft, plans a plant at some of
them (`src/domain/layout/emptyPlaces.ts`, `layout-editor/bed/utils/replanting.ts`):

- A tap on a ring chooses it, and another leaves it out. The places can be of several areas.
  **All the empty places** takes those of the areas touched, or of the whole bed while none is,
  and **None** leaves them all out.
- **Plant 3 places again** is one change (`withReplantedPlaces`), with one Undo, also offered in
  the message that follows. On a phone the drawing shows first, and the button under it, which
  counts the places chosen, opens the form.
- A place whose plant the draft takes out, while the plant still stands in the garden, is not
  offered (`replantablePlaces`): it is taken out first. Planting again a place the draft took a
  plant from brings that plant back.
- Plan draft then has the planting of those places alone (`cropPositions` in
  `src/domain/activities/transplantPositions.ts`): a **Transplant**, as a seedling goes in an
  empty place, so the crops of the area are linked to the seedbed if they were not
  (`withTransplantLinks`). Choosing **Direct sowing** on its card makes it a sowing. In an area in turns they are shared among the
  turns the draft has left; they are one transplant when none is left, or when the plants that
  stand were not put in by a transplant of this draft.
- The tool is off while the bed has no empty place, and there is none while a record is
  corrected. An area with no plant left shows no ring: **Plant this area again** is for that.

## Persistence and history

`Bed.areaPlan` is the only place a bed's planting and mulch are saved. Transient
projections reuse the row geometry and mulch rendering code; they are never
persisted. The app writes no other planting or mulch field on a bed; the
database checks `areaPlan` and ignores a bed field it does not know. Garden resizing and copy/paste also validate and
preserve the areas. [Database](database.md#layout-documents) describes the
whole layout document and where it is stored.

The [paired green manure workflow](activities.md#green-manure) schedules sowing
and cutting as separate activities. Recording the scheduled cut ends the live
planting and adds a cuttings layer in actual history. Custom work logged as
notes only has no automatic effect on the area.

Client and database enforce the same planting rules on every saved area. Row
areas use Harvest crop purpose. A Harvest crop broadcast area requires a
crop/cultivar snapshot, and a Green manure area requires a seed-mixture
snapshot. A missing mixture does not fall back to a catalogue crop or an
invented composition; the edit stays an unsaved draft until a mixture is
chosen. Broadcast densities are always in g/m².

Every area carries a `name` string, which the format requires. Labels for
planted areas do not use it: editor titles, area lists, canvas labels, summaries
and derived mulch labels use the selected planting reference. An unplanted
area is called by its saved name when it has one, on every screen, and
"Unplanted" otherwise. The app saves an empty name, so only an area that came with an
imported garden can have one.

Each row area uses only its own row spacing, plant spacing and border
clearances. Adjacent areas never remove one another's plants. The plan's
`respectAreaSpacing` field is always `false`; the format requires it.

## Verification

The rules of an area are tested in
[`tests/unit/layout`](../tests/unit/layout), what the database accepts in
[`tests/database/layout-document`](../tests/database/layout-document), and the
editor in [`tests/ui/layout-editor`](../tests/ui/layout-editor).
[Bed planting](planting.md#verification) describes the plans both sides are
compared on.
