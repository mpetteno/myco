# Myco

A garden layout app built with Vite, React, TypeScript, react-konva and Tailwind CSS.

## Development

Use Node.js 26, or another supported release compatible with the development
tools (Node 22.22.2+ or 24.15+).

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. The development server also accepts connections
on the local network for testing on a phone.

```sh
npm run build      # Check TypeScript and build to dist/
npm run typecheck  # Check TypeScript only
npm test           # Run isolated auth, storage and PostgreSQL access-rule tests
npm run preview    # Serve the production build locally
```

## Structure

- `src/app`: application entry and global Tailwind import.
- `src/features/auth`: email/password accounts, session handling and account panel.
- `src/features/gardens`: saved gardens, picker, creation, naming and autosaving.
- `src/features/sharing`: owner-managed access by existing users' email addresses.
- `src/features/catalogue`: app-wide plant families, plant types, spacing recommendations and companion guidance.
- `src/features/mulch-catalogue`: app-wide mulch materials, administrator forms and storage.
- `src/features/mulch`: bed mulch rectangles, ordered layers, catalogue snapshots and plant clearances.
- `src/features/history`: dated garden snapshots, inspection and corrections.
- `src/features/work-calendar`: shared calendar grid, task metadata and work instructions.
- `src/features/garden-timeline`: separate Garden inspection and Drafts editing pages, one calendar, frozen plans and explicit completion.
- `src/features/activities`: planned work and completed bed checkpoints.
- `src/features/area-editor`: planting, mulch and area canvas.
- `src/features/plan-camera`: shared garden/bed zoom, focus and pan controls.
- `src/features/planting`: per-bed planting areas, row previews, capacity and plan-specific overrides.
- `src/features/bed-editor`: dedicated bed screen, responsive controls and draft navigation.
- `src/features/suggestions`: automatic seasonal, spatial-history, rotation, companion and care advice. See [suggestions](docs/suggestions.md).
- `src/features/garden`: garden screen, dimensions, grid and layout state.
- `src/features/beds`: bed forms, drawing and placement rules.
- `src/shared/ui`: small reusable buttons, fields and modal sheets.
- `src/shared/hooks`: browser sizing and theme hooks.
- `src/shared/supabase`: shared Supabase client configuration.
- `supabase/migrations`: versioned SQL schema and access rules.

Sign in with email and password, or choose **Create an account**. If Supabase
requires email confirmation, check your inbox before signing in. **Account** in
the top bar shows the current email and provides sign-out for this device.
See [authentication setup](docs/authentication.md) for project configuration.
Apply the [garden migrations](docs/saved-gardens.md) before using the editor.

Once signed in, choose **Create a garden**, enter its name, width and length,
then select **Create garden**. Tap the garden name in the top bar to switch
gardens or create another one. Use **Garden settings → Rename garden** to rename it.
Use **Garden settings → Garden size** to change dimensions. Dimensions must be at
least 5 cm and round to the nearest 5 cm when applied. You can update them with
the same form, which opens with the current dimensions and closes after a successful save.
The empty green garden shows a repeating 5 cm grid and fits entirely into the
drawing area, preserving its proportions. The view automatically chooses between
0° and 90° to use the largest possible scale for the available screen space.

Use **Add bed** to open the form for a rectangular bed with a name, width and length.
Bed dimensions must be at least 5 cm and snap to the nearest 5 cm. New beds occupy
the first free space on the grid, scanning from the top left without overlapping.
If no space fits, the form asks for smaller dimensions or a larger garden.
Select a bed in the drawing and choose
**Edit bed** to open its dedicated editing and planning screen. Its **Settings**
controls edit the name and dimensions, and **Back to garden** returns to the layout.
Editing sizes in the form keeps its
top-left corner fixed and rejects overlap or overflow. Shrinking the garden is
also rejected if it would put a bed outside the boundary.

Drag a bed with the mouse or a finger to move it. Its position snaps to the 5 cm
grid throughout the drag and is clamped to the garden boundary. If a position
would overlap another bed, it stays at the last valid position. Dropping the bed
updates the layout state. Dragging beds and resize handles edits the layout.
The garden does not scroll; the whole layout stays visible above the toolbar.

Selected beds show live visual positioning guides, including while moving or
resizing. Each side shows the gap to its nearest facing bed or, when there is
none, the garden border. Blue measurements indicate border gaps and amber ones
indicate bed gaps; all distances are in centimetres. Beds that only face each
other diagonally are not treated as side gaps. Dashed purple lines show exact
edge-to-edge or centre-to-centre alignment with another bed or the garden.
Guides are visual only and do not add any attraction or snapping beyond the
existing 5 cm grid. Settings → Position in garden also supports numeric positions.
Area editors offer Position & size for keyboard and precise input.

