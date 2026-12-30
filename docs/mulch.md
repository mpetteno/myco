# Mulch

Open **Menu → Catalogue**, then select **Mulch materials**. Garden editors can
use the saved materials through the layer picker in each bed area. Whether a
crop is mulched, with a loose material or a sheet, and when, is advised by the
crop's mulch rules: see [Advice on mulching](activities.md#advice-on-mulching).

There is one app-wide catalogue. Signed-in users can browse and search names
and notes. The same administrators who manage the plant catalogue can add and
edit mulch types. Garden ownership and sharing do not grant catalogue editing.
A new database has no materials; they arrive with the
[catalogue import](deployment.md#catalogue-transfer) or are added by
administrators.

Each type has a name (1–100 characters), optional notes (up to 2,000 characters),
a stable ID and a revision. Names must be unique regardless of case or surrounding
spaces. It also has a **Look**, chosen from a list: what the material looks like on
the ground, which is [the colour it is drawn in](#the-colour-of-an-area) and the
[starter weight](#quantity-estimates) its layers are estimated with. A new
material starts as **Other**. The form offers the look only where it decides
something: compost and the cuttings of a green manure are drawn, and weighed, by
what they are, so their form has no **Look**, and a save leaves the one they have
as it is. Edits check the loaded revision. A conflicting edit, network failure or
revoked administrator role keeps the form open with its entered values. Return
to the catalogue and refresh to load the current entries and permissions.

Materials are stored in `public.mulch_types`, which has Row Level Security,
restricted write columns, duplicate protection and the catalogue version
trigger. [Database](database.md#catalogue) lists the catalogue tables.
Administrator provisioning is documented in [catalogue setup](catalogues.md).

Administrators can remove a type using **Remove** and a confirmation. The
`delete_mulch_type` function checks administrator membership and the loaded
revision. Plans, activities and history keep their saved material references;
direct table deletion is denied to clients.

## Layers attached to an area

Open a bed and select an area (on a phone, then choose **Edit area**): its
fields open in the **Areas** panel, with **Add mulch layer** among them. Plant
rows and broadcast sowing areas can all have zero to eight layers. There is no separate mulch area.
Layers share the area's position and dimensions and move/resize with it.

Choose a catalogue material for each layer. **Lower**, **Higher** and **Remove**
manage the stack from bottom to top; a removed layer can be taken back with Undo. The final layer is the visible surface.
[Its colour](#the-colour-of-an-area) is the area's on the drawings.
Removing the last layer leaves the same area without mulch. Materials may repeat. The layers are laid
together, or [each on its day](activities.md#mulch-laid-a-layer-at-a-time).

### The colour of an area

On the garden drawing and on the bed's own, an area has the colour of its mulch
(`features/layout-editor/mulch/utils/mulchRendering.ts`):

- A material has the colour of its **Look** in the catalogue (`mulch_types.look`, the list
  `mulchLooks` in `domain/catalogue/mulchCatalogue.ts`): straw golden, hay pale green, leaves
  dark brown, bark red brown, cardboard beige, compost dark, grass clippings green, fabric dark
  green. Its name says nothing: a material that is renamed keeps its colour.
- A material whose look is **Other** has one of six colours, always the same for that material.
- What a material is comes before its look: a living mulch is green, and so are the cuttings
  of a green manure, and compost is dark, the last two by their
  [role](#categories-and-living-mulch). `knownByLook` in `domain/catalogue/mulchCatalogue.ts`
  says which materials the look speaks for; the drawing and the catalogue's form both ask it.
- With two layers or more, the colour is 80% that of the top layer and 20% that of the layer
  right under it. The layers further down do not show.

The look is the catalogue's and not the layer's. The copy of its material that a layer keeps in
a plan, in a record and in planned work has no look (`snapshotMulchMaterial`), so a look that
changes rewrites no garden: every drawing asks the catalogue what look each material has now
(`useMaterialLooks`, on the catalogue's own read of the mulch tables, which a bed without mulch
does not ask for) and shows the new colour, in drafts and in the recorded garden alike. While
the catalogue is being read, and for a material that is no longer in it, the material is drawn
as **Other**.

The ground around each plant keeps the colour of the soil.

### The same layers on several areas

**Mulch several areas**, beside the drawing, lays the same layers on the areas you choose, as
[Several areas at once](areas.md#several-areas-at-once) describes:

- The layers are entered as those of one area are, bottom to top, with **Add mulch layer**,
  **Lower**, **Higher** and **Remove**, and each says how much the chosen areas need. They start
  as the layers of the first area of the bed that has any.
- When a chosen area has mulch, **Mulch already there** says whether it stays under these layers
  or is replaced by them. Where the top of the area already has the materials the new layers
  start with, in the same order, those layers are not doubled: they take the new amounts
  (`withLaidMulch` in `domain/layout/mulchPlan.ts`).
- Nothing is applied without a layer, while an amount is wrong, or when an area would have more
  than eight layers: the form names that area.

Each area then has layers of its own, to change or remove by themselves.

Every layer automatically excludes a circle of **5 cm radius** around every
plant point in the bed, including circles that intersect a mulch area's edge.
Clearance follows the current planting preview while editing, and the saved
planting plan in the garden view. It uses real cm, independent of display zoom
or orientation. Overlapping circles stay uncovered. Mulch uses an isolated
canvas surface so clearing the circles reveals soil without erasing the grid,
plants or other beds. Lower layers have the same clearance and cannot show
through a top-layer hole.

Valid area edits autosave atomically through the garden save queue.
Back waits for saves; invalid fields need correction or discarding. Neighbour
resizing respects all area kinds and the clearances/rows of row plantings.
Changing an area's planting method keeps its dimensions, purpose and layers.
Deleting an area removes its attached layers. Copying a bed gives areas and
layers new IDs and deep-copies their catalogue snapshots.

Plans store material snapshots in each area's `mulch` array inside
`Bed.areaPlan`; there is no mulch plan of its own. Client and database
validation enforce bounds, grid, non-overlap, unique IDs and bounded
snapshots. The layers are checked with their area (`validateMulchLayers` in
`domain/layout/mulchPlan.ts`): each layer bottom to top, a layer id twice in
the area refused as a layer to choose again, then one an earlier area holds.
An area with mulch outside the bed is refused as an area outside the bed.
The canvas, the estimates, the summaries and the work read
the areas that have layers (`mulchedAreas(plan)`), and the estimate names
each with the catalogue's label. See [Unified areas](areas.md) for the full
model.

`npm test` checks the real migrations in isolated PostgreSQL, reader/admin/anonymous
permissions, administrator revocation, duplicate names, revision conflicts and
protected metadata. Repository tests check Supabase requests and errors. React
DOM tests cover search, creation, editing, failed saves and refresh after access
changes. Plan tests cover shared atomic saves, stale writes, malformed snapshots,
grid/bounds, layer order, copies, clearance drawing commands, area attachments
and planting, autosave and invalid-field discard behaviour. They do not verify native device
layout or browser pixel rendering. Tests create no live catalogue records or users.

## Quantity estimates

The area editor shows the estimated amount for each layer. Bulk mulch uses
litres based on layer depth. Leave the depth field blank to use the catalogue
default, or enter a depth for that layer. Sheet mulch uses square metres.
Estimates use the full footprint of every layer, and the bed and garden
summaries total each material across the layout being viewed. A summary flags
bulk layers that still need a depth.

The draft saves each layer’s material snapshot and estimate settings. The
editor computes displayed quantities from those inputs and the current area
dimensions. Scheduling mulch work saves the reviewed instructions and the
layer change. Recording completion applies the change to Actual state.

Litres are displayed whole. Square metres are whole from 1 m²; a smaller
surface keeps two significant digits. Kilograms are whole from 10 kg, with
one decimal from 1 kg and two below. Totals are calculated before rounding.
Enter a bulk density or sheet weight on a layer to use your own material
data. The starter weights are approximate, and a material has the one of its
[look](#the-colour-of-an-area) in the catalogue, never one read from its name
(`defaultMulchWeightPerUnit` in `domain/layout/mulchEstimate.ts`): straw, hay,
leaves, grass clippings, bark and compost where the material is laid in bulk,
cardboard and fabric where it is laid as a sheet. A material whose look is
**Other** has a weight only once one is entered on the layer. As in the
drawing, what a material is comes first: compost by its role is weighed as
compost, and the cuttings of a green manure have no starter weight. Fabric is
weighed in the synthetic category alone, the other looks in the organic one.
Like the colour, the weight follows the look the catalogue gives the material
now (`useMaterialLooks`), since the copy a layer keeps of its material has no
look: until the catalogue has answered, and for a material that is no longer
in it, a layer has no starter weight.
Hay and straw use loose-material densities, leaves and grass clippings use
yard-waste estimates, and bark uses a softwood bark reference. Compost uses
the composter's reference of 4 kg/m² at 3 cm. Cardboard and landscape fabric use
representative sheet weights.
[University of Maryland Extension](https://extension.umd.edu/sites/extension.umd.edu/files/2021-04/Density%20of%20Bedding%20Table.pdf),
[Cornell Waste Management Institute](https://compost.css.cornell.edu/yardwastecomposting2.pdf),
[FAO bulk density table](https://www.fao.org/4/j4504E/j4504e08.htm),
[Corrugated board measurements](https://www.mdpi.com/1996-1944/16/2/597),
[Landscape fabric specifications](https://textilvpego.com/en/products/nets/weed-control-fabric).

Each material's estimate type and default depth are catalogue settings that
administrators can edit. Saved layers retain their settings.
Select **Use current catalogue settings** to adopt a different estimate type
or default depth for a saved layer; it shows only while the catalogue's
settings differ from the layer's, and keeps the measurements that still fit
how the material is estimated.

Use the bed or garden summary to review materials and estimated quantities
for the displayed arrangement.

## Mulch in the summaries

The bed summary, in the editor and in the garden, lists the types of mulch of the bed
(`areasByMulch`). A type that every area has is said once of the whole bed and names no area;
any other names its areas by their number. An area with several layers counts for each of its
types, and one with two layers of a type counts once. The order, depth and amount of each
layer are in the area's own settings. The garden summary lists each type once with its
quantity and the beds that have it (`bedsByMulch`): a bed whose every area has it by name only,
any other with the numbers of its areas, and **All the beds** when no bed is left out. The
living mulches, which have no quantity, stand together under **Living mulch**.

## Categories and living mulch

Materials belong to organic, synthetic or living categories, the only three
the database accepts. A new database has none: they arrive with the catalogue
import, like the materials. Every saved material has an organic or synthetic
category. Categories can be managed by
selecting **Mulch categories** on the catalogue page. Only catalogue administrators can manage either materials or
categories; all signed-in users can browse and use eligible materials.

Living materials are generated from the plant catalogue, with no Add/Edit/Remove controls here. They reference a crop and optionally its cultivar. A crop must have
**Can be used as living mulch** enabled, or the selected cultivar must explicitly
enable it. Cultivars otherwise inherit eligibility from their crop. Other material
categories cannot reference plants; cultivar references must belong to their crop.

Disabling plant eligibility prevents newly applying that material. Existing layers
and historical snapshots remain valid. The client filters unavailable materials,
and the database independently checks newly applied layers when a draft is saved.
A living layer is a material reference, without generated planting points or activities.

Two materials can carry a role that the app's own work uses: cutting a green
manure leaves the material with the role `green_manure_cuttings` on the bed,
and bed preparation counts the one with the role `compost` as organic cover.
The role comes with the catalogue import and is not editable in the app; see
[Products and preparation](catalogues.md#products-and-preparation).

## Living choices and material rows

Living choices use stable IDs based on crop/cultivar identity and are recomputed on catalogue load or refresh. Cultivar overrides take precedence over the crop flag; inherited eligibility is supported. The database validates the IDs of newly applied living layers against the current catalogue.

Material rows use the same compact layout and inline actions as Plants. Previous/Next browses the filtered material category; the catalogue's Back, **List of mulch materials**, restores search, scroll and focus. Unsaved edits retain Save/Discard/Stay protection, and saving keeps the current form open.

## Living-plant links

Each living entry has View plant, opening its crop or cultivar through the existing plant-detail navigation: the page shows in the Crops or the Cultivars section, as every plant page does (see [Linked browsing](catalogues.md#linked-browsing)). Normal plant-catalogue permissions and unsaved-change protection apply. Back, **List of mulch materials**, returns to the Mulch materials section, restores mulch search, scroll and focus and reloads flag-derived choices after editing. If the entry is no longer eligible, focus returns to search. Living materials have no Edit or Remove controls of their own here.
