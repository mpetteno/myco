# Mixed crop planting specification

This guide covers current row-pattern behavior and format-6 compatibility.
Historical verification results below refer to the November 2026 rollout.

Row areas support a single crop, alternating whole rows, or alternating plants
within each row. Use separate areas for spatial crop blocks. Row sections are
removed from new pattern choices; saved section plans retain their original
geometry, editing and history compatibility. Family-only planting stays deferred.

Within-row planting includes Repeat (default), Shifted and Mirrored, confirmed by
the user on 24 November 2026. All use the requested number of rows independently
of the number of crops and retain the existing area, autosave and history flows.

## Implementation status

The format-6 foundation is implemented in `areaPlanV6.ts`, `rowPattern.ts` and
`patternGeometry.ts`. It includes explicit format-5 upgrades, snapshot-preserving
copies, exact section allocation, per-component counts, spacing warnings and
crop occupancy regions. Migration `202611240036_mixed_crop_row_patterns.sql`
provides matching PostgreSQL validation and downgrade protection without
rewriting stored gardens or history. It is applied and verified on live Supabase
as of 24 November 2026: 103 client-derived cases and 22 fixture scenarios passed,
with all fixture writes rolled back. Existing gardens passed an isolated
preservation check; concurrent editor saves accounted for the changing garden
fingerprint. The other 27 table fingerprints matched the initial baseline.

The editor supports pattern selection, component crops/cultivars, spacing,
section lengths, entry ordering, conversions and outside clearances. Canvas
points, crop colours and measurements follow the shared geometry. All row
patterns, including single crop and saved sections, use the same solid 5 px
plant markers without outlines, glow, shadows, crop-coloured backgrounds or
direction arrows. Area and bed resizing, neighbour adjustment, splitting,
Copy/Paste and Undo/Redo preserve pattern configuration. Copy/Paste is also
available under Area actions on touch devices.

Existing single-crop edits remain in format 5 until a pattern edit upgrades the
plan. Undo retains format 6 after an upgrade so saving cannot downgrade a stored
plan. Discarding an incomplete first pattern restores the saved format-5 plan
without a write. New mixed-pattern choices are disabled when a read-only schema
probe cannot confirm database support; Refresh area references checks again.

