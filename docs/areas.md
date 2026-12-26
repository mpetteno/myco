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
  captured crop minimum and optional per-edge `clearancesCm`. Rows always use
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
the plants present in the recorded area.

Beside the fields every area has (`id`, `name`, `kind`, `purpose`, `mulch` and
its rectangle), each kind holds only its own, and the app and the database
refuse any other: `rowDirection`, `rowCount`, `rowSpacingCm`, `pattern` and the
optional `maxPlants`, `clearancesCm` and `occupiedPlantPositions` for `rows`; `sowing`,
`density` and `densityUnit` for `broadcast`; `prepared` for `unplanted`. A
sowing density is above 0 and at most 1,000,000 g/m².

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
row direction. Each uses 5 cm increments and defaults to the saved crop minimum
(15 cm when the snapshot has none). Overrides cannot go below that minimum.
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
resizing never scales them. Crop changes retain overrides and require correction
if the new saved crop minimum is larger. A changed catalogue keeps saved choices
and clearances. Invalid edits remain drafts; the last valid plan stays saved.
The database validates the same field: only row areas may carry it, and each
value is a multiple of 5 cm at or above the crop minimum.

Desktop controls stay beside the canvas. Phone controls overlay it and close
when focusing an area. A bed opens with no area selected, unless it was opened
for one.
Selection, resize controls, measurement warnings and save feedback do not resize
or recenter the canvas. Focused areas keep their camera during edits and resize previews.
**Advice** opens separately from Areas, Summary and bed Settings.
It keeps its planning date across panels, and a suggestion applies only when chosen.

The side panel is one reducer (`layout-editor/bed/utils/bedPanel.ts`): its tool
(Summary, Settings, an area's fields or Advice), whether it is open, closed or
follows the screen width, and the advice view; `bedPanelView` gives everything
the page reads from it. Pressing the tool that shows closes the panel. Selecting
an area on the canvas opens its fields, but not on a phone, over Advice or while
the draft history covers the panel; there the help of the drawing does not
promise that Enter opens them (`choosingOpensFields`). The area chosen is read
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
editor is hidden, covered by the draft history or left for another screen.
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

## Planting again after a harvest

A final harvest or a loss leaves a recorded area with its rows and the positions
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
draft proposes no work for it: remove the area and add a new one.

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

Each row area uses only its own row spacing, plant spacing and minimum border
clearances. Adjacent areas never remove one another's plants. The plan's
`respectAreaSpacing` field is always `false`; the format requires it.

## Verification

The rules of an area are tested in
[`tests/unit/layout`](../tests/unit/layout), what the database accepts in
[`tests/database/layout-document`](../tests/database/layout-document), and the
editor in [`tests/ui/layout-editor`](../tests/ui/layout-editor).
[Bed planting](planting.md#verification) describes the plans both sides are
compared on.
