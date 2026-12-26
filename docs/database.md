# Database

The schema is defined by the files in [`db/migrations/`](../db/migrations/),
applied in the order they depend on each other. This guide is the map: what each schema and table
is for, which functions the app calls, how layouts are stored and the rules new
changes follow. For running migrations and rebuilding a database, see
[deployment](deployment.md).

## Schemas and privileges

| Schema | Holds | Who can reach it |
| --- | --- | --- |
| `public` | Tables, two views and the functions the app calls | The API. This is everything PostgREST exposes. |
| `private` | Validators, helpers and trigger functions, and what each crop's last save answered | Not exposed by the API. |
| `myco_meta` | Migration history and environment settings | The migration runner only. |

The first migration revokes the default privileges Supabase grants, so a new
table or function is closed until a migration grants it. The rules:

- Nothing is granted to `anon`. Every read and write needs a signed-in user.
- Every table in `public` has row level security. Users read through policies.
- Users write through `security definer` functions in `public`, which check
  access themselves. The exceptions are creating a garden and editing catalogue
  tables, which use column grants and policies.
- A function in `private` is granted to `authenticated` only when it runs under
  the caller's rights: in a policy (`is_catalogue_admin`, `my_garden_ids`,
  `can_upload_note_photo`, `can_upload_catalogue_photo`,
  `can_upload_import_photo`), or in the check of a
  shared column type (`max_safe_integer`, `valid_name`, `valid_title`,
  `valid_notes`; see [Limits](#limits)).
- A function in `private` runs with raised rights (`security definer`) only
  where the caller's own rights would not reach: under a policy, at commit (the
  seed-mixture check), in a trigger on a catalogue table administrators
  write directly, or in the trigger that retires a garden's photo, which also
  fires when Supabase Auth deletes an account. Every other helper runs inside a public function that already
  has them. `database-surface.test.mjs` names the ones that do.
- Every function on a garden's content starts with `private.garden_for` (the
  caller may open the garden) or, to write, `private.lock_garden`, which also
  locks the garden row `for no key update` so writes to one garden run one after
  another. A review only reads and takes no lock. Two read otherwise: the list
  of draft creators reads through `private.my_garden_ids()` as a policy does,
  and the calendar feed, read by the service role, is found by its feed id. The
  functions on the garden itself check its owner instead: renaming and moving it
  go through `private.lock_own_garden`, and deleting, sharing and listing
  members compare the owner themselves. `leave_garden` locks the row without the
  access check, so leaving a garden one has already left is a success. An
  import has no garden to check yet: `stage_import_photo` and `import_garden`
  refuse an id that is already another person's garden.
- Every garden table but `garden_members`, where a person reads their own
  rows, is read through one list, `private.my_garden_ids()`: the
  gardens the caller owns or is a member of. A policy reads it as
  `garden_id = any (array(select private.my_garden_ids()))`, which the primary
  key serves.
- Every function pins an empty `search_path` and names schemas explicitly.

[`tests/architecture/database-surface.test.mjs`](../tests/architecture/database-surface.test.mjs)
enforces the rules on privileges, and also that every function in `public` is called by a
repository or an Edge Function. A helper belongs in `private`.

## Names

- Tables a garden owns start with `garden_`.
- Functions the app calls are `verb_noun` with `p_` parameters:
  `save_garden_draft(p_garden_id, …)`.
- An **activity** is planned or completed work. A **record** is the state of the
  garden on a date. A **scene** is the whole garden document a record holds.
- A crop reference is always named `crop_id` (with a prefix or suffix when
  a table has two: `crop_a_id`, `current_crop_id`).

## Migration files

