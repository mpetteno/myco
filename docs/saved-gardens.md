# Saved gardens

## Garden identity and draft layouts

After signing in, create a garden with a name, width and length. Its sides are typed in metres or,
when **Unit** says so, in centimetres, and so are those of **Garden size**, which starts in metres
for a garden of 10 m or more; choosing the other unit converts what is typed. Beds are typed in
centimetres, and everything is kept in them.
Choose a supported region for regional guidance. An optional city gives the
location a display label. The new garden starts without beds. Use the garden picker to create or open
another garden, and **Garden settings** to manage the current garden's name,
location, sharing or deletion. Duplicate names are allowed. The title of the
browser's tab names the screen and the garden (`useTabTitle.ts`). The open garden is
in the browser's address (`/g/<garden>`), so a reload or a link opens it. The
plain address opens the garden the current tab had open last; when none is
remembered or it is no longer accessible, the most recently updated accessible
garden. An address naming a garden that was deleted or is not shared with the
person says so and offers their gardens. The address also names the page and
the open draft (`/g/<garden>/drafts/<draft>`); a draft that is closed or gone
opens the list of drafts with a line saying which. Opening another garden from
the picker adds a history entry: the browser's Back returns to the garden
before, once the open garden's draft is saved and its forms and any correction
in progress are asked about, and Forward goes on again. From the catalogue,
which cannot show those questions, such a Back shows the open garden again
first.

The `gardens` table holds the identity, owner, initial dimensions, version and
location. It stores no layout. The database makes the person who creates a
garden its owner; the app does not send it. The create form makes the garden's id and sends
the same id when Create is pressed again, so a retry after a lost answer opens
the garden already made instead of making a second one. Editable layouts are named drafts with their
own version and JSON document in `garden_drafts`. Draft size, beds and their
plans save as one document. Use [Actual state and Drafts](actual-state.md) for how
recorded states, seedbed and snapshots relate to those drafts. See
[Database](database.md) for the schema.

Bed geometry uses `id`, `name`, `xCm`, `yCm`, `widthCm` and `lengthCm`.
A bed's `areaPlan` holds its [unified areas](areas.md), which carry the crop
and mulch attributes. Client and PostgreSQL validation enforce grid, bounds,
unique IDs and overlap rules.

## Autosave and access

Valid editor changes save automatically. Pointer previews remain local until a
gesture ends. Writes are serialized and pending snapshots can coalesce to the
newest layout. Expected versions protect against another session overwriting
a newer save. The editor keeps local changes after failures. A failed save
offers **Retry save**, or **Discard changes and reload gardens**, which drops
the waiting changes and reloads the gardens, for a save refused for good; if
the garden itself is gone, the screen says so and offers those still available. A save that met a newer version offers **Reload the saved
garden**, and says that the unsaved changes are lost with it; until then the editor accepts no change (fields, area and bed actions,
the drawing, Undo and Redo), while the camera still moves and beds still open
to read. Nor does it while a correction's review or reload runs. Resolve invalid fields and failed or pending saves before switching
gardens or signing out. Save revisions support concurrency.
Dated records are created through explicit recording.

