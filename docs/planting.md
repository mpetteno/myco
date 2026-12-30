# Bed planting plans

For the unified model, broadcast sowing, green manure, seed mixtures and attached
mulch, see [Unified areas](areas.md). Row geometry below applies to plant-row
areas.

## Lay out the garden

In **Drafts**, add a rectangular bed with a name, width and length. New beds
occupy the first free grid position scanned from the top left. Drag to move a
bed, or enter a numeric position in its settings. With the focus on the drawing,
Alt and an arrow key move the selected bed one 5 cm step the arrow's way on the
screen; each step can be undone. The position snaps to 5 cm
and is bounded by the garden and neighbouring beds. Guides show the gap on each
side to the nearest bed, composter or border, and exact alignments during editing.
A side of a new bed, or of a new garden, is brought to the 5 cm step when its field
is left, and the field says "Width rounded to 85 cm."; the settings of a bed or a
garden say it once saved.

Select **Resize bed** to show edge and corner handles. Dragging keeps the
opposite edge or corner fixed. Resizing scales the areas with the bed and
commits bed and area changes together. Garden size changes must still contain
all beds. The camera fits and may rotate the view to the available space.
Zoom, pan, fit and focus preserve the underlying centimetre coordinates.
**Rename bed**, beside the drawing too, gives the selected bed another name
([Rename a bed](actual-state.md#rename-a-bed)).
Scrolling moves the view and a pinch, or the wheel with Ctrl or Cmd, zooms; on
the drawing, Shift and the arrow keys move the view and + and - zoom
([areas.md](areas.md#editor)).
A button beside the drawing shows its name under a mouse, with the keyboard's
focus, and while a finger is held on it; letting go then presses nothing.

Use Ctrl/Cmd+C and Ctrl/Cmd+V to copy or paste a selected bed or area. Paste
finds free space and uses independent IDs. Area copies can move between beds
in the same garden. The editor clipboard is temporary. Delete or Backspace
removes the selected bed or area while the drawing has focus (a click on it
gives it focus), never while a menu or sheet is open. Undo and Redo follow the
active editor and use normal draft autosave. Each editor keeps up to 20 recent
steps. Ctrl/Cmd+Z undoes and Ctrl/Cmd+Shift+Z or Ctrl+Y redoes. Text inputs keep native keyboard
behavior. Inspection and inactive editors do not process editing shortcuts.

On a computer, **?** opens **Keyboard shortcuts**, the list of all these keys as the
keyboard in use marks them (⌘ on a Mac, Ctrl elsewhere), and so does **Menu** →
**Keyboard shortcuts**. A field that is being typed in and an open dialog keep the
key. A phone, and the pages before sign-in, have neither the key nor the entry.

A bed removed from the garden is gone at once, and "Bed removed · Undo" shows
at the bottom for eight seconds, longer while it is pointed at or holds the
focus. Its Undo is the editor's Undo: it brings the bed back, selects it and
puts the focus on the drawing. The message goes with the next change to the
garden, when its Undo would no longer mean the bed. An area, a mulch layer and a
crop of a mixture go the same way in the bed editor ("Area removed · Undo"); the
focus goes to the next layer or crop, or to the drawing after an area, and Undo
takes it back to what was restored.

## Names on the drawing

The garden drawing and the bed's own drawing write in every area what grows in it, in a
draft, in Actual state and in past versions alike. The names are always on.

- **What it says:** the crop, with its cultivar and its format under it where there is room
  (San Marzano · F1, or F1 alone). A mixed
  pattern names every crop (Carrot + Winter onion), or the first and how many more
  (Carrot +1). A seed mixture goes by its name. Ground with nothing in it has no name.
- **Planted in turns:** a ↻ before the name marks an area with
  [staggered planting](areas.md#staggered-planting), also while the turns are only entered for
  several areas. It goes only where the name itself would have no room.
- **How it fits:** the text does not grow with the drawing, so zooming in shows more of it.
  On the garden drawing it is tried across the screen and then upright, on one line and on
  two, and in a slightly smaller size before anything is cut. A cut shortens each word (Wint… / earl…), so that
  neighbouring areas of similar crops can be told apart.
- **On the garden drawing** a name stays within the border of its own area, in the middle of it.
- **On the bed's drawing** the names stand just outside the bed, beside the edge their area
  touches: above, else below, right or left; for a bed taller than wide on the screen, right,
  else left, above or below. They are always level with the screen, and the cultivar may take
  two lines. A name wider than its area stands as near the bed as the others leave room for,
  with a line to its area. No name covers another or its line. A tap on a name selects the area.
- **Back inside its area** goes a name of the bed's drawing when the area touches no edge and
  when there is no room outside, as with the edge out of view. It then stands in the middle of
  the part of the area in view.
- **No room at all:** the bed's drawing shows the area's number, the one of the area lists.
  The garden drawing shows nothing until the view is closer.
- **The selected area** of the bed's drawing has its name with the colours the other way
  round. Inside the area there is none: its measurements take the place, and the bar above
  the drawing says the name.

A bed's name stands just outside its top edge as seen on the screen, or up its left side when
the bed is taller than wide and something is above it. It keeps clear of the other beds, the
composters, the other beds' names and the garden's edge. With no room outside, it is written
along the inside of that edge, and the areas' names move out of its way. The selected bed's
size follows its name.

A composter's name stands just under it, in the middle; else above it, to its right or to its
left; else under or above it, cut to the composter's own width. It keeps clear of the beds, of
the other composters and of their names, and with no room at all it is left out until the view
is closer. The beds' names keep clear of the composters' names.

`areaPlantNames.ts` gives the names, `fittedAreaName.ts` fits one to its room,
`areaNamePlaces.ts` places them on the bed's drawing and `bedNamePlaces.ts` places the beds'
names.

## Using the bed editor

For alternating crops by whole row or plant by plant within each row, use the
Pattern selector in Plant rows. Use separate areas for spatial crop blocks. See [mixed crop planting](mixed-crop-planting.md)
for the pattern controls and placement. The geometry below describes a
single-crop area.

Select a bed in Drafts, then choose **Edit bed** or double-click it on desktop. Each opens a dedicated full-screen bed
editor with a top bar, bed drawing and bottom command toolbar. Any garden editor can plan plants;
catalogue administrator access is only needed to change the shared references.

Desktop controls sit beside the canvas in a panel that **Close** closes. On phones, **Edit area**,
Settings, **Summary** and **Advice** open a page over the drawing, and its Back returns to the
bed. Both ask first when something was typed and not saved. Both editor screens
follow the visual viewport so the drawing resizes when the on-screen keyboard
opens, and keep the safe-area padding for device edges.

**Add area** creates a rectangular planting area in available space. The first
area fills an empty bed. Select **Plant rows** or **Broadcast sowing**.
Row areas select a crop/cultivar; broadcast areas select a crop/cultivar or seed
mixture and a sowing density. Rows use **Harvest crop** purpose. Broadcast areas
can use **Harvest crop** or **Green manure**, and any area can have optional mulch
layers. **Split selected area**
in **Areas** controls
divides its longer side into two grid-aligned rectangles; select a different
type for the new area as desired. Drag an area with mouse or touch to move it.
Select **Resize area** to show its edge and corner handles (a new area shows
them at once); **Done resizing** hides them. On a computer, selecting an area in
the drawing opens its controls; on a phone, choose **Edit area**. With the drawing focused, use the arrow keys to select an area and
Enter to open its controls.

Each area chooses rows along the original bed width or length in **Areas**
controls. New areas default to the bed's longest dimension (width for a square).
Splitting an area copies its chosen direction and row settings. The view can turn to fit the
screen, while the dimensions and row directions keep the bed's original axes.
Coloured plant points and dashed row guides show the current arrangement. Total
and per-area plant/row counts update after area gestures and spacing changes.
The draft previews intended planting positions. In **Actual state**, a partially
transplanted row area shows the positions recorded so far. A final harvest
clears the selected positions without shifting the remaining plants. A plant
marked dead or at the end of its cycle stays where it stands, with its
[mark](areas.md#spent-plants), until a draft removes it as work.
See [plant outcomes](activities.md#record-pickings-harvests-and-plant-losses).
The bed editor has a visible 5 cm grid over both the bare bed and its planting
areas, in light and dark themes.
The area name and live dimensions sit in a fixed-height bar above the canvas.
They are not drawn across plants. That bar keeps a stable height as warnings
appear, so the viewport scale does not jump in the middle of a gesture.

New areas start with **2 rows**. Leave **Number of rows** empty to calculate rows from the chosen spacing. Enter
a positive whole count to have that many. Either way the outer rows stand exactly at
the plant clearances (the crop’s saved border distance, 15 cm by default), and the rows
between them share the space evenly on the 5 cm grid, so neighbouring gaps can differ by
5 cm. One row alone is in the middle. With a given number of rows the
row-distance field is hidden, since it changes nothing: the drawing labels the row gaps, and the controls warn when the smallest
is under the recommendation. A mixed pattern that has no row distance yet still asks for one. Too many rows for the physical grid
show an error instead of silently reducing the count.

**Area position & size** edits the area rectangle from the bed’s original
top-left corner. **Plant clearances** separately edits the four distances from
that rectangle to the centres of the outermost plants. Top/Right/Bottom/Left follow the original bed
axes through view rotation and changes in row direction. Inputs use 5 cm steps
and start at the crop's saved border distance; they can go below it, down to 0. Reset restores that saved default.
The distance between plants is never added to them. Actual gaps appear beside the
inputs and in the summary; they are larger only for a row or a plant that stands alone. Overrides stay in cm when areas or beds resize.

For example, two lengthwise rows in a 100 cm wide area sit at x = 15 and 85 cm.
A 50 cm left clearance and a 15 cm right one place them at x = 50 and 85 cm, with
a 35 cm row gap. A smaller area
must still fit both clearances and the chosen rows. Automatic mode recalculates
the row count. Along a row, as many plants as fit at the chosen distance fill it from
end to end, so they can stand further apart than chosen; **Actual** under the field
says how far.

A crop's spacing inherits each missing distance from the family. A missing
plant spacing has to be entered by hand as a positive distance; a missing row
spacing is filled in (see "Placement and overrides"). The form shows
the chosen distances, the saved border distance and the actual clearances;
warnings name the saved recommendation. Reset brings back
the saved values, not the catalogue's current ones.

Open **Drafts** to edit. Valid planting and mulch changes autosave through one
revision-checked queue. Returning waits for pending saves. Invalid fields stay
editable and require fixing or discarding before leaving the editor. Save failures
keep a recovery action visible, and the app can warn before browser unload.
Inspect and record completed history through **Actual state**.

Expanding an edge or corner shrinks overlapping areas in the same planting plan.
Horizontal and vertical edges can adjust several neighbours together, including
diagonal neighbours during corner drags. Neighbours retain their opposite borders,
crops, orientations and chosen row counts; plant positions/counts recompute.
The complete resize is rejected if any affected area cannot keep its grid,
saved crop clearances or rows. Spacing warnings remain advisory. Moving an area still
stops at other areas; shrinking an area leaves free space instead of expanding
its neighbours. Live previews use the same checks as the atomic save.

**Settings** saves the bed name and size immediately through the
garden save queue. Size changes must leave enough room for every scaled area and its planting.
**Summary** has **Delete all areas**, which asks first and is autosaved. The rest of it is read-only:
bed and assigned surface sizes in m² and space outside planting areas; plant totals grouped by
crop and cultivar; every area under its number, with what grows in it, its plant/row counts,
dimensions and clearances; companion guidance, each pair of crops once, what to keep apart
before what goes well together; the crops too close to another of their family (see
[Advice](suggestions.md#crops-of-the-same-family)); what the bed is mulched with, by type
(see [mulch](mulch.md#mulch-in-the-summaries)); and mulch quantities. Counts follow the current preview using each area's row and border spacing. Broadcast seed quantities are shown separately from
individual plant counts. Invalid drafts explain why counts are unavailable.
Mulch layers are attached to the selected area; see [mulch](mulch.md). Clearing
the area plan removes all areas and their mulch layers together.
Switching controls keeps the draft. Shared references are managed separately on
**Menu → Catalogue**. Applied plant points
also appear in the main garden drawing. Garden copy/delete keyboard shortcuts
are inactive inside the bed editor to protect the bed while working with areas.

## Garden summary

The garden toolbar also has **Summary**. It groups plants by crop, each with its total and
under it its cultivars in the colours of the drawing (`groupByCrop`), as every bed summary
does, across every displayed bed, using the same geometry, spacing overrides and
per-area border clearances as the drawing. It shows the total bed footprint in m²,
including beds with no planting plan. When a record is displayed, totals follow
its saved scene. Opening the summary never saves an edit or creates a record. A
malformed planting plan leaves the footprint available but
explains why complete plant totals are unavailable.

## Placement and overrides

- The outer rows and the plants at the ends of each row stand exactly at the area's
  clearances (15 cm by default). What the chosen distances leave over goes between the
  plants and between the rows, never to the borders.
- Coordinates are relative to the bed and lie on the 5 cm grid.
- Positive chosen plant spacing and automatic-row spacing round upward to the next 5 cm.
- A crop chosen for rows brings its catalogue row spacing. A crop with none keeps
  the area's own row spacing when it has one and otherwise starts at 5 cm, so a
  missing row spacing never has to be typed (`rowSpacingFor`). A missing plant
  spacing still does.
- An explicit number of rows spreads evenly between the clearances whatever the row
  spacing, closer than recommended when there are many.
- Area rectangles cannot overlap or leave the bed. Their margins are measured
  from the area's own borders, so moving an area moves its rows without changing
  its relative clearances. There is no additional fixed bed-border margin.
- Automatic rows are as many as fit at the chosen spacing, and so are the plants along
  each row. Gaps are then the chosen distance or wider, and differ by one grid step at
  most. A single row or plant is in the middle of its space.
- Resize handles stop at the last fitting size before margins or chosen rows
  become impossible, and stay visually above distance labels.
- Areas calculate plant positions independently using their own border clearances.

For a single 100 × 200 cm area, rows along the length with 30 cm between plants
and a catalogue recommendation of 40 cm between rows place the default 2 rows
at x = 15 and 85 cm, with 6 plants per row from y = 15 to 185, 30 or 35 cm apart. Shrinking
the area width to 60 cm places rows at x = 15 and 45 cm: the 15 cm borders stay,
while the 30 cm row gap triggers a warning. Choosing 3 rows in the original
100 cm width places them at x = 15, 50 and 85 cm, giving 18 plants with 35 cm
row gaps. Growing to 140 cm gives 55 cm row gaps with the same 15 cm borders.

Selected areas show live measurements from their borders to the outer rows and
row endpoints, plus representative row-to-row gaps centred along the rows,
separate from the border guides. Where whole rows alternate, a row gap runs
between rows of the same crop; see
[Mixed crop planting](mixed-crop-planting.md#between-rows). Normal measurements are
blue; measurements below the applicable clearance or recommendation are red
and include an exclamation mark. Border guides use effective per-edge
clearances, with the saved crop default where no override exists. Row-gap
recommendations use the full catalogue row spacing.
Adjacent row guides also turn red when their gap is too small. The same warning
appears in text above the drawing and in area controls. These are advisory:
compressed rows remain applicable while margins and the physical grid fit.

The measurements use the saved crop/family reference selected for the plan.
The **Automatic** button beside Number of rows lets the row distance decide how
many fit; pressing it again, or typing a number, fixes the number. The
**Reset** beside Between plants in a row restores that field’s saved catalogue
recommendation; it is disabled if no recommendation was saved. Each reset leaves
the other field unchanged. Selecting a crop captures its current catalogue
reference. At most four gap
labels (the first, the last, the smallest and the largest) are shown beside the
border labels of a selected area, to keep large plans readable. Measurements
and the size bar use transient drag geometry, so they update before release.

Enter custom spacing to override reference values within an area. Adjacent
areas use their own row and border spacing, with no extra cross-area check.
These overrides do not change the shared catalogue. Companion suggestions, cautions and unknown combinations
are shown as guidance; cautions never disable applying the plan.

A bed holds as many areas as fit in it. Plants stand on the 5 cm grid, so its
size bounds how many it can hold; 1,000,000 candidate plant points per bed
(`MAX_PLANTS_PER_BED`) is only a guard against a size typed by mistake, which
the browser could not draw. A plan past it shows an error and asks for larger
spacing or smaller areas. Counts are never silently truncated.

## Maximum number of plants

**Maximum number of plants** is an optional field of a row area, under its rows.
An area with room for more plants than its maximum has exactly the maximum,
however large it is made; one with room for fewer has as many as fit. Without a
maximum, an area is filled.

- The plants kept are spread over the whole area: the outer ones stay at the
  clearances and the gaps between them widen past the chosen distances.
- Plants that do not divide evenly are shared out, so some rows have one more:
  7 plants in 2 rows are 4 and 3. Alternating rows share them by the room each
  crop's rows have.
- A chosen number of rows stays while each row can hold a plant. Automatic rows
  become fewer, so that rows and plants thin out alike: 9 plants in a square area
  stand in 3 rows of 3.
- The maximum counts all the crops of a mixed pattern together and cannot be lower
  than the number of crops. In a within-row pattern every row keeps all the crops,
  which can leave the area a few plants short of the maximum.
- It is part of how the area is planted, as the distances are. Changing the crop
  keeps it, **Broadcast sowing** drops it, a copied area has the same, and
  splitting an area shares it between the halves. Changing it on an area already
  planted proposes its planting work again.

It is saved as `maxPlants`. `plantLimit.ts` works out the rows and the plants in
each, and `private.pattern_layout` and `private.row_plants` do the same in the
database, which names every planted position in a record.

An area can also be planted a part at a time: see [staggered planting](areas.md#staggered-planting).

## Locking the plants of an area

**Lock plants**, beside **Maximum number of plants**, keeps every plant of the area where it
stands in the bed while the area is resized, on the drawing or in **Area position & size**.

- Plants are placed from the clearances, so each edge that moves takes its clearance along
  (`domain/layout/lockedPlants.ts`): 50 cm more on the right makes the right clearance 50 cm
  wider. A side back at the crop's border distance has no value of its own again.
- An edge stops at the outer plants, with a clearance of 0. A larger neighbour takes ground
  from a locked area only up to there.
- Moving the area takes its plants along. Changing its distances, rows, maximum, crops or
  clearances lays it out again, locked or not, and resizing the whole bed does not read the lock.
- The lock belongs to the bed editor, not to the plan: ticking it saves nothing and proposes no
  work, and it ends when the editor closes. The clearances it leaves are saved like typed ones.
  On an area already planted they propose its planting work again, as any new clearance does.

## Persistence and geometry

A bed's planting is stored in its `areaPlan`, described in
[Unified areas](areas.md). [Database](database.md#layout-documents) describes
the checks that the database runs on every saved layout. Garden owner/editor
RLS, version checks and save-failure handling apply to plans as they do to the
rest of a draft. Plans require no secret keys, storage bucket or administrator
role.

Each row area keeps its stable ID, a `pattern` holding a snapshot of every
chosen crop or cultivar (crop/family IDs, names, catalogue versions,
reference distances and the optional `format` chosen for the area), the chosen distances, its own `rowDirection`, a
nullable `rowCount` and an optional `maxPlants`. Rows are
spread evenly between the area's clearances, by default the captured crop
border distance. The crop snapshot's optional `borderDistanceCm` field is
validated in the client and the database; 15 cm applies when it is absent. Rows
and points are generated deterministically from this configuration. Both client
and database validate each explicit count against the physical grid and the
candidate limit. Because points are derived and not stored, a change to the
generator moves the plants of stored plans and of past records too. It must keep
how many plants each row holds, which the database counts as well and which the
IDs of recorded plants rely on.

Moving a bed preserves the relative plan. Resizing through settings or drag
handles scales the areas on the 5 cm grid, retaining shared edges, stored row
settings and mulch layers. The resize is rejected if the result cannot fit its
areas, clearances or chosen rows. Copies receive independent plan data
and fresh area IDs. New bed IDs use UUIDs.

Opening an existing plan retains its saved spacing and crop snapshots. Companion
guidance is computed from the loaded catalogue and is not saved with the plan.
Catalogue edits do not silently rearrange saved plant positions.

Each draft has one arrangement per bed. Use [activities](activities.md) to
schedule planting and mulch work, and [Actual state](actual-state.md) to inspect what was
actually recorded. The layout stores row or broadcast settings. Plant points
are derived from those settings.

## Verification

The rules are tested in [`tests/unit/layout`](../tests/unit/layout), what the
database accepts in
[`tests/database/layout-document`](../tests/database/layout-document), and the
editor in [`tests/ui/layout-editor`](../tests/ui/layout-editor), with the canvas
and the backend stubbed. The browser smoke tests draw a bed on the real canvas
([Verify changes](architecture.md#verify-changes)).

The plan corpus (`tests/support/plan-corpus/plan-corpus.mjs`) holds about 1,400 plans:
every kind of area and pattern, with each field at its limits and just past
them. Two files beside it record what the code does with each plan today:

- `plan-corpus.client.json`: the validation message, the preview error, the
  plants and rows per area, and a digest of the preview and of the measurements;
- `plan-corpus.database.json`: the plans the client and the database judge
  differently. Today there is none, and the file is empty.

`tests/unit/layout/plan-corpus.test.mjs` and
`tests/database/layout-document/plan-corpus.test.mjs` fail when a result
differs from its record. After a deliberate change, record again with
`UPDATE_PLAN_CORPUS=1 node --test tests/unit/layout/plan-corpus.test.mjs tests/database/layout-document/plan-corpus.test.mjs`
and review the changed lines: each is one plan.

For browser review, create a bed and add an area, choose a crop, split
the area, choose another crop, resize/move it and edit spacing. Reopen the bed,
reload the page and verify positions/counts. Check the same
flow with touch on a phone and with an account sharing the garden.