| File | Contents |
| --- | --- |
| `…0001_foundation` | Schemas, closed default privileges, settings, request hashing, shared limits |
| `…0002_photos` | `photo_uploads` and the staging, attaching and cleanup of photos |
| `…0003_catalogue` | Catalogue tables, translations, triggers, access and photos |
| `…0004_catalogue_editing` | Removing entries and saving those that span several rows |
| `…0005_catalogue_transfer` | Catalogue export and import |
| `…0006_gardens` | Gardens, members, sharing |
| `…0007_layout_document` | The checks of the layout JSON |
| `…0008_layout_changes` | Reading a scene, and the change model |
| `…0009_garden_tables` | Every table of a garden's drafts, records, activities, seedbed, notes and calendar feed |
| `…0010_drafts` | Named drafts |
| `…0011_records` | Dated records, corrections, plant outcomes, composter fill levels |
| `…0012_activities` | Draft review, scheduling, revising and unplanning activities, planner rows |
| `…0013_seedbed` | Seedbed events and balance |
| `…0014_completion` | Completing and directly recording activities |
| `…0015_notes` | Notes and their photos |
| `…0016_calendar_sync` | Calendar subscriptions and the feed |
| `…0017_garden_transfer` | Garden export and import, and the checks of an imported row |
| `…0018_bed_names` | A new name for a recorded bed, everywhere it is written |
| `…0019_work_photos` | The photos of work done, added or taken away after the work was recorded |

Nothing refers to an object defined later: a file uses only what an earlier
file, or an earlier part of the same file, defines.

## Tables

### Gardens

| Table | Purpose |
| --- | --- |
| `gardens` | Name, owner, location and the size a garden starts with. The layout is not stored here. The owner defaults to the person creating the garden. `location` is JSON: `displayName`, `countryCode` (`IT`), a `regionCode` that a planting calendar covers (`calendar_coverage`) and an optional `city`; any other is refused with `23514`. |
| `garden_members` | Editors the owner shared the garden with. |

### Planning and history

A garden moves through three kinds of rows. A **draft** is an editable plan. An
**activity** is one piece of work scheduled from a draft, with the changes it
will make frozen at scheduling time. A **record** is what the garden looked
like after work was done on a date.

