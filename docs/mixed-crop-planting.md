# Mixed crop planting specification

This guide covers row-pattern behavior and the format-6 fields that store it.

Row areas support a single crop, alternating whole rows, or alternating plants
within each row. Use separate areas for spatial crop blocks. Family-only
planting stays deferred.

Within-row planting includes Repeat (default), Shifted and Mirrored. All use the
requested number of rows independently of the number of crops, and use the same
area, autosave and history flows as other row areas.

## Implementation status

Row patterns are implemented in `rowPattern.ts`, `patternLayout.ts` and
`planPreviewRows.ts`, on the plan model in `areaPlan.ts`, and previewed by
`previewPlan` (`planPreview.ts`). They cover
snapshot-preserving copies, per-component counts, spacing warnings and crop
occupancy regions.
The database runs matching validation on every saved layout; see
[Database](database.md#layout-documents).

The editor supports pattern selection, component crops/cultivars, spacing,
component ordering, conversions and outside clearances. Canvas
points, crop colours and measurements follow the shared geometry. All row
patterns, including single crop, use the same solid 5 px
plant markers without outlines, glow, shadows, crop-coloured backgrounds or
direction arrows. Area and bed resizing, neighbour adjustment, splitting,
Copy/Paste and Undo/Redo preserve pattern configuration. Copy/Paste is also
available under Area actions on touch devices.

Every saved plan is format 6, and a single-crop row area is saved as a `single`
pattern. Discarding an incomplete pattern restores the saved plan without a
write.

Bed/garden summaries, occupied regions in history, companion guidance, seasonal
crop filtering and generated activity quantities enumerate every crop component.
Existing saved activity text remains unchanged. Advice supports component-targeted
replacement suggestions: choose a stable row component and replace its
crop/cultivar snapshot while retaining all chosen distances, IDs, bounds,
mulch, plant positions and counts. Incompatible candidates have no
Apply action. Current spacing cautions remain visible. Crop ideas uses the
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
mixtures and Green manure retain their current behavior. Individual plant editing, custom per-row sequences and succession dates remain
outside this version.

Existing [area rules](areas.md) and [row geometry](planting.md) continue to apply
unless a mixed-pattern rule below explicitly extends them.

## Pattern choices

| Pattern | Crop assignment | Editable arrangement |
| --- | --- | --- |
| Single crop | One crop or cultivar for every plant | Existing row controls |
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

Crop/cultivar colours are assigned once across the whole garden, covering all
beds and row patterns. Repeated selections use the same colour, including when a
crop appears in both single and mixed planting. The palette extends beyond eight
colours instead of cycling; the eight-component limit applies to an individual mixed
pattern. Assignment is independent of area/bed order and copy IDs. Active drafts
inherit the garden's assignments before allocating colours for additional crops.
Garden, bed and history canvases, component swatches, summaries and sequence examples
share this scope in light and dark mode, each through `useCropColor`; a crop not
chosen yet has no colour. With the same garden crop selections,
reorder, copy/paste and reload retain the mapping.

Every plant marker has a 2.5 px radius at every zoom level, with solid fill and no
outline. Forest, teal, plum, olive, slate and earth tones replace the bright
palette; light/dark variants keep the markers visible over soil and mulch.
Additional garden crops use muted generated shades without cycling the palette. Crop occupancy remains available for history/advice calculations but is
not shaded on the canvas. Labels and sequence letters remain visible alongside
colour. Colour assignments are never stored in the plan.

## Spacing and clearances

All plant centres and row positions use the 5 cm grid.
Positive chosen plant and row distances round upward to that grid, as they do
today. Each component retains its own crop snapshot and chosen plant distance.
Catalogue values are captured references, not live layout dependencies.

### Outside edges

Mixed areas use one shared set of Top, Right, Bottom and Left minimums. The
default for each side is the largest captured crop border minimum among all
components, using 15 cm for snapshots without a minimum. This conservative rule
keeps a rectangular planting envelope when crops have different requirements.

Per-edge overrides remain in cm and cannot be below that shared minimum. Reset
removes overrides. A crop change that raises the minimum leaves incompatible
overrides visible as invalid draft values; it does not silently replace them.
Effective minima are rounded upward to the grid for placement.

On the editor canvas, a guide across neighbouring row areas spans the complete
normal gap between their facing plant envelopes: both actual border clearances,
plus any empty space between the rectangles. For example, 15 cm + 25 cm displays
40 cm; a 10 cm space between areas makes it 50 cm. Selecting either side shows
the same total. Individual clearance fields and recaps retain their own border
values. Shared edges may be partial or meet several neighbours; nearer rectangles,
including non-row areas, block guides through them. Corner contact alone is not
adjacency. These guides stay visible alongside compressed row/plant gap labels.

### Between rows

One target row distance applies to the entire area. On initial mixed-pattern
setup it defaults to the largest available captured row recommendation; if any
component lacks a recommendation, require an explicit target before saving. Later
crop changes retain the chosen target. Reset uses the captured recommendations
and requires manual input if any are missing, as for a component with no crop yet.

Automatic rows use the shared target and outside clearances with the current
balanced-row algorithm. Explicit row counts keep that target when it fits and
compress evenly on the grid when necessary, preserving outside minima. Rows
remain at least 5 cm apart. An impossible count is invalid; no rows are dropped.
New pattern drafts start with two rows; an alternating sequence longer than two
requires increasing the count or choosing **Automatic**, the button beside Number
of rows.

For alternating rows, compare each actual row gap with the larger captured row
recommendation of its two crops. For within-row patterns, compare with the largest captured
row recommendation across the components. Display smaller actual gaps as advisory
warnings. Missing references are shown as unknown rather than inferred.

### Along alternating rows

Each row fits and centres as many plants as possible at that component's chosen
plant distance inside the shared outside clearances. Different crops can have
different counts and endpoint positions. Each row must contain at least one
plant. Chosen plant distances below captured recommendations remain advisory.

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
the 5 cm grid. Fit and centre as many positions as possible within the common
outside clearances. Reject a row shorter than one complete component cycle. Shared
row count, target spacing, minimums and compression follow the existing rules.
Compare every adjacent plant gap with the larger captured recommendation of
that pair; compare row gaps with the largest captured row recommendation. A
missing reference leaves the recommendation unknown; warnings remain advisory.

The controls show a labelled three-row sequence example and the actual uniform
gap. Number of rows remains explicit or Automatic, independent of component count.

## Worked examples

These are synthetic geometry fixtures, not growing recommendations. Coordinates
are relative to a 100 × 200 cm area at the bed origin. Rows run along its length;
all crop border minimums are 15 cm and the chosen row target is 40 cm.

| Case | Placement | Expected count |
| --- | --- | --- |
| Single crop, 30 cm plant distance, two rows | x = 30, 70; y = 25, 55, 85, 115, 145, 175 | 12 plants |
| Alternating A at 20 cm, B at 30 cm, two rows | A at x = 30 with y = 20…180 in 20 cm steps; B at x = 70 with y = 25…175 in 30 cm steps | A 9, B 6; total 15 |
| Same alternating sequence, three rows | A, B, A at x = 15, 50, 85 | A 18, B 6; total 24; 35 cm row-gap warnings if both references are 40 cm |

Transposing width/length and x/y must produce the same counts for widthwise rows.
Moving the area adds its origin to every point without changing relative layout.

## Controls and draft behavior

Keep Purpose and Planting method in their existing positions. Plant rows shows
shared Rows run, Number of rows and target row distance controls before Pattern
(Single crop, Alternating rows and Alternating plants within rows).

Mixed controls show an ordered list with one field for the crop or cultivar, the
plant distance and Reset for each component. Each crop is headed by the letter it
has in the example above the list (Crop A, Crop B). Add, Remove and Move earlier/later
controls work with mouse, touch and keyboard. Reordering moves the component and
its settings together. Removing below two components is blocked; changing to
Single crop is a separate action. Each of these edits is one Undo step.

Row direction, row count (or Automatic) and target row distance where applicable
precede Pattern for every row mode, without duplicate controls. Outside
clearances follow the crop list. A missing target always
exposes its input, including with an explicit row count. The canvas shows crop
colours, row positions, actual gaps and warnings. Area labels
include the pattern and crop names; area indices distinguish duplicate areas.

Changing from Single crop retains its selection as the first component and adds an
unselected second component. Converting between mixed modes retains component IDs,
order, crops and plant distances. Within-row mode starts with Repeat. Switching a mixed area to Single crop
or Broadcast sowing requires choosing the retained crop (initially the first
component) and confirmation before removing the mixed arrangement. Single crop
retains that component's plant distance and the common row settings. Broadcast
sowing requires an explicit density. Switching to Green manure confirms removal
of the mixed arrangement and requires a seed mixture and explicit density.

Incomplete crop selections, missing distances and invalid dimensions remain
editable drafts. Valid changes autosave through the existing revision queue.
Switching selection, navigation and sign-out retain existing draft protections.
Pattern changes and component edits never record completed history implicitly.

The garden overview also draws the bed's internal area separation lines above
mulch and beneath plant markers. Shared and partially shared rectangle edges
are merged into one line; the bed retains its own exterior outline. Bed editors
and history previews use the same boundary layer so mulch cannot hide it.

## Resizing and copying

Moving an area preserves all pattern settings. Resizing never changes crop
choices, chosen distances, explicit row counts, sequence order or clearances.
Automatic rows and plant counts recalculate.

Reject a resize if an alternating-row sequence cannot fit all components, or a
within-row sequence cannot fit one full cycle per row. Do not redistribute space
according to crop needs or silently remove a component. Apply these rules to
area resizing, affected neighbours and bed resizing atomically. Dragging stops
at the last valid geometry; numeric edits explain the invalid constraint.

Split area retains the existing longer-side split and duplicates the complete
pattern into both resulting areas. Each result restarts its sequence. It does
not clip existing plants. Reject
the split if either result fails validation. Explain this behavior in the action
description. Copy/paste and the new split area receive fresh component, area and
mulch-layer IDs; the original half keeps its IDs. Undo restores the whole edit.

## Counts and advice

The draft reports the full planned pattern. Actual state uses its saved
occupied positions after partial transplants, final harvests or losses.
Recording one crop's transplanted positions leaves the other crop's positions
available for its own activity. Outcome batches can select positions from
several crops in the same row area. See
[plant outcomes](activities.md#record-pickings-harvests-and-plant-losses).

One shared preview result, `previewPlan`, serves canvas points, row guides,
measurements, summaries, mulch clearances, advice and generated work. Points carry area,
row, component and crop/cultivar identity. Totals group by crop/cultivar identity,
not display name, and count each point once. Reports show actual per-component
counts and their area total. Assigned area surface is counted once regardless
of the number of crops; derived occupancy cells partition that footprint.

The bed summary evaluates companion relationships among distinct crop
selections within and across row areas. For mixed plans it deduplicates repeated
comparisons for the same crop selections and areas.
Cautions remain advisory and existing explicit-rule precedence is preserved.

Ground history must enumerate crop occupancy regions rather than give every
component the full area rectangle. Alternating rows use strips bounded by
midpoints between neighbouring row
centres, with outer strips reaching the area edges. Within-row planting subdivides
each row strip at midpoints between adjacent plant centres, assigning each cell
to its plant component. Outer cells reach the area edges, so every part of the area
is assigned once. These derived regions may
have 2.5 cm boundaries and are not editable grid geometry. Translate them into
garden coordinates for rotation overlap. A single-crop row area
covers its whole area. When only some positions are occupied, each plant covers
the 5 cm cell around it. These regions describe planned occupancy, not root
spread or inferred sowing/harvest dates.

Suggestions identify the target component explicitly. Applying a crop suggestion
changes that component without replacing other crops or its arrangement. Work
recaps/checklists include each crop's count and the letter it has in the
pattern ("follow Crop A in the pattern").
Previously saved activity text changes only through explicit regeneration; history
corrections never regenerate it automatically.

## Persistence and compatibility

Area-plan format 6 stores a row area as `kind: rows` with a discriminated
`pattern`: `single`, `alternating` or `in-row`. The database rejects any
other kind. Common row settings belong to the
area; mixed components hold their IDs, plant snapshots and chosen plant distances.
Within-row patterns additionally store their sequence. The plan persists
configuration, not generated points, counts or occupancy regions.

Format 6 is the only saved format, and the database rejects any other version.
A single-crop row area is saved as a `single` pattern and uses the balanced
layout described in [row geometry](planting.md). Converting mixed planting back
to Single crop saves a `single` pattern. Broadcast areas have no pattern.

Code must not assume that one row area has one `crop`; this applies to
`rowAreas`, `areaPlanFromBed`, summaries, ground history and activity generation.
Never flatten mixed components into persisted overlapping areas or change their
stable identity.

The database validates snapshots, component uniqueness, pattern sizes, lengths,
geometry, planted positions and limits in both draft and record writes. A
planted position names its row, its crop in the pattern and its column, each
counted from 0; the crop must be one of the pattern's. The limit is
12 areas and 20,000 candidate points per bed; pattern components do not consume
extra area slots. Malformed or oversized configurations are rejected without
partial saves. Owners and shared editors have the same access and revision
rules as for any other layout change.

## Implementation and acceptance

1. Implement format-6 types and a deterministic mixed preview with the examples
   above, then add matching PostgreSQL validation.
2. Offer alternating rows and within-row patterns with Repeat, Shifted and Mirrored.
3. Verify counts and positions for both directions, odd grid dimensions,
   asymmetric clearances, repeated crops, missing references, manual/automatic
   rows and compressed spacing.
4. Verify resize reversibility, neighbour and bed resize rejection, split,
   copy/paste, Undo/Redo, save/reload, failures, conflicts and shared editing.
5. Verify spatial rotation evidence, internal companion advice, summaries and
   regenerated activity quantities against the generated points. Preserve
   existing saved activity text.
6. Run the full test suite and production build, then check desktop and phone
   browser controls, rotated canvas orientation and keyboard navigation.