Select a bed, then choose **Resize bed** in the toolbar to show its eight resize handles. This replaces the Beds list button. New beds start in Resize mode. Choose **Done resizing** to hide handles; selecting a different bed also exits Resize mode. **Edit bed** remains available while resizing. Drag an edge
handle to change one dimension, or a corner handle to change both. The opposite
edge or corner stays fixed. Resizing snaps to 5 cm, stops at the garden boundary,
and keeps a minimum width and length of 5 cm. Overlapping attempts keep the last
valid size. Areas inside the bed scale with it on the 5 cm grid, retaining shared
edges, crop snapshots, row counts, density and mulch layers. Shrinking stops when
an area cannot fit its plants' minimum clearances and chosen rows. Bed settings
use the same resizing rules. One save and Undo step include the bed and its areas.
Handles have enlarged touch
targets, and dropping a handle saves its size. Focus the garden drawing and use
arrow keys to select beds, Enter to edit, and Escape to deselect.
Each bed's name follows its longer side: horizontal
for wide or square beds, vertical for tall beds. A size badge after the name shows
width × length in centimetres and updates live during resizing. Labels keep a
readable screen size and are not clipped to small beds. Click or tap empty space
to clear the selection.

Select a bed and use **Ctrl/Cmd+C**, then **Ctrl/Cmd+V** to create an independent bed with the copied
dimensions in the first free space. Copies receive names such as “Herbs copy”
and “Herbs copy 2”, and the new bed is selected for editing. Repeated pastes use
the original copied snapshot, even if that bed is later edited.
If no space fits, paste reports the problem and keeps the copied bed available.
The shortcuts work outside text fields, without interfering with normal text
editing. **More → Bed actions** provides controls on all devices
to edit, copy, paste or delete the selected bed. Paste remains available after
deselecting a bed, provided a copy exists. This clipboard belongs to the app
and clears on reload.

Press **Delete** or **Backspace** outside text fields to remove the selected bed
and clear its selection. With no selected bed, these keys do nothing to the
garden. Input fields, text areas and editable text retain their normal typing
behaviour. A copied bed remains available to paste even after deleting its source.
Garden keyboard shortcuts are suspended while a modal panel or the bed editor is open.

The screen adapts to desktop and phone sizes and follows the device's light/dark
setting. The garden starts without beds.
The drawing uses the full screen width and the space between the compact Myco
top bar and the bottom toolbar, without a desktop width cap or an action-status
row. The garden initially is centred and uniformly
scaled to fit the entire drawing area, with a small margin for resize handles.
Its longer dimension follows the longer dimension of the available view: usually
horizontal on desktop and vertical on a portrait phone. Turning the screen
recalculates the view without changing garden measurements or bed positions.
Distance labels stay upright and bed labels follow their bed’s displayed longer
side. **Zoom in / Zoom out**, **Fit garden**, **Focus bed** and **Pan** use the same
controls as the bed editor. Wheel zoom follows the pointer; touch supports pinch
and two-finger pan, or one-finger pan with Pan enabled. Pan disables bed dragging
and resizing; Resize bed returns to editing. View changes do not save or enter
Undo history, and selection keeps the canvas size and camera stable.
Garden settings are available through **Garden settings → Garden size**.
Forms and help open only when requested. Selecting a bed keeps the canvas visible and does not open
its form automatically. Workspace panels appear as bottom sheets on phones and centered dialogs
on larger screens. Other app dialogs retain their existing presentation. They support Close, backdrop dismissal and Escape.
Bed editing uses a full screen with a drawing, top bar and bottom toolbar.
Its tools stay open beside the canvas on the right on desktop; phone controls
remain collapsible. Other actions use centered desktop dialogs and phone sheets.

The viewport includes safe-area padding for notches and home indicators. Panels
follow the visual viewport and scroll internally so inputs remain accessible
when the on-screen keyboard reduces the visible area. This is browser layout
support for future Capacitor packaging; no Capacitor project or native build is
configured yet. Native keyboard and safe-area behaviour still need verification
in the eventual Android/iOS shells.

All garden geometry uses centimetres; only the canvas rendering boundary uses
screen pixels to fit the garden to its container.

Supabase stores each user's gardens, including names, dimensions and beds.
Edits save automatically after form submissions and finished drags. Routine save status stays hidden; failures offer recovery.
Switching gardens and signing out wait for pending saves. Reloading opens the
most recently updated garden. Row Level Security restricts access to the owner
and added editors. Native Capacitor packaging remains an upcoming step.
See [saved gardens](docs/saved-gardens.md) for the schema, failure handling and tests.

