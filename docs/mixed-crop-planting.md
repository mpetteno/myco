# Mixed crop planting

This guide covers how a row area holds more than one crop, and the fields of
the area plan that store it.

A row area holds a single crop, alternating whole rows, or alternating plants
within each row. Use separate areas for blocks of different crops.

Within-row planting includes Repeat (default), Shifted and Mirrored. All use the
requested number of rows independently of the number of crops, and use the same
area, autosave and history flows as other row areas.

## Where it lives

Row patterns are modelled in `rowPattern.ts` and `rowPatternEdits.ts`, laid out
by `patternLayout.ts` and `planPreviewRows.ts`, held on the plan model in
`areaPlan.ts`, and previewed by `previewPlan` (`planPreview.ts`), all in
`src/domain/layout`. They cover snapshot-preserving copies, per-component
counts, spacing warnings and crop occupancy regions.
The database runs matching validation on every saved layout; see
[Database](database.md#layout-documents).

The editor supports pattern selection, component crops/cultivars, spacing,
component ordering, conversions and outside clearances. Canvas
points, crop colours and measurements follow the shared geometry. Every row
pattern, single crop included, draws the same solid plant markers, 5 px across
and with no outline. The canvas draws no arrow for the direction of a
sequence. Area and bed resizing, neighbour adjustment, splitting,
Copy/Paste and Undo/Redo preserve pattern configuration. Copy and paste work
from the keyboard and from **Area actions**, so they need no keyboard.

Every saved plan is format 6, and a single-crop row area is saved as a `single`
pattern. Discarding an incomplete pattern restores the saved plan without a
write.

Bed/garden summaries, occupied regions in history, companion guidance, seasonal
crop filtering and generated activity quantities enumerate every crop component.
Advice supports component-targeted
replacement suggestions: choose a stable row component and replace its
crop/cultivar snapshot while retaining all chosen distances, IDs, bounds,
mulch, plant positions and counts. Incompatible candidates have no
Apply action. Spacing cautions stay visible. Crop ideas uses the
target's occupied regions for rotation and still-recorded crops elsewhere in
the bed for companion checks. Bed summary checks companions in the current
row plan. Applying a replacement uses normal autosave and Undo/Redo. Stale
target or layout actions are rejected. See [Advice](suggestions.md#replacing-one-crop-in-a-mixed-pattern).

A within-row pattern is stored as
`{ kind: 'in-row', sequence: 'repeat' | 'shifted' | 'mirrored', components }`.

## Scope

Every planting selection requires a crop and may specify one of its cultivars.
The crop field finds crops by family too. A botanical family alone cannot be assigned
to an area.

Mixed patterns apply to Harvest crop with Plant rows. Broadcast sowing, seed
mixtures and Green manure have no pattern. Single plants cannot be edited, a
row cannot have a sequence of its own. An area [planted in turns](areas.md#staggered-planting)
has some of each crop in every turn.

The [area rules](areas.md) and [row geometry](planting.md) apply to mixed
patterns too, except where a rule below says otherwise.

## Pattern choices

| Pattern | Crop assignment | Editable arrangement |
| --- | --- | --- |
| Single crop | One crop or cultivar for every plant | The row controls |
| Alternating rows | Repeat an ordered sequence across the area | Two to eight sequence components |
| Alternating plants within rows | Repeat two to eight components inside every row | Repeat, Shifted or Mirrored; Repeat by default |

Within-row components repeat along the same axis as the plants. Their first row
starts at the top for lengthwise rows or the left for widthwise rows. Each row
must fit every component once, but its final cycle can be partial. One row with three
crops is valid. Camera rotation never changes assignment.

Sequence components have stable IDs. Repeated crop selections are
allowed, including A → A → B for a two-to-one row ratio. A mixed pattern must
contain at least two distinct crop/cultivar selections. Counts aggregate repeated
selections, while editing retains their separate components.

An alternating sequence starts at the left of the original bed when rows run
along its length, or at the top when rows run along its width. Camera rotation
never reverses this order. The controls describe the starting side; the canvas
does not draw a direction arrow.

Alternating rows repeat the sequence until the chosen or automatic row count is
reached. A final partial repetition is allowed. There must be at least as many
rows as sequence components, so every component is represented.

Crop/cultivar colours are assigned once across the whole garden, covering every
bed: the crops of row patterns, single or mixed, broadcast crops, the
components of seed mixtures and the crops of living mulch. Repeated selections
use the same colour, including when a
crop appears in both single and mixed planting. The palette extends beyond eight
colours instead of cycling; the eight-component limit applies to an individual mixed
pattern. Assignment is independent of area/bed order and copy IDs. Active drafts
inherit the garden's assignments before allocating colours for additional crops.
Garden, bed and history canvases, component swatches, summaries and sequence examples
share this scope in light and dark mode, each through `useCropColor`; a crop not
chosen yet has no colour. With the same garden crop selections,
reorder, copy/paste and reload retain the mapping.

Every plant marker has a 2.5 px radius at every zoom level, with solid fill and no
outline. The palette has eight muted tones, forest, teal, plum and olive among
them, each with a light and a dark variant that keeps the markers visible over
soil and mulch. A garden with more crops gets generated shades of the same
weight instead of starting the palette again (`cropColorAt.ts`). Crop
occupancy is worked out for history and advice but is
not shaded on the canvas. Labels and sequence letters are shown alongside
colour. Colour assignments are never stored in the plan.

## Spacing and clearances

All plant centres and row positions use the 5 cm grid.
Positive chosen plant and row distances round upward to that grid, as in a
single-crop area. Each component retains its own crop snapshot and chosen plant distance.
Catalogue values are captured references, not live layout dependencies.

### Outside edges

Mixed areas use one shared set of Top, Right, Bottom and Left clearances. The
default for each side is the largest captured crop border distance among all
components, using 15 cm for snapshots without one. This conservative rule
keeps a rectangular planting envelope when crops have different requirements.

Per-edge overrides are in cm on the 5 cm grid and can go below that default, down
to 0. Reset removes overrides. A crop change keeps them, whatever the border
distance of the new crop.

On the editor canvas, a guide across neighbouring row areas spans the complete
normal gap between their facing plant envelopes: both actual border clearances,
plus any empty space between the rectangles. For example, 15 cm + 25 cm displays
40 cm; a 10 cm space between areas makes it 50 cm. Selecting either side shows
the same total. Individual clearance fields and recaps retain their own border
values. Shared edges may be partial or meet several neighbours; nearer rectangles,
including non-row areas, block guides through them. Corner contact alone is not
adjacency. These guides stay visible alongside compressed row/plant gap labels.

### Between rows

One target row distance applies to the entire area. When a mixed pattern is
first set up it defaults to the largest available captured row recommendation;
if any component lacks a recommendation, the area cannot be saved until a
target is entered, also with an explicit row count. Later
crop changes retain the chosen target. Reset uses the captured recommendations
and requires manual input if any are missing, as for a component with no crop yet.

Automatic rows use the shared target and outside clearances with the
[row geometry](planting.md) of a single crop. An explicit number of rows spreads evenly
between the outside clearances, and the target field is hidden. Rows
are at least 5 cm apart. An impossible count is invalid; no rows are dropped.
A new row area starts with two rows; an alternating sequence longer than two
requires increasing the count or choosing **Automatic**, the button beside Number
of rows.

For alternating rows, the row gap is the one between rows of the same crop: each
row is measured to the next row that holds its crop, stepping over the rows of
other crops between them, and that distance is compared with the crop's captured
row recommendation (`sameCropRows`). Two rows next to each other with different
crops have no gap to check, and a crop with a single row has none. Cultivars of
one crop count as that crop, compared with the larger recommendation of the two
rows; so do repeated selections, so that in A → A → B the two A rows are measured
to each other and the second to the A row after B. The target row distance stays
the one between neighbouring rows. For within-row patterns, every row holds every
crop, so each gap between neighbouring rows is compared with the largest captured
row recommendation across the components. A smaller actual gap shows an advisory
warning, which names the crop where whole rows alternate. Missing references are
shown as unknown rather than inferred.

On the canvas the gaps of each crop of an alternating pattern run along a line
of their own, at even steps along the rows, so that the measures of two crops do
not cover each other. Of many gaps the canvas shows the first, the last, the
smallest, the largest and the one furthest below its recommendation.

### Along alternating rows

Each row fits as many plants as possible at that component's chosen plant distance
and spreads them from one outside clearance to the other; **Actual** under the field
says how far apart they stand when that is not the chosen distance. Different crops can have
different counts. Each row must contain at least one
plant. A chosen plant distance below the captured recommendation shows an
advisory warning and can still be saved.

### Alternating plants within rows

For components A/B/C, the available arrangements are:

| Arrangement | First row | Second row | Third row |
| --- | --- | --- | --- |
| Repeat (default) | ABCABC… | ABCABC… | ABCABC… |
| Shifted | ABCABC… | BCABCA… | CABCAB… |
| Mirrored | ABCABC… | CBACBA… | ABCABC… |

Mirrored reverses the component order, regardless of how many plants fit in a row.
It does not reverse the already-truncated previous row. Repeated components allow
weighted sequences, for example A/A/B/C. Component IDs and spacing travel with their
crop on reorder. Arrangement changes keep every position and only change crop
assignment; end-of-row partial cycles can affect per-crop counts.

Each row uses a uniform gap: the largest chosen plant distance, rounded up to
the 5 cm grid, or more to fill the row. As many positions as fit are spread between the
common outside clearances. A row shorter than one complete cycle of the components is
refused. Row count, target spacing, clearances and compression follow the rules
above. Every adjacent plant gap is compared with the larger captured
recommendation of that pair, and row gaps with the largest captured row
recommendation. A missing reference leaves the recommendation unknown, and the
warnings are advisory.

The controls show a labelled three-row sequence example and the actual uniform
gap. Number of rows is explicit or Automatic, independent of component count.

## Worked examples

These are synthetic geometry fixtures, not growing recommendations. Coordinates
are relative to a 100 × 200 cm area at the bed origin. Rows run along its length;
all crop border distances are 15 cm and the chosen row target is 40 cm. The space left over goes between the plants.

| Case | Placement | Expected count |
| --- | --- | --- |
| Single crop, 30 cm plant distance, two rows | x = 15, 85; y = 15, 50, 85, 115, 150, 185 | 12 plants |
| Alternating A at 20 cm, B at 30 cm, two rows | A at x = 15 with y = 15…185 in steps of 20 or 25 cm; B at x = 85 with y = 15…185 in steps of 30 or 35 cm | A 9, B 6; total 15 |
| Same alternating sequence, three rows | A, B, A at x = 15, 50, 85 | A 18, B 6; total 24; one row gap, 70 cm from A to A, with no warning if A's reference is 40 cm |
| Same alternating sequence, four rows | A, B, A, B at x = 15, 40, 60, 85 | Two row gaps of 45 cm, A to A and B to B; a warning for B alone if its reference is 50 cm |

Transposing width/length and x/y produces the same counts for widthwise rows.
Moving the area adds its origin to every point without changing relative layout.

## Controls and draft behavior

Purpose and Planting method come first. Plant rows shows the
shared Rows run, Number of rows (or Automatic) and target row distance controls
before Pattern (Single crop, Alternating rows and Alternating plants within
rows), the same for every pattern.

Mixed controls show an ordered list with a crop field, an optional cultivar field, an
optional [format](areas.md#editor) field, the
plant distance and Reset for each component. A crop added to the list starts
without a format. Each crop is headed by the letter it
has in the example above the list (Crop A, Crop B). Add, Remove and Move earlier/later
controls work with mouse, touch and keyboard. Reordering moves the component and
its settings together. Removing below two components is blocked; changing to
Single crop is a separate action. Each of these edits is one Undo step.

Outside clearances follow the crop list. A missing target always
exposes its input, including with an explicit row count. The canvas shows crop
colours, row positions, actual gaps and warnings, and [the names of the
crops](planting.md#names-on-the-drawing). Area titles
include the pattern and crop names; area indices distinguish duplicate areas.

Changing from Single crop retains its selection as the first component and adds an
unselected second component. Converting between mixed modes retains component IDs,
order, crops and plant distances. Within-row mode starts with Repeat. Switching a mixed area to Single crop
or Broadcast sowing requires choosing the retained crop (initially the first
component) and confirmation before removing the mixed arrangement. Single crop
retains that component's plant distance and the common row settings. Broadcast
sowing requires an explicit density. Switching to Green manure confirms removal
of the mixed arrangement and requires a seed mixture and explicit density.

Incomplete crop selections, missing distances and invalid dimensions stay in
the form as an unsaved draft of the area. Valid changes autosave through the
garden's save queue. Switching selection, navigation and sign-out protect
unsaved fields as they do elsewhere in the editor.
Pattern changes and component edits never record completed history implicitly.

The garden overview also draws the bed's internal area separation lines above
mulch and beneath plant markers. Shared and partially shared rectangle edges
are merged into one line; the bed retains its own exterior outline. Bed editors
and history previews use the same boundary layer so mulch cannot hide it.

## Resizing and copying

Moving an area preserves all pattern settings. Resizing never changes crop
choices, chosen distances, explicit row counts, sequence order or clearances.
Automatic rows and plant counts recalculate.

A resize is refused if an alternating-row sequence can no longer fit all its
components, or a within-row sequence one full cycle per row. Space is never
redistributed according to crop needs, and no component is silently removed.
These rules hold for area resizing, affected neighbours and bed resizing as one
change: all of it is applied or none. Dragging stops
at the last valid geometry; numeric edits explain the invalid constraint.

**Split selected area** divides the area across its longer side, as for any
area, and gives both halves the complete pattern. Each half restarts its
sequence. Plants are not clipped. The split is refused if either half fails
validation; a hint under **Area actions** says so for a mixed area. A pasted
copy and the new half receive fresh component, area and
mulch-layer IDs; the original half keeps its IDs. Undo restores the whole edit.

## Each crop by its own method

In Plan draft every crop of a mixed area has work of its own, with its **Planting method**, its day and
its record: one can be a **Transplant** while the other is a **Direct sowing** (`cropSowing.ts`).
Switching a crop leaves the others as they are. The same choice is under each crop in the bed editor
([Transplant or direct sowing](areas.md#transplant-or-direct-sowing)). Both keep the rows, the plant distances and the
drawing of the area, so what was sown is thinned to the places the plan shows.

A sowing puts in every place of its crop that is still free, all on one day. It is titled with that
crop alone, and its date, instructions and compost in the hole are those of that crop. It is scheduled with the crop
to sow (`sownCropKey`), which the database turns into a `crop-sowing` change with the `positions` it
fills (`private.crop_sowing_change`). It can be scheduled, recorded and undone whatever the
others do, but not together with a planting of the whole area, or of the same places. **Remove from draft**
takes that crop out of the area and leaves the others.

## Counts and advice

The draft reports the full planned pattern. Actual state uses its saved
occupied positions after partial transplants, final harvests or plants taken out.
Recording one crop's sowing or its transplanted positions leaves the other crop's positions
available for its own activity. Outcome batches can select positions from
several crops in the same row area. See
[plant outcomes](activities.md#record-pickings-harvests-and-plant-losses).

One shared preview result, `previewPlan`, serves canvas points, row guides,
measurements, summaries, mulch clearances, advice and generated work. Points carry area,
row, component and crop/cultivar identity. Totals group by crop/cultivar identity,
not display name, and count each point once. Reports show actual per-component
counts and their area total. Assigned area surface is counted once regardless
of the number of crops; derived occupancy cells partition that footprint.

The bed summary judges each pair of different crops of the bed once, within and across row
areas, however many areas hold them. It names the crops alone, and a cultivar only when a rule
is about it.
Cautions are advisory, and an explicit rule keeps its precedence as elsewhere
in [Advice](suggestions.md).

Ground history works on crop occupancy regions; a component is not given the
full area rectangle. Alternating rows use strips bounded by
midpoints between neighbouring row
centres, with outer strips reaching the area edges. Within-row planting subdivides
each row strip at midpoints between adjacent plant centres, assigning each cell
to its plant component. Outer cells reach the area edges, so every part of the area
is assigned once. These derived regions may
have 2.5 cm boundaries and are not editable grid geometry. They are translated
into garden coordinates for rotation overlap. A single-crop row area
covers its whole area. When only some positions are occupied, each plant covers
the 5 cm cell around it. These regions describe planned occupancy, not root
spread or inferred sowing/harvest dates.

Suggestions identify the target component explicitly. Applying a crop suggestion
changes that component without replacing other crops or its arrangement. Work
instructions include each crop's count, the distances of its own rows and plants,
and the letter it has in the pattern ("Rows of crop A in the pattern").
Previously saved activity text changes only through explicit regeneration; history
corrections never regenerate it automatically.

## Persistence

Area-plan format 6 stores a row area as `kind: rows` with a discriminated
`pattern`: `single`, `alternating` or `in-row`. The database rejects any
other kind. Common row settings belong to the
area; mixed components hold their IDs, plant snapshots and chosen plant distances.
Within-row patterns additionally store their sequence. The plan persists
configuration, not generated points, counts or occupancy regions.

Format 6 is the only saved format, and the database rejects any other version.
A single-crop row area is saved as a `single` pattern and uses the layout
described in [row geometry](planting.md). Converting mixed planting back
to Single crop saves a `single` pattern. Broadcast areas have no pattern.

A row area does not have one `crop`: code reads the crops of an area through
`patternComponents` (`rowPattern.ts`), and this holds for `rowAreas`,
`areaPlanFromBed`, summaries, ground history and activity generation.
Mixed components are never flattened into overlapping saved areas, and their
IDs do not change.

The database validates snapshots, component uniqueness, pattern sizes, lengths,
geometry, planted positions and limits in both draft and record writes. A
planted position names its row, its crop in the pattern and its column, each
counted from 0; the crop must be one of the pattern's. The limit is
1,000,000 candidate points per bed. Malformed or oversized configurations are rejected without
partial saves. Owners and shared editors have the same access and revision
rules as for any other layout change.

## Verification

`npm test` checks row patterns in four places, none of which draws pixels in a
browser:

- `tests/unit/layout/pattern-geometry.test.mjs` holds the worked examples above
  in both directions, repeated crops and partial cycles, the three within-row
  arrangements, odd gaps, missing references, resize, split and copy, the
  occupancy regions, the garden-wide colours and the gap guides between areas.
- `tests/unit/layout/plan-preview.test.mjs` checks the one preview every screen
  and summary reads.
- `tests/ui/layout-editor/mixed-patterns.test.mjs` drives the controls:
  incomplete drafts, autosave, the entry list, conversions with the crop to
  keep, Copy/Paste without the keyboard, bed resizing, swatches and Undo/Redo.
- `tests/database/layout-document/patterns.test.mjs` runs the same plans
  through the real migrations: the app and the database agree on how many
  plants fit, malformed and oversized patterns are refused, and owners and
  editors save and record while outsiders cannot.
