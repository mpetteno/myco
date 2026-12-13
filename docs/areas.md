# Unified bed areas

[Mixed crop planting](mixed-crop-planting.md) uses format 6 for alternating
whole rows and alternating plants within every row. In Harvest crop → Plant rows,
choose Pattern, select two to eight crops/cultivars, and choose Repeat (default),
Shifted or Mirrored for within-row planting. The number of rows is independent
of the number of crops. Reorder entries and adjust their chosen plant distances;
within-row positions use the largest chosen gap on the 5 cm grid. Row sections
are removed from new choices; saved section plans remain readable and editable.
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
against soil and mulch, with matching light/dark variants. Plant markers have no
white outline, glow or shadow; direction arrows and
crop-coloured background shading are removed. The canvas uses actual row
measurements for every pattern. Internal area separation lines also appear in
the garden overview, above mulch and below plants. Shared edges are drawn once;
the bed keeps its exterior outline. Area/bed resizing, neighbour adjustment,
splitting, Copy/Paste and Undo/Redo retain component snapshots and proportions.
Area actions offers Copy area and Paste area on all devices. Splitting restarts
the complete pattern independently in each half and requires both halves to fit.
Existing single-crop plans stay in format 5 until mixed editing upgrades them;
Undo never downgrades a saved format-6 plan.

Migration `202611240036_mixed_crop_row_patterns.sql` is applied and verified on
live Supabase as of 24 November 2026. Live checks covered 103 client-derived
validation cases and 22 fixture scenarios, including permissions, persistence,
history, task completion and downgrade protection. Verification fixtures were
rolled back; an isolated check confirmed existing gardens were preserved while
concurrent editor saves continued. Other table counts and fingerprints matched
the initial baseline. PostgREST has reloaded the validator.

The editor probes the pure validator without writing data. Refresh area
references or reload to enable mixed choices. Missing support in other
environments disables those choices while single-crop editing continues.

`previewAreaPlanV6` returns plant identity, component counts, guides, warnings and
occupancy regions. `validateAreaPlanV6` validates a complete document, and
`upgradeAreaPlanToV6` wraps format-5 rows without changing their positions.
Section allocation uses exact integer arithmetic. `rowPlan` provides a transient
projection for canvas and summary consumers, retaining each row pattern; it is
never persisted as an extra legacy plan.

A bed has one `areaPlan` document. Current drafts use format 5 for single-crop
plans and format 6 when mixed patterns are enabled. The format-5 shape is

```ts
{ version: 5, respectAreaSpacing: false, areas: PlanArea[] }
```

Every area has a stable ID, rectangle in bed coordinates, purpose
(`crop` or `green_manure`) and an ordered `mulch` array. Its planting `kind` is:

- `rows`: a crop/cultivar snapshot, direction, chosen row count and spacing. Uses
  balanced row geometry, the captured crop minimum and optional per-edge `clearancesCm`. Rows
  always use Harvest crop purpose.
- `broadcast`: a crop/cultivar or mixture snapshot, density and density unit.
  Density always uses `g_m2` (grams per m²), for crops and mixtures. The editor
  shows g/m² on the density field and has no unit selector. Quantity is density
  × area in m². Mixture component weights use the saved percentages.
- `unplanted`: a bare area in the recorded state or a legacy document, which
  can retain mulch. A layout or preparation activity can establish the footprint
  before planting is recorded.

Recorded row areas can also carry occupied-position IDs. Partial transplants
and plant outcomes use those IDs to retain the original pattern while showing
the plants present in the recorded area.

**Green manure** always uses a seed mixture with broadcast sowing. Broadcast sowing can also use Harvest
crop purpose. A
mixture is a separate catalogue composition of crops/cultivars, rather than a
botanical hierarchy level. Seed mixtures are used only for Green manure.

Migration `202611240037_in_row_crop_patterns.sql` is applied and verified live
as of 24 November 2026. All 163 client-derived cases and 37 rolled-back fixture
checks passed, including all three within-row modes, owner/editor writes, denied
access, history and preservation. The migration preserved all 28 table
fingerprints; later garden revision changes were isolated from the checks, and
the other 27 fingerprints matched. Existing grants, RLS, constraints and unrelated
functions are unchanged. No fixtures remain. PostgREST has reloaded the support
probe; refresh area references or reload to enable within-row choices. New
choices remain disabled in environments without the migration.

## Row sections and separate areas

Use **separate areas** for new spatial crop blocks. Row sections are retained
only for existing saved plans, with the following compatibility semantics.