Use **Garden settings → Share garden** to add an editor by their confirmed account email, view
editors or remove access. Everyone with access can edit the garden's name,
dimensions and beds; only its owner manages sharing. Shared gardens appear in
the recipient's garden picker, marked **Shared · Can edit**. The picker refreshes
when opened and offers **Refresh gardens**. Sharing sends no email and requires
an existing account. See [sharing](docs/sharing.md) for access and collaboration details.

Use **More → Plant catalogue** to browse and search families, plant types and
companion rules. Catalogue administrators can add and edit entries; garden
ownership and sharing do not grant catalogue administration. Plant types inherit
family spacing defaults where their own values are empty. Companion and caution
rules can connect two families, two plant types, or a family and a plant type.
The catalogue starts empty. See [catalogue setup](docs/catalogues.md) for database
roles and the agreed planning rules.

Use **More → Mulch catalogue** to browse and search mulch materials. Catalogue
administrators can add and edit organic and synthetic types with a name and optional notes. Starter materials are supplied by migration `202611240030_mulch_materials_and_depth_notes.sql`. Living choices come automatically from eligible crop/cultivar flags and are managed in Plants. See
[mulch](docs/mulch.md) for setup. In the bed editor, **Mulch** adds independent
rectangles with ordered layers. Choose materials, reorder layers or preview a
lower layer. Every layer leaves a 5 cm radius of bare soil around plant points.
Planting and mulch save automatically to the garden plan.

The workspace uses one header and a contextual bottom toolbar. The Actual state
calendar and Drafts history open beside the canvas on desktop and below it on phones. The bed editor retains its
desktop tools panel. **Actual state** is for read-only inspection. **Drafts** lets you choose
a named draft. The **Garden / Seedbed** selector keeps its selection across both pages.
**Actual state** opens on **Today**, showing the latest
completed state on or before today, or an explicit empty state if none exists.
Its calendar browses recorded states by date; select an activity to inspect a
frozen planned arrangement. Future plans never become actual state automatically.
Bed/area inspection, pan/zoom, mulch display and summaries do not save changes.

The draft picker provides New, Duplicate, Rename and Delete. **Plan draft** reviews
activities and freezes the saved arrangement when you schedule them. To change
which arrangement a pending activity applies, cancel it and schedule the revised
work. After implementing it, select the planned activity on **Actual state** and
**Record done**, reviewing the actual date and explicitly confirming completion.
The source draft remains available. **Correct record** opens Drafts in explicit
correction mode; Save/Cancel returns to inspection and changes only that record.

Switching between **Actual state** and **Drafts** and opening **History** preserve draft fields, selection and Undo/Redo. Changing
draft/garden or planning resolves pending fields first. Garden settings separately
manage the real garden's name, location, sharing and deletion. Routine loading,
saving and success messages are hidden; errors retain recovery controls.
See [Garden and Drafts](docs/history.md).

**Focus area** zooms within the bed
page; wheel/pinch zoom and **Pan** change only the view. **Fit bed** resets it.
**Advice** keeps Suggestions separate from editable settings. Selection, resize
controls and feedback keep the canvas stable. See [planning and area editing](docs/activities.md).

Use the garden’s **Summary** for total plants by type across all displayed beds
and the area occupied by their full rectangles in m². It follows historical
views as well as the current plan.

With no bed selected, the toolbar offers **Add bed**, **Summary** and
**More**. Garden More contains **Garden settings** and **Paste bed**. Selecting a
bed changes the toolbar to **Edit bed**, **Resize bed**, **Bed summary** and
**More**; bed More contains **Copy bed** and **Delete bed**. Click empty space or
press Escape in the drawing to return to garden actions.
The top-right **Menu** contains workspace destinations, **Help** and **Account**.
Sign-out waits for pending saves and protects incomplete planting and history drafts.