Bed/garden summaries, occupied regions in history, companion guidance, seasonal
crop filtering and generated task quantities enumerate every crop component.
Existing saved task text remains unchanged. Advice supports component-targeted
replacement suggestions: choose a stable row entry or section and replace its
crop/cultivar snapshot while retaining all chosen distances, IDs, bounds, section
proportions, mulch, plant positions and counts. Incompatible candidates have no
Apply action. Current spacing cautions remain visible. Crop ideas uses the
target's occupied regions for rotation and still-recorded crops elsewhere in
the bed for companion checks. Bed summary checks companions in the current
row plan. Applying a replacement uses normal autosave and Undo/Redo. Stale
target or layout actions are rejected. See [Advice](suggestions.md#replacing-one-crop-in-a-mixed-pattern).

Migration `202611240037_in_row_crop_patterns.sql` extends format 6 with
`{ kind: 'in-row', sequence: 'repeat' | 'shifted' | 'mirrored', entries }`.
It replaces only the pure candidate validator and adds an authenticated support
probe; no stored documents, access rules or format-6 downgrade protections change.
It is applied and verified on live Supabase as of 24 November 2026: 163
client-derived validation cases and 37 rolled-back fixture checks passed, including
owner/shared-editor saves and history for Repeat, Shifted and Mirrored. All 28
table fingerprints matched before/after migration. Between separate verification
reads the garden revision advanced from 327 to 330; the other 27 fingerprints
matched, and an isolated existing-garden check passed. RLS, constraints, existing
function grants and unrelated functions are unchanged; no fixtures remain.
PostgREST has reloaded the authenticated support probe. Refresh area references
or reload to enable the new mode. Older clients reject the unrecognised pattern
instead of saving it.

## Scope

Every planting selection requires a crop and may specify one of its cultivars.
Family filtering remains available. A botanical family alone cannot be assigned
to an area.

Mixed patterns apply to Harvest crop with Plant rows. Broadcast sowing, seed
mixtures and Green manure retain their current behavior. Individual plant editing, custom per-row sequences and succession dates remain
outside this version. Section rules below document saved-plan compatibility.

Existing [area rules](areas.md) and [row geometry](planting.md) continue to apply
unless a mixed-pattern rule below explicitly extends them.

## Pattern choices

| Pattern | Crop assignment | Editable arrangement |
| --- | --- | --- |
| Single crop | One crop or cultivar for every plant | Existing row controls |
| Alternating rows | Repeat an ordered sequence across the area | Two to eight sequence entries |
| Alternating plants within rows | Repeat two to eight entries inside every row | Repeat, Shifted or Mirrored; Repeat by default |
| Saved row sections (compatibility only) | Repeat saved spatial sections along every row | Existing lengths and settings remain editable |

Within-row entries repeat along the same axis as the plants. Their first row
starts at the top for lengthwise rows or the left for widthwise rows. Each row
must fit every entry once, but its final cycle can be partial. One row with three
crops is valid. Camera rotation never changes assignment.

Sequence entries and saved sections have stable IDs. Repeated crop selections are
allowed, including A → A → B for a two-to-one row ratio. A mixed pattern must
contain at least two distinct crop/cultivar selections. Counts aggregate repeated
selections, while editing retains their separate entries.

An alternating sequence starts at the left of the original bed when rows run
along its length, or at the top when rows run along its width. Row sections start
at the top for lengthwise rows, or at the left for widthwise rows. Camera rotation
never reverses these orders. The controls describe the starting side; the canvas
does not draw a direction arrow.

Alternating rows repeat the sequence until the chosen or automatic row count is
reached. A final partial repetition is allowed. There must be at least as many
rows as sequence entries, so every entry is represented.

Sections partition the entire along-row dimension into consecutive intervals.
Every section must contain at least one plant in every row. Section lengths
include their share of outside clearance and spacing at crop transitions; they
are not lengths measured between the first and last plant.

Crop/cultivar colours are assigned once across the whole garden, covering all
beds and row patterns. Repeated selections use the same colour, including when a
crop appears in both single and mixed planting. The palette extends beyond eight
colours instead of cycling; the eight-entry limit applies to an individual mixed
pattern. Assignment is independent of area/bed order and copy IDs. Active drafts
inherit the garden's assignments before allocating colours for additional crops.
Garden, bed and history canvases, entry swatches, summaries and sequence examples
share this scope in light and dark mode. With the same garden crop selections,
reorder, copy/paste and reload retain the mapping.

Every plant marker has a 2.5 px radius at every zoom level, with solid fill and no
outline. Forest, teal, plum, olive, slate and earth tones replace the bright
palette; light/dark variants keep the markers visible over soil and mulch.
Additional garden crops use muted generated shades without cycling the palette. Crop occupancy remains available for history/advice calculations but is
not shaded on the canvas. Labels and sequence letters remain visible alongside
colour. Colour assignments are never stored in the plan and require no migration.

## Spacing and clearances

All plant centres, row positions and section boundaries use the 5 cm grid.
Positive chosen plant and row distances round upward to that grid, as they do
today. Each entry retains its own crop snapshot and chosen plant distance.
Catalogue values are captured references, not live layout dependencies.

### Outside edges

Mixed areas use one shared set of Top, Right, Bottom and Left minimums. The
default for each side is the largest captured crop border minimum among all
entries, using 15 cm for snapshots without a minimum. This conservative rule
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
entry lacks a recommendation, require an explicit target before saving. Later
crop changes retain the chosen target. Reset uses the captured recommendations
and requires manual input if any are missing.

Automatic rows use the shared target and outside clearances with the current
balanced-row algorithm. Explicit row counts keep that target when it fits and
compress evenly on the grid when necessary, preserving outside minima. Rows
remain at least 5 cm apart. An impossible count is invalid; no rows are dropped.
New pattern drafts start with two rows; an alternating sequence longer than two
requires increasing the count or choosing Automatic.

For alternating rows, compare each actual row gap with the larger captured row
recommendation of its two crops. For within-row patterns and saved sections, compare with the largest captured
row recommendation across the entries. Display smaller actual gaps as advisory
warnings. Missing references are shown as unknown rather than inferred.

### Along alternating rows

Each row fits and centres as many plants as possible at that entry's chosen
plant distance inside the shared outside clearances. Different crops can have
different counts and endpoint positions. Each row must contain at least one
plant. Chosen plant distances below captured recommendations remain advisory.

### Alternating plants within rows

For entries A/B/C, the available arrangements are:

| Arrangement | First row | Second row | Third row |
| --- | --- | --- | --- |
| Repeat (default) | ABCABC… | ABCABC… | ABCABC… |
| Shifted | ABCABC… | BCABCA… | CABCAB… |
| Mirrored | ABCABC… | CBACBA… | ABCABC… |

Mirrored reverses the entry order, regardless of how many plants fit in a row.
It does not reverse the already-truncated previous row. Repeated entries allow
weighted sequences, for example A/A/B/C. Entry IDs and spacing travel with their
crop on reorder. Arrangement changes keep every position and only change crop
assignment; end-of-row partial cycles can affect per-crop counts.

Each row uses a uniform gap: the largest chosen plant distance, rounded up to
the 5 cm grid. Fit and centre as many positions as possible within the common
outside clearances. Reject a row shorter than one complete entry cycle. Shared
row count, target spacing, minimums and compression follow the existing rules.
Compare every adjacent plant gap with the larger captured recommendation of
that pair; compare row gaps with the largest captured row recommendation. A
missing reference leaves the recommendation unknown; warnings remain advisory.

The controls show a labelled three-row sequence example and the actual uniform
gap. Number of rows remains explicit or Automatic, independent of entry count.

### Along saved row sections (compatibility only)

At a transition from entry A to B, the required gap between plant centres is
`G = max(grid(A.chosenPlantDistance), grid(B.chosenPlantDistance))`.
This is a layout default, not a claim about horticultural compatibility.

At boundary coordinate B, reserve `floor(G / 10) * 5` cm on the preceding
section's side and the remaining distance on the following section's side.
For example, a 25 cm gap reserves 10 cm before the boundary and 15 cm after it.
These reservations replace outside-edge clearances at internal transitions;
outside minima apply only at the area's actual outer edges.

For each section, take its interval minus its near and far reservations. Fit
`floor(availableSpan / grid(chosenPlantDistance)) + 1` plants and centre the
remaining space using the current 5 cm rounding rule. Reject a negative span.
Zero span permits one plant. The actual transition gap can exceed G after
centring and must never be smaller. There are no shared or duplicate plants
at a boundary.

Compare actual transition gaps with the larger captured plant recommendation
of the two crops. Recommendations remain advisory; chosen distances and reserved
gaps are enforced. Geometry never removes plants to resolve a warning.

## Worked examples

These are synthetic geometry fixtures, not growing recommendations. Coordinates
are relative to a 100 × 200 cm area at the bed origin. Rows run along its length;
all crop border minimums are 15 cm and the chosen row target is 40 cm.

| Case | Placement | Expected count |
| --- | --- | --- |
| Existing single crop, 30 cm plant distance, two rows | x = 30, 70; y = 25, 55, 85, 115, 145, 175 | 12 plants |
| Alternating A at 20 cm, B at 30 cm, two rows | A at x = 30 with y = 20…180 in 20 cm steps; B at x = 70 with y = 25…175 in 30 cm steps | A 9, B 6; total 15 |
| Same alternating sequence, three rows | A, B, A at x = 15, 50, 85 | A 18, B 6; total 24; 35 cm row-gap warnings if both references are 40 cm |
| Sections A at 20 cm, B at 30 cm; 100 cm each; two rows | Boundary y = 100; reserve 15 cm each side. A at y = 20, 40, 60, 80; B at y = 120, 150, 180; x = 30, 70 | A 8, B 6; total 14; actual transition gap 40 cm |

Transposing width/length and x/y must produce the same counts for widthwise rows.
Moving the area adds its origin to every point without changing relative layout.

## Controls and draft behavior

Keep Purpose and Planting method in their existing positions. Plant rows shows
shared Rows run, Number of rows and target row distance controls before Pattern
(Single crop, Alternating rows and Alternating plants within rows). Saved section plans display a disabled Saved row sections choice while
retaining their controls. Converting away cannot recreate sections through the UI;
Undo can restore them.

Mixed controls show an ordered list with a family filter, crop, optional cultivar,
plant distance and Reset for each entry. Sections also show Length in cm in
5 cm steps. Add, Remove and Move earlier/later controls work with mouse, touch
and keyboard. Reordering moves the entry and its settings together. Removing
below two entries is blocked; changing to Single crop is a separate action.

Row direction, row count (or Automatic) and target row distance where applicable
precede Pattern for every row mode, without duplicate controls. Outside
clearances follow the crop list. A missing target always
exposes its input, including with an explicit row count. The canvas shows crop
colours, row positions, actual gaps and warnings. Area labels
include the pattern and crop names; area indices distinguish duplicate areas.

Changing from Single crop retains its selection as the first entry and adds an
unselected second entry. Converting between mixed modes retains entry IDs,
order, crops and plant distances. Within-row mode starts with Repeat. Converting
a saved section plan to either supported mixed mode drops its length weights
only through that explicit edit; Undo restores the original. Switching a mixed area to Single crop
or Broadcast sowing requires choosing the retained crop (initially the first
entry) and confirmation before removing the mixed arrangement. Single crop
retains that entry's plant distance and the common row settings. Broadcast
sowing requires an explicit density. Switching to Green manure confirms removal
of the mixed arrangement and requires a seed mixture and explicit density.

Editing a section length changes the following section by the opposite amount;
editing the last changes the preceding one. Reject an edit that leaves either
section below 5 cm or unable to fit its plants. Adding a section divides the
selected section, or the last when none is selected; the new crop starts unset.
Removing a section gives its length to the following section, or the preceding
one when removing the last. Every operation is one Undo step.

Incomplete crop selections, missing distances and invalid dimensions remain
editable drafts. Valid changes autosave through the existing revision queue.
Switching selection, navigation and sign-out retain existing draft protections.
Pattern changes and component edits never record completed history implicitly.

The garden overview also draws the bed's internal area separation lines above
mulch and beneath plant markers. Shared and partially shared rectangle edges
are merged into one line; the bed retains its own exterior outline. Bed editors
and legacy history previews use the same boundary layer so mulch cannot hide it.

## Resizing and copying

Moving an area preserves all pattern settings. Resizing never changes crop
choices, chosen distances, explicit row counts, sequence order or clearances.
Automatic rows and plant counts recalculate.

Section lengths scale proportionally when the along-row dimension changes.
Store positive integer proportions derived from the last explicit length edit,
independent of rounded previews. Allocate grid cells by flooring each ideal
share, then give remaining cells to the largest fractional remainders, breaking
ties by section order. Returning to an earlier size restores its allocations;
intermediate resize rounding never accumulates. Reordering retains the length
weight with its section. Changing row direction uses the same proportions along
the new axis.

Reject a resize if a section receives zero cells, any section cannot fit a plant,
an alternating-row sequence cannot fit all entries, or a within-row sequence
cannot fit one full cycle per row. Do not redistribute space
according to crop needs or silently remove a component. Apply these rules to
area resizing, affected neighbours and bed resizing atomically. Dragging stops
at the last valid geometry; numeric edits explain the invalid constraint.

Split area retains the existing longer-side split and duplicates the complete
pattern into both resulting areas. Each result restarts its sequence or scales
its section proportions independently. It does not clip existing plants. Reject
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

Use one shared preview result for canvas points, row guides, measurements,
validation, summaries, mulch clearances and generated work. Points carry area,
row, component and crop/cultivar identity. Totals group by crop/cultivar identity,
not display name, and count each point once. Reports show actual per-component
counts and their area total. Assigned area surface is counted once regardless
of the number of crops; derived occupancy cells partition that footprint.

The bed summary evaluates companion relationships among distinct crop
selections within and across row areas. For mixed plans it deduplicates repeated
comparisons for the same crop selections and areas.
Cautions remain advisory and existing explicit-rule precedence is preserved.

Ground history must enumerate crop occupancy regions rather than give every
component the full area rectangle. Sections use their full section rectangles;
alternating rows use strips bounded by midpoints between neighbouring row
centres, with outer strips reaching the area edges. Within-row planting subdivides
each row strip at midpoints between adjacent plant centres, assigning each cell
to its plant entry. Outer cells reach the area edges, so every part of the area
is assigned once. These derived regions may
have 2.5 cm boundaries and are not editable grid geometry. Translate them into
garden coordinates for rotation overlap. Historical single-crop occupancy keeps
its current interpretation. These regions describe planned occupancy, not root
spread or inferred sowing/harvest dates.

Suggestions identify the target entry explicitly. Applying a crop suggestion
changes that entry without replacing other crops or its arrangement. Work
recaps/checklists include each crop's count and row sequence or section location.
Previously saved task text changes only through explicit regeneration; history
corrections never regenerate it automatically.

## Persistence and compatibility

Introduce unified area-plan format 6. Keep `kind: rows` and add a discriminated
pattern: single, alternating, in-row, or sections for saved-plan compatibility. Common row settings belong to the
area; mixed entries hold their IDs, plant snapshots and chosen plant distances.
Within-row patterns additionally store their sequence. Saved sections hold integer
length weights. Persist configuration rather
than generated points, counts, occupancy regions or duplicate legacy row plans.

Formats 1–5 retain their existing readers and geometry. Existing format-5 single
areas use the current balanced layout without changes to counts or rounding.
Opening a plan does not save an upgrade. The first mixed edit upgrades the
document to format 6 and represents its other row areas as single patterns while
preserving their snapshots and layout. Broadcast areas remain equivalent.

Replace assumptions that one row area has one `plant`, especially `rowPlan`,
`areaPlanFromBed`, summaries, ground history and task generation. Never flatten
mixed entries into persisted overlapping areas or change their stable identity
just to reuse the old renderer.

A migration must validate snapshots, entry uniqueness, pattern sizes, lengths,
geometry and limits in both garden and history writes. Retain the limit of
12 areas and 20,000 candidate points per bed; pattern entries do not consume
extra area slots. Reject malformed or oversized configurations without partial
saves. Owners and shared editors retain their current access and revision rules.

The database must reject downgrading a saved format-6 plan to an earlier format
through ordinary garden saves. Converting mixed planting back to Single crop
keeps format 6. This prevents older clients from silently losing mixed settings.
The migration passed local validation before its approved live rollout on 24 November 2026.

## Implementation and acceptance

1. Implement format-6 types and a deterministic mixed preview with the examples
   above, then add matching PostgreSQL validation and backward-compatibility fixtures.
2. Offer alternating rows and within-row patterns with Repeat, Shifted and Mirrored.
   Preserve saved sections without offering them for new arrangements.
3. Verify counts and positions for both directions, odd grid dimensions,
   asymmetric clearances, repeated crops, missing references, manual/automatic
   rows, compressed spacing and every transition between sections.
4. Verify resize reversibility, neighbour and bed resize rejection, split,
   copy/paste, Undo/Redo, save/reload, failures, conflicts and shared editing.
5. Verify spatial rotation evidence, internal companion advice, summaries and
   regenerated task quantities against the generated points. Preserve older
   historical counts and existing saved task text.
6. Run the full test suite and production build, then check desktop and phone
   browser controls, rotated canvas orientation and keyboard navigation.