Row sections share one rectangular area. The same section sequence repeats along
every row, with common row direction, row count, row distance, outside minimums
and mulch layers. Each section has its own crop/cultivar and chosen plant spacing.
Section lengths scale together when the area or bed changes size.

Separate areas have independent rectangles, row settings, crop clearances and
mulch. They can produce the same drawing when their geometry and settings match,
but those row settings are not linked. Each area's border clearances apply at
its own edges; sections use one shared crop-transition gap at internal boundaries.
Consequently the two approaches can produce different endpoint positions/counts.

Use separate areas for carrots followed by an onion block, or crop blocks whose
row count, direction, dimensions or mulch need to differ. Use within-row planting
for carrots and onions alternating plant by plant in the same rows. A pattern occupies one of the twelve area slots; separate
rectangles each occupy a slot.

## Editor

Use **Add area**, then **Areas**. Row direction (**Rows run**), **Number of
rows** and target row distance appear before **Pattern** where applicable, for
both single and mixed planting. The controls share one
**Purpose** selector first. For Harvest crop, the **Planting method** selector
below it offers **Plant rows** or **Broadcast sowing**. Green manure uses broadcast
sowing automatically and hides the method selector. Area names automatically
use the selected cultivar name, crop name when no cultivar is selected, or seed
mixture name. There is no Area name field. Choose planting settings and optional
mulch layers. Crop planting first selects a
**Crop**, followed by an optional **Cultivar** belonging to that crop. Switching
crops clears the cultivar. Saved cultivars remain visible if later removed from
the catalogue. Green manure shows only a **Seed mixture** selector. Harvest
areas show only **Crop** and optional **Cultivar**, with no sowing-material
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
composition and calculated weights. Refreshing references does not update saved
snapshots; selecting a catalogue entry again adopts the current revision.

**Focus area** or a desktop double-click enlarges an area within the bed page.
Neighbouring areas remain visible and selectable. Use the mouse wheel, pinch,
or **Zoom in / Zoom out** to zoom; wheel zoom follows the pointer and pinch
follows the fingers. Enable **Pan** to drag the view with a mouse or one finger;
two fingers can zoom and pan together. **Fit bed** restores the full bed.
These view changes never save geometry or add undo steps.

**Area position & size** edits the rectangle in bed coordinates. **Plant
clearances** sets minimum distances from that rectangle’s edges to plant centres.
Top, Right, Bottom and Left follow the bed axes regardless of view rotation or
row direction. Each uses 5 cm increments and defaults to the saved crop minimum
(15 cm for older snapshots). Overrides cannot go below that minimum.
The controls show actual gaps, which may be larger after balanced placement.
Reset clearances removes all overrides. Broadcast sowing still uses the full area.

Canvas guides between neighbouring row areas show the full gap between facing
plants, combining both actual border clearances and any empty space between
area edges. Thus 15 cm + 25 cm is shown as 40 cm, whichever area is selected.
The clearance fields still show the individual area's values. Both bed axes,
partial shared edges and multiple neighbouring areas are supported. Guides do
not pass through an intervening area or treat corner contact as a shared edge.

Optional format-5 row fields use `clearancesCm: { top?, right?, bottom?, left? }`
in cm. Moving, resizing, splitting, copying and Undo preserve these values;
resizing never scales them. Crop changes retain overrides and require correction
if the new saved crop minimum is larger. Reference refresh keeps saved choices
and clearances. Invalid edits remain drafts; the last valid plan stays saved.
Apply `202611240033_area_minimum_clearances.sql` for matching storage validation.
It changes validators without rewriting gardens or history and has no dependency
on the separate garden-deletion migration 032.

Desktop controls stay beside the canvas. Phone controls overlay it and close
when focusing an area. A bed opens with no area selected. Click or tap an area
on the bed to open its controls from any bed tab.
Selection, resize controls, measurement warnings and save feedback do not resize
or recenter the canvas. Focused areas keep their camera during edits and resize previews.
**Advice** opens Suggestions separately from Areas, Summary and bed Settings.
Suggestions retain their planning date across panels and apply only when chosen.

Mulch belongs to the area and has no independent rectangle. Zero to eight layers
run bottom to top; deleting the final layer is allowed. The top layer renders
across the area with 5 cm clearance around individual row plants. Broadcast
areas render as a filled surface, without fabricating individual plant positions.
Seed quantities appear separately from row plant counts in bed and garden recaps.