Select a bed and choose **Edit bed**. On desktop,
double-click a bed or planting/mulch area to open its editor. Add rectangular areas, assign one plant type to each,
and preview rows along the width or length. Move or resize areas with mouse or
touch. **Split selected area** divides its longer side. The planner shows total
and per-area plant/row counts, with catalogue spacing inherited from families.
Each area has its own row direction, initially along the bed's longest dimension.
New areas start with 2 rows. Choose a row count, or leave it empty to calculate
rows from spacing. Rows keep the chosen spacing and split the remaining space
between opposite borders. The plant type defines minimum border clearance
(default 15 cm); row gaps shrink only when needed to retain it. Live edge-to-row and centred row-to-row
measurements turn red below catalogue recommendations. The area name and size
sit above the drawing, and the 5 cm grid remains visible across planting areas.
Reset buttons beside row count and plant spacing restore two rows or the saved
catalogue plant distance independently. Change spacing or turn off cross-area
spacing checks to override guidance;
companion cautions remain advisory. Valid changes save automatically, with no
Apply plan button. Expanding an area shrinks touched neighbours horizontally
and vertically while preserving their row counts; resizing stops when a
neighbour no longer fits. Returning waits for pending saves; invalid fields
require correction or discarding. Planned plant points also
appear in the main drawing. See
[planting plans](docs/planting.md) for placement, persistence and limits.
**Summary** replaces the bed Plan menu with plant totals by type, per-area counts
and dimensions, surface sizes in m² and mulch totals. Planting settings and
catalogue access are under **Areas**.

See [deployment preparation](docs/deployment.md) for Supabase configuration and
the recommended Cloudflare Pages hosting settings.