| Table | Purpose |
| --- | --- |
| `garden_drafts` | Named, versioned plans. `document` is the layout JSON. |
| `garden_draft_activities` | The planner's rows of a draft that are not scheduled yet: one versioned list per draft, which every member sees and edits. |
| `garden_activities` | Planned, completed and cancelled work. `activity_changes` holds the frozen changes; `planned_snapshot` the draft they came from. |
| `garden_activity_receipts` | One row per request that schedules work or records it directly, so a retry returns the same activities. |
| `garden_records` | Dated states. `scene` is the whole garden after the record; `kind` is `layout` (whole garden) or `bed`. |
| `garden_record_revisions` | The previous version of a record that was corrected or deleted: a write-only log with no read rule or grant, for a restore by hand. Its copies go with their record. A bed's new name leaves none. |
| `garden_seedbed_events` | Sowings, transplants, losses and discards that move the seedbed balance. |
| `garden_composter_readings` | Fill levels recorded for a composter. |
| `garden_notes` | Dated notes on the garden, a bed, an area, a composter, the seedbed or one of its crops. |
| `garden_work_photos` | The photos of work done, in their order: of a completed activity, or of a record no activity stands for. Up to three each; see [Photos](activities.md#photos). |
| `garden_note_deletions` | The id and garden of each deleted note and nothing else, so a late retry of its create or edit answers that it is gone. Written only by `delete_garden_note`, with no read rule or grant. |
| `garden_calendar_subscriptions` | The owner's calendar feed settings for a garden. |
| view `garden_record_summaries` | Records without their scene, each with the draft it was made from, for lists and the calendar. |

One link on `garden_activities` is a real column so it can be indexed and
enforced: `green_manure_sowing_id` ties a cut to the sowing it ends. A unique
index over the planned and completed cuts enforces one cut per sowing; a plain
one serves the foreign key, which also clears cancelled cuts.

Every foreign key that deletes or clears garden rows has an index whose leading
columns are the key's, so deleting a garden, a draft or a sowing does not scan
whole tables; a test in `database-surface.test.mjs` checks this. The foreign
keys to user accounts have none on purpose: they act only when an account is
deleted. They are the 12 columns that say who did something:
`garden_drafts.created_by` and `.last_request_actor`,
`garden_draft_activities.last_request_actor`, `garden_records.actor_id`
and `.last_request_actor`, `garden_record_revisions.corrected_by`,
`garden_composter_readings.actor_id`, `garden_activities.last_request_actor`,
`garden_activity_receipts.actor_id`, `garden_notes.author_id` and
`.last_request_actor`, and `garden_calendar_subscriptions.owner_id`. The owner
of a garden and a member's account are indexed, for the garden list.

### Catalogue

| Table | Purpose |
| --- | --- |
| `plant_families`, `crops`, `plant_cultivars` | Families, crops and cultivars with spacing defaults. `crops.formats` and `plant_cultivars.formats` list the [formats](catalogues.md#formats) each comes in (`private.valid_formats`). |
| `plant_guidance`, `plant_depths` | Care and sowing depth, per crop or cultivar. |
| `companion_rules`, `rotation_rules` | Relationships between families, crops and cultivars. |
| `calendar_profiles`, `calendar_coverage`, `plant_calendar_entries`, `calendar_windows` | Growing calendars and the regions each one covers. |
| `seed_mixtures`, `seed_mixture_components` | Seed mixes for broadcast sowing. |
| `mulch_categories`, `mulch_types` | Mulch materials. `mulch_types.role` marks the materials the app knows: `green_manure_cuttings`, which it places itself, and `compost`, which bed preparation counts as organic cover. |
| `product_categories`, `products`, `preparation_rates` | Products and default application rates. |
| `catalogue_translations` | Translated text for any catalogue entry, keyed by `(entity, entry_id, locale)`. `entity` is the entry's table name. |
| `catalogue_administrators` | Users who may edit the catalogue. |
| view `catalogue_translation_entries` | Every translatable entry with its source text. |

Migrations leave the catalogue empty. Content comes from an import or from
administrators; see [catalogue transfer](deployment.md#catalogue-transfer).

Administrators insert a new entry of a form under the id the form chose for
it, and change everything but the id once the row exists. A second insert of
that id is refused as a duplicate (`23505`), and the app then updates the row
of that id while it is at version 1 with what this save sends: a save sent
again after a lost answer, changed or not, writes over the entry the first one
wrote. A row of that id at a later version was changed since, and the save is
a conflict; with no row of that id the duplicate was another entry's name.
`save_seed_mixture` takes the new mixture's id too and does the same: a second
call with no version updates the mixture a first call wrote while it is at
version 1, and refuses it as changed (`40001`) after.
`save_crop` answers the versions of the crop, the cultivar and each row it wrote. It
keeps the answer to the last save of each crop and cultivar in `private.crop_saves`
for a day or more, so the same request sent again gets the same answer and writes
nothing twice (see [Safe retries and conflicts](#safe-retries-and-conflicts)).

### Photos

`photo_uploads` tracks every uploaded photo, for notes, work done and the catalogue. A
photo is staged before upload (`stage_note_photo` for any photo of a garden),
attached when the note, work or entry is saved, and
retired when it is replaced or its owner is deleted. The `cleanup-photos` Edge
Function removes staged photos that were never attached within a day (an
upload after that is refused, `P4631`) and retired ones, and
the row goes with the file. A photo waits for cleanup exactly when it is not
attached.

The photos of a garden being imported are staged before the garden exists, under
its future id (`stage_import_photo`). Only the person who staged one may upload it
and make the garden of that id with it.

## Functions the app calls

Every one a signed-in person can call checks that they may act on the garden
or the catalogue, except `catalogue_import_enabled`, which only reads a
switch. The three of the service role are granted to it alone.

| Area | Functions |
| --- | --- |
| Gardens | `save_garden_name`, `save_garden_location`, `delete_garden`, `share_garden`, `unshare_garden`, `leave_garden`, `list_garden_members` |
| Garden transfer | `export_garden`, `stage_import_photo`, `import_garden` ([Moving a garden](saved-gardens.md#moving-a-garden)) |
| Drafts | `save_garden_draft`, `delete_garden_draft`, `set_garden_draft_closed`, `list_garden_draft_creators` |
| Planning | `review_garden_draft`, `save_garden_draft_activities`, `schedule_garden_activities`, `revise_garden_activity`, `revise_garden_transplant`, `unplan_garden_activity` |
| Completing | `complete_garden_activity`, `record_garden_activity` (schedule and complete in one step) |
| Records | `record_garden_draft`, `save_garden_record`, `delete_garden_record`, `rename_garden_bed` ([Rename a bed](actual-state.md#rename-a-bed)), `record_garden_plant_outcome`, `record_garden_composter_reading`, `record_garden_seedbed_adjustment`, `save_garden_work_photos` |
| Notes | `save_garden_note`, `delete_garden_note`, `stage_note_photo` |
| Calendar feed | `load_garden_calendar_subscription`, `save_garden_calendar_subscription`, `reset_garden_calendar_subscription`, `delete_garden_calendar_subscription`, `read_garden_calendar_feed` (service role) |
| Catalogue | `save_crop`, `save_seed_mixture`, `save_catalogue_translations`, `delete_cultivar`, `delete_crop`, `delete_plant_family`, `delete_seed_mixture`, `delete_mulch_type`, `delete_mulch_category`, `delete_product_category`, `stage_catalogue_photo` |
| Catalogue transfer | `export_catalogue`, `import_catalogue`, `catalogue_import_enabled` |
| Photo cleanup | `claim_expired_photos`, `finish_photo_cleanup` (service role) |

`complete_garden_activity` completes every kind of activity. `p_actual` carries
what was actually done: seedbed counts for sowing and transplant activities, and
nothing otherwise. It and `record_garden_activity` answer `{ activity, record }`:
the record the work made, or null when nothing in the garden changed.
`review_garden_draft` says in `recorded` whether its draft version is already
recorded.

`save_garden_draft_activities` saves the planner's list of a draft whole, for
the draft's current version, while the draft is open and that version is not
recorded as a whole (P4514); recording the whole draft empties the list. The
table checks the rows with the schedule's types and field limits, at most 500
rows and 5 MB, and answers 23514; a row's date and title may still be empty.
The planner reads the list with the draft's review when it opens and saves it
whole at the list's version: another tab or member's save since answers
40001, and so does a draft saved elsewhere since, as `private.draft_scene`
refuses it. The planner answers both with **Reload plan**.

`schedule_garden_activities` schedules all the rows of a request or none. The
error of a refused row carries its place in the request as its detail
(`activity 2`), which the planner turns into the activity's name.

### Safe retries and conflicts

Writes that the app may send twice carry a request id. The row keeps the id, the
member who sent it and a hash of the request (a request that schedules work or
records it directly keeps them in its receipt), and `private.replayed` applies one rule to every such write: the
same id from the same member with the same content returns the first result,
and the same id with other content, or from another member, is refused with
`22023`. Writes to an existing row also carry the version the user saw; a stale
version fails with `40001` and the app asks the user to review. A late retry,
after someone else changed the row, gets `40001` the same way, because the row
remembers only its last request. Writes made on top of the garden as
recorded (a plant outcome, a fill reading, and scheduling or
recording work from a draft) name the record the user saw, and
`private.seen_record` refuses them with `40001` when the latest record up to
today is another one or has a newer version. A garden with no record yet is
seen at the garden's own version. "Today" is worked out by `private.today_in`
from the browser's time zone, which each of these requests sends; a zone further
than 14 hours from UTC, as no real one is, is refused with `22023`.

Every stored time, and "today" itself, comes from `now()`, the time the
transaction started, so all the rows one request writes carry the same time.

## Layout documents

Drafts and records store the garden as one JSON document:

```
{ name, dimensions: { widthCm, lengthCm },
  beds: [{ id, name, xCm, yCm, widthCm, lengthCm,
           areaPlan: { version: 6, respectAreaSpacing: false, areas: [...] } }],
  composters: [...],
  seedbed: {...} }            // drafts only
```

An area is `rows`, `broadcast` or `unplanted`, and carries its own mulch layers.
Crops, mixtures and mulch materials are saved as snapshots of the catalogue entry, so later catalogue edits do not rewrite
history. A crop's snapshot also holds the format chosen for the area, when one was. [Unified areas](areas.md) and [mixed crop planting](mixed-crop-planting.md)
describe the fields.

The database accepts only `areaPlan` version 6. `private.valid_scene` and
`private.valid_area_plans` check a document. They refuse every plan the app
refuses: `plan-corpus.test.mjs` runs a corpus of plans through both and records
no disagreement. That includes a mulch layer's weight, and a rows area's planted
positions, each a unique `row:crop:column` whose crop is one of its pattern's.

A trigger on each table that stores a document (a draft's `document`, a
record's `scene`, an activity's `planned_snapshot`) calls them when that column
is written, so no write can store an invalid one, and answers 23514. Other
changes to the row, such as closing a draft, revising an activity or deleting a
record, do not check it again, so a stricter check later does not lock older
rows. The record trigger also keeps the bed's name in `bed_name`, which
`garden_record_summaries` lists without reading the scene.

A draft becomes history through **changes**. `private.scene_changes` compares
two scenes and returns a list of changes, each with a facet (`garden`, `bed`,
`composter`, `area`, `prepare-area`, `crop`, `mulch`, `transplant-positions`,
`green-manure-cut`). Scheduling freezes the changes an
activity will make; completing it applies them to the latest record with
`private.apply_changes` and stores the result as a new record.

## Error codes

Functions raise standard codes for common cases and `P45xx`/`P46xx` for cases
the app explains with a specific message.

| Code | Kind | Meaning |
| --- | --- | --- |
| `42501` | denied | Not yours: not signed in, not a member, not the owner or not an administrator, or an id that belongs to another garden |
| `40001` | conflict | The row changed since the user loaded it |
| `P0002` | gone | No such row in this garden, or a catalogue entry someone removed. Deleting a row that is gone succeeds quietly instead |
| `22023`, `23514` | invalid | Invalid input or document, or a request id used for another request |
| `22003`, `22001`, `22P02`, `22007`, `22008`, `23502` | invalid | A number out of range, a text too long, a value in the wrong form, a date that is none, a value missing |
| `23505` | refused | A duplicate: a name the catalogue already has, or work already planned |
| `23503` | refused | Other rows still use this one, such as a catalogue entry in use, or it points to a row that is gone |
| `55000` | refused | The catalogue import is switched off in this environment |
| `57014` | refused | The statement ran past its time limit, as a catalogue import that is too large does |
| `P4501`, `P4502` | refused | Seedbed balance exceeded; seedbed quantities invalid (a bad title, note or request id is `22023`) |
| `P4503` | refused | A bed record conflicts with the recorded garden on that date |
| `P4510`–`P4513` | refused | An activity's changes no longer fit the recorded garden, a newer layout is recorded, or the work is already planned (also a sowing batch id already used, even by a cancelled sowing; the app gives a `23505` the same message) |
| `P4514` | refused | This draft version has already been recorded |
| `P4515`–`P4519` | refused | Green manure: sowing not recorded, cut still linked, no room for the cuttings layer, sowing or material unavailable, cut before sowing |
| `P4522` | refused | A date after today, in the time zone the request sends: every writer of a dated row checks it with `private.check_not_future`, and `import_garden` checks the dates of the whole file |
| `P4523`, `P4524` | refused | A draft is closed only with work recorded from it (a completed activity, or a record made from the draft) and none still planned; draft is closed |
| `P4525`, `P4526` | refused | Transplant positions or counts invalid; a transplant is already scheduled for that date |
| `P4630`, `P4631` | refused | Note target unavailable; photo upload expired |

The app names each code once, in `src/shared/supabase/errorCodes.ts`, and gives
each name its kind there. A failure without a code takes its kind from the
HTTP status its error carries, which the account, the files and the Edge
Functions give; with none it is offline. A database answer's error carries no
status, so one without a code (a gateway's 502 or 503) reads as offline too.
A code without a name is unknown. A repository builds the failure with `toDataError` from
`src/shared/errors/dataError.ts`, which words it from the operation's table
(`ErrorTexts`), by code, else by kind. When the error's detail names what is in
the way (`P4511` over a composter gives the bed and the composter as JSON), the
table's entry is a function of that detail.

Three kinds read the same on every screen, so no table words them: a lost
connection (`error.offline`), a change someone else made (`error.conflict`)
and an answer the app has no words for (`error.unknown`). A table holds only
what its operation says differently: who may do it ("Only the garden owner
can…"), what to check, or where to go back to. The few that differ on purpose:

- A garden's requests say `error.accessRemoved` when the person may no longer
  read or change the garden.
- Saving a draft or its plan says `error.offlineEditsKept`: the same lost
  connection, and that the edits are still on screen.
- A catalogue save that no row answers says `catalogue.saveConflict`: the
  entry changed, or the person may no longer edit it.
- Notes, fill levels and the calendar feed name what did not work ("Could
  not save the note") for a failure without other words: their tables start
  with `otherwise(key)`. The calendar feed also says its own words for a
  conflict, that the feed changed after it was loaded, because the sheet
  reads it again first.

`tests/repository/shared/error-codes.test.mjs` holds one table of what every
area says for each failure. When a migration
raises a new `P4xxx` code, add its name and a message for it:
`tests/architecture/error-codes.test.mjs` fails until both exist and the name has
a kind, and whenever a
code is written as a literal elsewhere in `src` or `supabase/functions`. An Edge
Function cannot import from `src`, so `calendar-sync` names the codes it answers
in its own `errorCodes.ts`, under the same names; the test checks that they
agree.

## Limits

The database refuses a value that is too long or too large, and the app checks
the same limit first, to explain it. The app declares each limit once:

| Limit | Declared in |
| --- | --- |
| Lengths shared by every record: names 100, titles 120, identifiers 128, notes 2000; the largest `integer` | `src/domain/fieldLimits.ts` |
| Areas in a bed, sowing density, plan format number | `src/domain/layout/areaPlan.ts` |
| Plants in a plan, rows in an area | `src/domain/layout/areaRows.ts` |
| Crops in a row pattern; mulch layers | `rowPattern.ts`, `mulchPlan.ts` in `src/domain/layout/` |
| Crops in a seed mixture; month windows of a calendar entry; scientific name; formats of a crop or a cultivar | `seedMixture.ts`, `calendarMonths.ts`, `catalogue.ts`, `formats.ts` in `src/domain/catalogue/` |
| Checklist items, their text, the recap | `src/domain/activities/activityWork.ts` |
| Seeds and text in the seedbed | `src/domain/seedbed/seedbed.ts` |
| The weight of a harvest | `src/domain/records/plantOutcomes.ts` |
| The code of a calendar profile | `src/domain/catalogue/referenceTables.ts` |
| Note text and the name of what a note is about | `src/domain/notes/notes.ts` |
| A garden's place: its full name 1,000 (`MAX_PLACE_LENGTH`), a city 100 (`MAX_NAME_LENGTH`) | `src/domain/fieldLimits.ts` |

The migrations write the shared lengths and numbers once too, in
`0001_foundation`: `private.valid_name`, `valid_title`, `valid_id`,
`valid_notes`, `max_safe_integer` and `max_integer`, and the column types made
from them, `private.name_text`, `title_text`, `notes_text` and `measure_cm`. A
column's check runs with the rights of whoever writes the row, so the helpers
these types call are granted to signed-in users. Checks of values that may be
empty, or that measure text before trimming, keep their number.

A screen takes the limit from there, for a field's `maxLength` as much as for a
check. When a migration changes a limit, change the constant with it:
`tests/database/layout-document/limits.test.mjs` and the `app-rules.test.mjs`
of each area build a value at each limit and one past it from the app's
constant, and fail unless the app and the database both accept the first and
refuse the second.

## Changing the schema

1. Add a migration with `npm run db:new <name>`. The baseline files may be
   edited in place only until the new production applies them; after that
   they are frozen, so never edit an applied file. See
   [Migrations](deployment.md#migrations).
2. Put new helpers in `private`. Add a function to `public` only when the app
   calls it, and grant it explicitly.
3. Give every new table row level security and a read policy in the same file.
4. Use only the part of Supabase listed in
   [`tests/support/supabase-stand-in.sql`](../tests/support/supabase-stand-in.sql).
   The database tests run on that stand-in, so anything more fails them,
   except inside a PL/pgSQL function that no test calls. See
   [Moving off Supabase](architecture.md#moving-off-supabase).
5. Add or update tests in `tests/database/`, in the folder of the area the
   change belongs to; each is named after a migration. Database tests build their database with
   [`tests/support/database.mjs`](../tests/support/database.mjs), which applies
   the Supabase stand-in and every migration.