The 5 cm grid, non-overlap, neighbour resizing, autosave, pending-save navigation
and invalid-draft protection apply across all methods. Up to twelve areas fit
in a bed. Resizing rows must preserve their clearances and chosen row counts;
broadcast areas can shrink to a 5 cm rectangle. Splitting copies
content but creates independent area/layer IDs. Resizing changes seed quantity
without changing density or mixture composition.

Resizing a bed scales all its areas on the 5 cm grid, including their shared
edges and attached mulch. Garden handles and numeric bed settings use the same
rules. Plant snapshots, IDs, chosen row counts, spacing and sowing density stay
unchanged; plant counts and seed quantities follow the resized areas. Resizing
stops before an area loses the minimum space for its plants and chosen rows.
The bed and area geometry save together and Undo/Redo restores the full snapshot.

## Persistence and history

`Bed.areaPlan` is the sole source for new saves. Transient projections reuse the
existing row geometry and mulch rendering code; they are not persisted as extra
`plantingPlan` or `mulchPlan` properties. Client and database reject documents
containing both the unified and legacy fields. Garden resizing and copy/paste
also validate/preserve the new areas.

Apply migration `202611170021_unified_areas_seed_mixtures.sql` after 020. It adds
mixture tables, the administrator-only RPC, and unified area validation to garden
and history writes. It converts existing format-5 row layouts without standalone
mulch into the new structure, preserving IDs, choices, geometry and snapshots.
Garden/bed records and existing history are not deleted. Older history keeps its
legacy renderer. Editing a legacy row layout creates a unified draft only on the
first valid edit; opening it or editing bed metadata does not rewrite it.

Legacy overlapping standalone mulch rectangles do not have an exact equivalent
in the new attachment model. Such an old layout requires clearing before editing;
its recorded snapshot remains available through the legacy read-only renderer.

The [paired green manure workflow](activities.md#green-manure) schedules sowing
and cutting as separate activities. Recording the scheduled cut ends the live
planting and adds a cuttings layer in actual history. Custom work logged as
notes only has no automatic effect on the area.

## Verification

Tests cover client/database validation agreement, mixture totals and cultivar
ownership, administrator/reader/anonymous permissions, atomic rollback and stale
versions, saved snapshots, densities and seed quantities, resizing and copying,
all three editor methods, attached mulch, autosave failures, invalid drafts,
catalogue section navigation and history. No live test mixtures are inserted.


Migration `202611170022_planting_method_purposes.sql` supports format 2 and enforces
its two methods and harvest-only row purpose in garden and history writes.
Format-1 snapshots remain readable. An older unplanted area requires choosing a
current planting method before its edits save; no density is guessed. Older row
areas use Harvest crop in the editable draft. Opening a legacy area alone does
not rewrite its saved document.


Migration `202611170023_green_manure_mixtures.sql` introduces format 3, requiring
seed-mixture snapshots for Green manure in new garden and history writes. Older
crop-based Green manure snapshots remain readable; an editable draft requires
choosing an actual seed mixture before saving. Missing mixtures do not cause a
fallback to a catalogue crop or an invented valid composition.


Legacy seed-count snapshots remain readable with their original quantities. When
editing one, enter a new rate in g/m²; the editor clears the density because a
seed count cannot be interpreted as a weight. Saved gram-based densities are
preserved.


Migration `202611170024_harvest_crop_selection.sql` adds format 4, requiring a
crop/cultivar selection for Harvest crop broadcast areas, a seed mixture for
Green manure, and g/m² for new broadcast densities. Prior documents remain
readable. Editing an older Harvest crop mixture requires choosing a crop and
entering its density; its mixture is not silently reclassified or overwritten.


Legacy custom name values remain in saved documents for schema compatibility but
are ignored when displaying area labels. Editor titles, area lists, canvas labels,
recaps and derived mulch labels use the selected planting reference automatically.


Migration `202611170025_independent_area_spacing.sql` adds format 5. Each row area
uses only its own row spacing, plant spacing and minimum border clearances.
Adjacent areas never remove one another's plants. The cross-area spacing control
and override warnings are removed. Current garden plans have that check disabled;
area bounds, planting snapshots, row settings and mulch remain intact. Historical
snapshots retain their prior algorithms and recorded counts. The legacy boolean
is kept as `false` in new documents for schema compatibility.


The area settings pane contains fields, action controls and validation messages.
Inline explanatory paragraphs, reference summaries and general guidance are
omitted. Seed totals and saved mixture component weights are read-only fields;
missing required selections and row-spacing warnings remain visible.