Setup references: [Tailwind with Vite](https://tailwindcss.com/docs/installation/using-vite)
and [react-konva](https://konvajs.org/docs/react/index.html).
Dragging follows [Konva's drag and drop guidance](https://konvajs.org/docs/react/Drag_And_Drop.html).
Mobile layout uses [CSS environment variables](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/env)
and [native modal dialogs](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog).

Use the sun/moon button to switch the wood-and-mushroom light/dark palettes.
The preference stays on this device and updates both controls and the canvas.
See [appearance and palette values](docs/appearance.md) for review.

## Localization

Garden, bed and planting editor controls ship in English and Italian, selected
in **Menu → Account → Interface language**, with browser-language mode and English
fallback. The preference is saved per user in Supabase Auth and preserves open
drafts and Undo history. Suggestions also support Italian.
Catalogue names and guidance have English/Italian translations in Supabase.
Administrators edit them through the globe button beside translatable text fields;
there is no separate Translations section. Other screens still have
English fallback. See [localization](docs/localization.md) for coverage, editing
translations and saved-plan preservation.

Undo restores up to 20 recent local edits, including deleted beds, removed areas and cleared planting/mulch. Ctrl/Cmd+Z undoes; Ctrl/Cmd+Shift+Z or Ctrl+Y redoes. A new edit clears redo. Garden and bed editors keep separate edit histories, cleared when their editor unmounts or the app reloads. Clear area plan requires confirmation. Edit selected area opens the phone inspector over the canvas without moving the bed. See [UI/UX review and validation](docs/ui-ux-review.md).


Keyboard copy/paste uses Ctrl/Cmd+C and Ctrl/Cmd+V: a selected bed in the garden,
or a selected area in the bed editor. Area copies include planting,
seed-mixture snapshots and ordered mulch layers with fresh IDs. Copy areas
between beds in the same garden; paste uses free space without shrinking neighbours.
Undo/redo follows the active editor and autosaves through the normal queue without
recording completed history. Native text shortcuts are preserved, and dialogs,
read-only history and save conflicts block editor shortcuts.


The top-right **Menu** exposes **Gardens**, **Catalogue**, Help and Account.
Garden’s calendar combines planned activities and completed records.
Plans retain editable work recaps/checklists. Metadata and rescheduling preserve
the frozen snapshot; checking instructions and recording completion are separate
actions. Editing a planned arrangement requires creating another draft before
scheduling or recording the changed version. Legacy metadata-only tasks stay
visible and require an explicit saved-draft attachment before completion.
Migrations 040/041 are applied and verified on live Supabase (24 November 2026).
The former working layout is preserved as an ordinary named draft; existing
garden, task and history values remain unchanged. Seasonal reference information remains in Catalogue → Calendar.
See [planning and completion](docs/activities.md).
Catalogue browsing uses Plants and Mulch groups. Selecting a garden
bed replaces Summary with Edit bed in the same toolbar row, preserving canvas size.
Seasonal guidance supports monthly and annual views, crop and activity filters,
and a current-garden filter. Unsaved catalogue navigation offers Save and leave,
Discard and leave, or Stay. Apply migration `202611190029_calendar_cleanup.sql` for
calendar range normalization and redundant imported-note cleanup; see
[catalogue and calendar details](docs/catalogues.md).

Page headers use a fixed 72 px height, left-aligned 16 px titles,
and a reserved subtitle/status line. Dialog titles use the same typography,
are centered and wrap in a header at least 72 px tall. Equal space for Back and
Close keeps them centered with or without Back. Dialogs have no subtitle row or
theme toggle; Close stays on the right.
Popup content omits repeated headings and summary names. Creation uses the
title **Create garden**, and the app menu uses **Menu**.
A consistent 44 px chevron Back control
shows its destination through an accessible label and tooltip. Details use this
header action to return to their list; Catalogue visits return in
reverse order. Back retains the editor draft and existing unsaved-change checks.
On narrow screens, save status takes precedence over secondary measurements.
The garden workspace header contains contextual Back, a clickable draft name,
an inline Garden/Drafts switch on the garden page, active-editor Undo/Redo and the right-hand Menu.
Catalogue is available only from the top-right Menu, including before creating
a garden. Garden selection contains only garden picking and creation.
The garden workspace keeps theme selection in the header and Garden settings in the bottom garden actions.
Routine loading/saving/success messages stay hidden. Failures show retry/recovery
controls over the canvas.
These messages overlay the drawing without moving it or the garden selector.

Garden owners can use **More → Delete garden** after confirmation. It waits for
pending saves and permanently removes the garden, beds, history and sharing.
Apply `202611240032_delete_garden.sql` to enable the owner-only, revision-checked
operation; direct table deletion remains denied. See [saved gardens](docs/saved-gardens.md).


Catalogue family pages link to their crops; crop pages link to their cultivars.
Crop and cultivar pages also link back to their parents. Previous/Next follows
the filtered list that opened the entry, or the related child list, without
wrapping. Back to catalogue restores search, scroll and the originating action.
Unsaved changes use the existing Save/Discard/Stay dialog before navigation.
In planting controls, Filter by family narrows crop choices without changing
the current planting; choosing a crop then applies it through normal autosave.

**Area position & size** edits area bounds separately from **Plant clearances**.
Row areas support four per-edge minimums, in 5 cm steps at or above the saved
crop minimum. Actual gaps appear beside the controls and in Summary. Fixed rows
compress their gaps when necessary; automatic rows recalculate their count.
Overrides remain in cm through moves, resizes, copy/paste and Undo.
Apply `202611240033_area_minimum_clearances.sql` for matching database validation;
existing gardens and historical snapshots are not rewritten. See [areas](docs/areas.md).

Catalogue **Avoid after** includes the crop’s own family automatically, including
for cultivars. Explicit favourable rules are labelled as exceptions and retain
their precedence. Suggestions uses the same family fallback while keeping
rotation-interval warnings; an interval replaces duplicate automatic advice.
This calculated default adds no catalogue rows and needs no database migration.


Plant rows offers **Alternating rows** and **Alternating plants within rows**.
Choose crops/cultivars, their order and spacing, and the number of rows. Within-row
arrangements are Repeat (default), Shifted and Mirrored. Canvas counts,
measurements, resizing, splitting, Copy/Paste and Undo/Redo follow the complete
pattern. Use separate areas for spatial crop blocks; Row sections is removed
from new choices while saved section plans retain compatibility. **Area actions
→ Copy area / Paste area** also works on phones.

Migration `202611240036_mixed_crop_row_patterns.sql` is applied live. Migration
`202611240037_in_row_crop_patterns.sql` is also applied and verified live
(24 November 2026): 163 validation cases and 37 rolled-back fixture checks passed
for all three patterns, permissions and preservation. Existing data is preserved
and no fixtures remain. Refresh area references or reload to enable the new mode.
Environments without migration 037 keep within-row choices disabled. See the [mixed planting specification](docs/mixed-crop-planting.md).

In a mixed area's **Advice**, choose **Replace crop in** and then **Replace this
crop** on a suggestion. It changes only that entry's crop/cultivar snapshot,
keeping the chosen spacing, section lengths, other entries, positions and counts.
Candidates requiring a different layout are explained without an Apply action;
spacing recommendations remain advisory. Replacement uses normal autosave and
Undo/Redo. See [component suggestions](docs/suggestions.md).

Separate areas have independent rectangles, rows, clearances and mulch.
Within-row planting shares these settings and alternates individual crops along
each row. See [areas and saved sections](docs/areas.md#row-sections-and-separate-areas).

Crop/cultivar colours are shared across the whole garden, including single and
mixed planting in different beds. The palette expands beyond eight crops.
Distance guides between neighbouring row areas show both actual border gaps
plus any space between the areas: 15 cm + 25 cm displays 40 cm.

Row controls put **Rows run**, **Number of rows** and target row distance before
**Pattern** where applicable. All
patterns use smaller 5 px markers with natural crop colours. Internal area
separation lines appear in the garden overview and remain visible above mulch.