Unsaved editor changes stay in memory. An unload warning can protect some
navigation, but termination or mobile suspension can still lose an unsaved
edit. The draft activity planner saves its rows, unscheduled work included,
with the draft in Supabase. See [work planning](activities.md#schedule-a-draft).
The [workflow guide](data-lifecycle.md) lists which other actions save to
Supabase and which stay in the current workspace or browser.

Row Level Security grants access to owners and added editors. Owners manage
membership through [sharing](sharing.md). Owner-only **Delete garden** waits for
pending saves and checks the garden revision using `delete_garden(uuid, bigint)`.
A stale revision requires reload. Deletion is permanent, for everyone who shares
the garden: it cascades to its sharing, drafts, planned and recorded work, notes
and photos, composters, seedbed, the care put aside and calendar links. Retired photos are collected separately.
A retry after a successful deletion is safe.

## Moving a garden

**Garden settings → Export garden** downloads the garden as one file,
`myco-garden-<name>-<day>.json`; its owner and its editors may. The open draft is
saved first. **Import a garden**, in the list of gardens and on the screen of a
person who has none, reads such a file, shows what it holds and which entries this
catalogue does not have, and after **Import garden** makes a new garden and opens
it. The person who imports it owns it, and no garden already there changes. Import
the same file twice and there are two gardens.

The file holds the garden's name, size and location, its drafts with their
unscheduled rows, records, activities, seedbed events, composter readings,
notes and the care put aside, with the photos of notes, of work and of its days, all with
their dates and in their order. It leaves out:

- the people the garden is shared with, and the calendar link;
- who made what. The drafts of the person who exported it become those of the
  person who imports it; another person's show **Unknown user**;
- the earlier versions of corrected records, and deleted records, except one
  whose completed activity still shows its words;
- a photo whose file is gone from storage, which the export counts. A lost
  connection stops the export instead, so no file lacks a photo by accident.

The file is not encrypted: keep it as you would the garden's notes and photos.
The file names its format, which is 2, and Myco reads the files of that format
only: a file with a later number is refused as coming from a newer version of
Myco, any other as damaged. Format 1 wrote the numbers of the areas inside the
titles and the instructions of the work. Format 2 has their mark there and the
numbers beside them, `area_numbers` on each activity and record
([Area numbers](areas.md#area-numbers)), so a file of format 1 is refused:
export the garden again.

`src/domain/gardens/gardenTransfer.ts` describes the format and checks a chosen
file; `useGardenExport.ts` and `useGardenImport.ts` in
`src/features/gardens/hooks` run the two. `export_garden` answers the rows. An import first uploads each photo under the id of the garden to
come (`stage_import_photo`), then `import_garden` writes everything in one
transaction, or nothing. Every row gets a new id, worked out from the new garden's
id and the old one, so a copy can stand beside its original, and an import sent
again after a lost answer opens the garden it already made. A photo keeps its own
id, under the new garden's path.

The file is untrusted. The tables' checks stay on, `import_garden` checks what
they do not, and a file that fails any of them is refused as a whole, as damaged
or changed. So is one with work dated after today. Entries the catalogue does not
have are no reason to refuse it: layouts keep their own copy of each crop. The
region must have a planting calendar here. A file may have 200 MB, and an export
or an import 60 seconds: a garden past either says it is too large.

A change to what the file holds, a new column of a garden's table included, needs
a new format number, and the import then says which numbers it still reads. Two
tests stop a change that forgets it: every column is either in the file or left
out by name, and `garden-file-2.json`, a whole garden as format 2 wrote it, must
still import.

## Composters

Composters are part of the garden's layout, beside its beds. They can extend
outside the garden rectangle when they fit without overlaps. In a draft, use
**Add composter** on the garden map, choose a cube or cylinder and enter its
dimensions. Drag a composter to move it; select it to change or remove it. Undo
takes each step back, and nothing of this is recorded.

**Plan draft** lists one work for each composter the draft adds, changes, moves
or removes, such as **Move composter · Rear bin**, with what to do and the sizes
to build. It is scheduled, or recorded on the day it was done, as any other work
([Activities](activities.md)), and appears under the kind **Composter**. A
composter that cannot change on its own, because it trades places with a bed or
with another composter, becomes one **Layout** work for the whole garden.
`src/domain/activities/composterWork.ts` words the work, and
`private.composter_changes` works out what changed. Recording a whole draft
without scheduling records its composters too; recording one bed leaves them as
they are, and is refused if the bed would cover one. A correction of a record of
the whole garden can change its composters.

**Actual state** shows the composters without editing them. Select one on the map,
or open it from phone **Recap**, to see its capacity and fill history. Choose a
new fill level in 20 percentage-point steps and use **Save fill level**. Before
the first reading the level shows **No reading yet**, so a first reading can be
0%. Fill readings are separate dated observations written through
`record_garden_composter_reading`; a page left open past midnight reloads first.

## Garden Notes

Garden Notes are a garden-scoped notebook stored in `garden_notes`. A note is
about the garden, a bed, an area, a composter, the seedbed or one of its
recorded crop groups. Note photos are stored in the private
`garden-note-images` bucket. Owners
and current editors can add, edit, and remove notes from Actual State. Notes
keep their observation dates and saved labels when their targets disappear
from the current layout. The browser resizes new photos to a maximum of
1,600 pixels on their longest edge and encodes them as WebP. A browser that cannot write
WebP (Safari) makes a JPEG, or a PNG for a picture that is see-through
somewhere. A saved photo is downloaded once and kept while the app is open.

Open **Notes** in Actual state or on the phone tab bar. **Add note** and
contextual note actions can prefill the garden, bed, area, composter, seedbed
or crop group. Enter the observation date, choose an optional category, write
the note and optionally take or choose a photo. Use **Edit note** or
**Delete note** on the saved note. Use the notebook filters to find observations even after an item
was removed. The notebook shows 20 notes at a time, with **Load more** for older ones. A note saved,
edited or deleted shows in every open list of the garden's notes, on the phone's Notes tab too, and
a list read again keeps as many notes as it showed.

The browser stages uploads with `stage_note_photo` before attaching them to a
saved note. A note sent again after a lost answer, with the same words and
photo, even from a new form, is the same request: the database answers it
with what it wrote, and the photo keeps its path. Access ends when the note no longer refers to the image. Unattached and retired uploads are
collected asynchronously. The same [cleanup job](deployment.md#photo-cleanup)
also handles photos in the separate catalogue bucket.
