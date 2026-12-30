# Plant catalogues

## Using the catalogue

Open **Menu → Catalogue** from the workspace, including before creating a
garden. This page groups plant references, seed mixtures, mulch materials and
products. **Calendar → Seasonal guidance** provides garden-specific browsing
of growing windows. Resolve an unsaved entry before leaving its form.
Opening the catalogue keeps the garden editor mounted and preserves its draft.

There is one catalogue for the whole app. All signed-in users may browse and
search its families and crops. Administrators may add and
edit entries. Garden ownership or editor access does not grant this role.
When the app cannot check the role, the catalogue can still be read: every
entry opens with **View**, the page says the administrator sections are hidden
and the catalogue can only be viewed, and **Try again** checks once more. The
seasonal guidance says the same over its calendar, without **Calendar settings**.
A **Refresh** meanwhile reads the catalogue and says only the check failed.
A fresh database starts with an empty catalogue: migrations add no entries.
Import a catalogue file ([Catalogue transfer](deployment.md#catalogue-transfer)),
the repository's `db/sample-catalogue.json` for one, or add entries as an
administrator. The first planting calendar is the exception: see
[Calendar and location](#calendar-and-location).

Saving a catalogue entry writes a shared reference to Supabase. The editor
uses loaded reference data to calculate new advice. Saved layouts and completed
records keep the crop, material and measurement snapshots captured with them.
Browsing or changing catalogue filters creates no garden record. See
[Advice](suggestions.md#what-is-calculated-and-what-is-saved) and
[catalogue translations](localization.md#frontend-display-and-saved-plans).

Families have a name, notes and optional default distances between plants in a
row and between rows. Crops belong to a family and may override either
distance independently. Empty crop distances inherit the corresponding
family default. If both are empty, that recommendation is unknown. Distances
are positive centimetres and may be fractional. Reference distances are retained
exactly; this does not change the garden's existing 5 cm drawing grid.

A family also has the tick **Note its green manure before its own crops**
(`plant_families.green_manure_note`, `GreenManureNoteField`), off until an
administrator turns it on. With it on, [Advice](suggestions.md#what-history-establishes)
adds a note to a crop that follows a green manure of its own family. The tick,
not the family's name, decides: the sample catalogue has it on for the
Brassicaceae alone. Crops and cultivars have no such tick.

Crops also define a **Border distance** in cm, initially 15 cm.
It must be at least 5 cm in steps of 5 cm and does not inherit from the family.
The planner places the outer rows and plants at this distance from the area's edges,
unless an area sets another, wider or narrower. Saved crop references capture the border distance, so
editing the catalogue does not rewrite saved plans or history.

Companion rules connect families, crops or cultivars. They can record a
companion suggestion or a caution, with optional explanatory notes. Notes of a single word, or
the very name of one of the two crops, are what the rule's source called the plant: advice
leaves them out (`explainsPair`). The same
pair applies in both directions, so reversed duplicates are rejected. Rules
between the same family are also supported; they judge different crops of that
family, since bed advice never pairs two areas of the same crop selection.
Missing rules mean unknown. Relatives planted close together are a caution of their own, which a
companion suggestion for the pair lifts: see [Advice](suggestions.md#crops-of-the-same-family).

Specificity determines advice: cultivar rules take priority over crop and family rules.
Among crop/family rules, crop/crop rules take priority over crop/family
rules, which take priority over family/family rules. When equally specific rules
disagree, caution takes priority and both rules remain available for explanation.

Each edit uses its loaded version. A stale save or revoked administrator role
shows an error and keeps the form open. Return to the catalogue and refresh to
load the latest entries. A save, a removal or an import reads the whole
catalogue again while its form is still busy, so every open screen shows the
saved state and the next save starts from it. A new entry is saved under an id
its form chose when it opened and keeps until it saves, so **Save** pressed
again after an answer was lost, with the form changed or not, writes what the
form now holds over the entry the first press wrote instead of adding a second
one, while nobody has changed that entry since; a new form is a new entry.
When the read after a save fails, the entry is still saved: the form keeps it,
its next save starts from it, Back asks nothing, and it says "Saved, but the
catalogue could not be read again"; an entry opened again shows as it was
saved, and **Refresh catalogue** then shows the change everywhere and takes
those words away. A seed mixture stays open for its next save. A
removal whose read fails closes and says the entry was removed. The crop editor
says the same after its save and Back asks nothing, but it saves again only
after **Refresh saved entry** has read the entry, so its words name that button
instead. Until then it
shows the entry as it saved it: a removed row gone, a changed inherited row as
the entry's own and the photo it saved. An import still says the catalogue was saved and asks for
a refresh before saving again. When **Remove** is available, the administrator must
confirm the named entry and resolve any dependencies. Saved planting and history
references retain their captured identities.

## Database and administrators

[Database](database.md#catalogue) lists the catalogue tables and the functions
administrators call. Every table has Row Level Security: signed-in users read,
and only the users listed in `catalogue_administrators` write. Each entry
carries a version that the database increments on every change.

The plant catalogue, the reference data, the mulch materials and the seed
mixtures read each table with its own list of columns and check each column as
they read it (`shared/supabase/rows.ts`): a row in a wrong shape fails the read
with its column's name. The products catalogue and the translations are not
checked yet: their rows are cast to their types. Crops, families and cultivars
are read only by the plant catalogue, under the app's names
(`features/catalogue/api/catalogueRepository.ts`). The reference tables keep
their column names (`features/catalogue/reference/api/referenceRepository.ts`),
and the reference data is read with the plant catalogue it describes, the copy
the plants query holds, so the editors and the Crops list show the same crops
(`features/catalogue/hooks/useWithPlantCatalogue.ts`). The crop
editor and the shared reference editor, whose forms are keyed by column, take
crops, families and cultivars under their column names from
`features/catalogue/utils/catalogueColumns.ts`.

Administrator membership is managed with `npm run account` on the owner's
computer: see [giving people access](authentication.md#giving-people-access).
Locally, `npm run db:reset` and `npm run db:admin` create one confirmed
administrator, see [first-time setup](deployment.md#first-time-setup). The browser cannot grant or revoke it, even for an
existing catalogue administrator. Where the command cannot be used, a trusted
database connection or the Supabase SQL Editor does the same (Studio's at
http://127.0.0.1:54323 locally). Replace the example email and run:

```sql
INSERT INTO public.catalogue_administrators (user_id)
SELECT id
FROM auth.users
WHERE lower(email) = lower('new-admin@example.com')
  AND email_confirmed_at IS NOT NULL
ON CONFLICT (user_id) DO NOTHING
RETURNING user_id;
```

Check that the intended account exists if no row is returned. To revoke a role,
run `npm run account -- admin <email> --remove`, or delete the account's row.
Revocation affects its next write; it can still browse as a signed-in user.
No secret key or role is stored in the frontend, auth metadata or local storage.

### Source of truth and transfer

Production's catalogue is the source of truth. Local and dev databases get a
copy by [catalogue transfer](deployment.md#catalogue-transfer): an administrator
exports a JSON file from **Catalogue → Data → Export and import** in production
and imports it in local or dev, where import is enabled; a successful import
turns it off again. While no region has a planting calendar, the gardens
screen offers the same import to an administrator. The import replaces all catalogue tables at once and keeps
production's IDs, so saved snapshots in new gardens reference the same entries
as production. The database's checks stay on, so a file that breaks one is
refused as a whole. Administrators, gardens and
accounts are not part of the file. Photo paths are cleared. The file carries
`formatVersion: 1`, and the import refuses any other version. After an import the
app loads the catalogue translations again, so names in other languages are the
imported ones.

The repository carries one such file, `db/sample-catalogue.json`: a small
catalogue to try the app with on a new database. It holds every catalogue
table, one row a line, with Italian wording for every name, and leaves out
what the database fills in by itself (versions and dates). Its figures are
typical ones and not production's. To change it, edit the file, or import it
locally, edit the catalogue in the app and export it again.
`tests/database/catalogue-transfer/sample-catalogue.test.mjs` imports it into a
new database: every table and column must load, every Italian text must be
made from the entry's current text, and a garden must then be creatable in
each region.

`private.catalogue_tables()` lists the transferred tables in dependency order. Any
new catalogue table goes there and in the lists in
`tests/database/catalogue-transfer/transfer.test.mjs`, which fails for an unclassified
`public` table. Garden and user tables never go there.

## Planting guidance

New row areas start with two rows along the bed's longer axis. The editor uses
the selected crop or cultivar's spacing and border reference. You can change
the row count, use automatic rows or override spacing in your draft. Each
area fits its own rows and edge clearances. Follow the [planting guide](planting.md)
for geometry and [mixed crop patterns](mixed-crop-planting.md) for spacing
between crops in a shared area.

Bed layouts capture the references in use when saved. An open editor offers
the catalogue as it is after each catalogue save; selecting an entry again
adopts its current values. The [mulch guide](mulch.md)
covers how each area's layers and material references affect its plan.

## Verification

`npm test` covers the real migrations in isolated PostgreSQL, administrator role
provisioning/revocation, authenticated browsing, denied anonymous/non-admin writes,
role self-promotion prevention, foreign keys, duplicate pairs, revision conflicts,
spacing inheritance, companion precedence and Supabase repository requests.
Tests create no live users and populate no live catalogue data.

For browser review, open the catalogue as an administrator, add two families and
crops, set defaults and overrides, and add a companion or caution rule in a
crop's editor.
Open it in an ordinary account to verify browsing without editing controls.

## Crops, cultivars and reference guidance

The hierarchy is **Family → Crop
→ Cultivar**, for example **Cucurbitaceae → Watermelon → Crimson Sweet**. A crop
can carry an optional scientific name; botanical species are not another table.
Select a crop without specifying a cultivar when it is unknown.

The catalogue has the groups **Plants**, **Mulch** and **Products**, and **Data** for administrators. Plants contains crops,
families, cultivars, and seed mixtures. Mulch contains materials, each with the
[look](mulch.md#the-colour-of-an-area) it is drawn in where the look decides the colour, and category
configuration available to administrators. Editor **Calendar → Open full calendar → Seasonal guidance** opens the
calendar; administrators manage profiles and coverage under its **Calendar settings**. One
shared form, the reference editor (`features/catalogue/reference`), serves four tables:
creating a cultivar (editing one opens the crop editor), mulch categories, calendar
profiles and calendar coverage. Select a crop or cultivar
name, or **View details**, to open one page containing its identity, spacing and notes
(**Details**), **Growing calendar**, **Rotation rules**, **Companions**, **Planting
depths**, **Care guidance** and **Care after planting**. They follow a crop through
its season: what it is, when it is grown, where and beside what, how it goes in, what
it needs and what to do once it is in. Each is a block that starts closed
(`CropEditorSection`), and its closed line says what it holds: the fields filled
in, the number of cares, depths, links, rules or activities, or **Nothing yet**
(`utils/blockSummaries.ts`, which counts the draft, so a change shows before it is
saved). Inside **Care after planting** and **Growing calendar** each care and each
activity opens on its own (`EditorRowDisclosure`); one just added starts open. A
closed care that cannot be saved says why on its line, and a save refused for a
field inside a closed part opens it and goes to the field. A family's care, under
its form, is the same kind of block.
Administrators can edit every field directly. One persistent **Save** button saves
the entire crop or cultivar, including relationships and calendar windows, as one
transaction. Nothing is written until Save. **Discard changes** asks first, then puts
the page back as it was last saved; unsaved changes offer **Save and leave**, **Discard and leave**, or **Stay** when navigating, and warn before closing the page.
Failed saves keep every edit. The form checks crop/cultivar revisions as well as
changed guidance rows and inherited sources; stale or invalid changes roll back
all writes. A save whose answer was lost is sent again under the same request id:
`save_crop` answers what it wrote then, and only what changed since is saved.

People who may only read the catalogue get text in place of every form: each value
under its label, below the same headings, in their language (`CropReading`,
`FamilyReading`, `MulchTypeReading`, `ProductReading` and `SeedMixtureReading`, on
`ValueList` of the kit). What is not recorded is left out, a part with nothing in it
says so, and what a cultivar takes from its crop says **Inherited**.

The owner is fixed while editing. Empty care and spacing fields use the crop/family
recommendation shown in the field. Explicit **No** remains an override. Planting
depths are shown for every method; clearing an owned depth restores its inherited
value (or unknown). Editing an inherited companion, rotation or calendar row creates
an override for the selected crop/cultivar and preserves the source. Companions are two linked-plant lists: **Suggestions** and **Caution**. Rotations
use **Favourable after** and **Avoid after** lists of previous crops, cultivars or
families. Select a plant to add it, use the move control to change its list, and
remove or undo owned links before saving. A plant is listed once per relationship
type; inherited links use the most specific available recommendation. The lists do not
show the reason stored with a link; an administrator reads and translates it with the
language button beside the link. The plants offered are in the alphabet of the language
shown, as is every list of families, crops, cultivars and calendars to choose from.
Removing owned links takes effect with Save and can be undone before saving.

Crop and cultivar **Avoid after** lists include their own family as a calculated
default, labelled **Automatic**. It has no move/remove controls and follows the
crop’s selected family. An existing rule for that family is displayed once;
explicit favourable family rules replace the default. Favourable crops or
cultivars within the same family are labelled as exceptions. Existing inherited
and explicit rule precedence remains intact. Removing an owned exception restores
the automatic default when no other explicit family rule applies.

The automatic row is never added to the editable draft or stored as a rotation
record. Browsing remains write-free, and saving unrelated fields creates no
rotation changes. Saved planting/history snapshots retain their captured family.

The crop editor saves through the administrator-only `save_crop` function, in
one transaction. It permits only named catalogue fields and rows belonging to
the selected owner. Clients cannot delete rows of these tables directly;
removals go through the same function.

Companion and rotation rules can name a cultivar at either endpoint.
Relationship changes advance the affected crop/cultivar revisions. Cultivar removal
also removes relationships that reference it. Every signed-in user can browse; only catalogue administrators can
create or edit records. Garden owners/editors receive no catalogue privileges.
The database enforces this on every catalogue table and function, not just the UI.
Role provisioning remains outside the app.

Cultivars inherit individual spacing, border distance, living-mulch eligibility
and moon preference fields from their crop; a cultivar's own moon preference,
**Any phase** included, replaces its crop's. Crop spacing still inherits family
defaults (`effectiveCrop` in `domain/catalogue/catalogue.ts`). Care records
inherit each non-null field; explicit `false` overrides `true`. Planting depths
inherit by planting method (`effectiveGuidance` and `effectiveDepths` in
`domain/catalogue/cropGuidance.ts`). Rotation and companion rules inherit from the crop and family, with optional
cultivar-specific relationships. Guidance changes advance the owning crop/cultivar revision. Saved planting
references include optional cultivar ID, name and revision alongside the crop
identity and resolved spacing. Summaries distinguish cultivars.

Care guidance records sunlight, shade tolerance, rotation interval, organic-feed
level, the compost, mature manure and pelleted manure spread per square metre
when the ground is prepared, feeding in planting holes, watering changes before harvest,
watering notes, the days a seedling grows in the seedbed (minimum and maximum),
the percent of seeds expected to survive there, and the number of staggered
plantings with the days between them. Depths distinguish seed, crown, bulb, tuber, sucker, offset
and plant methods. This is reference guidance; no work is scheduled automatically.

The three amounts of a preparation (`base_compost_kg`, `base_manure_kg` and
`base_pellets_g` of `plant_guidance`) say how much a square metre takes when that
material is used alone. **0** says that the material does not suit the crop. Left
empty, a cultivar follows its crop, and a crop follows its organic-feed level: the
field shows that amount ([Base dressing](activities.md#base-dressing)).

The days between staggered plantings (`succession_days`, from 1 to 120) are the interval
Plan suggests between one turn and the next when an area is planted
[a part at a time](activities.md#staggered-planting). They are indicative: sources differ,
and growth changes with the season. Left empty, a cultivar follows its crop, and a crop
without them asks for the interval in the area.

The number of staggered plantings (`succession_turns`, from 2 to 52) is how many turns an area
starts with when it is planted so. No crop comes with one: left empty, a cultivar follows its
crop, and the area starts with 3.

Rotation rules are directional (`favourable_after` or `avoid_after`), unlike
symmetric companion rules. Each endpoint references exactly one crop, cultivar or family.

### Formats

A crop and a cultivar each list the **Formats** they come in: the kind of seed
or plant, such as F1, standard or grafted. They are free words, at most 20 on a
list, each up to 100 characters and none twice whatever its capitals; they have
no translation and the app draws nothing from them. The field shows each format
with a button that removes it and a box that adds one. The box offers the formats
the catalogue already uses, so one format is written one way, and takes what was
typed when Enter is pressed or the box is left. It is in the crop editor, in the
form of a new crop and in the form of a new cultivar.

A cultivar with no formats of its own offers its crop's, and its page shows them
as **Inherited** (`offeredFormats` in `domain/catalogue/formats.ts`). A planted
area picks one of the formats on offer, as [Areas](areas.md#editor)
describes; the catalogue's list can change afterwards without changing what an
area holds. `crops.formats` and `plant_cultivars.formats` hold the lists, checked
by `private.valid_formats`, and a catalogue export carries them as it carries
every column.

### Calendar and location

Calendar profiles own administrative-region coverage and crop/cultivar activity
entries. Each activity/method entry owns zero or more month windows. Ranges may
cross December and may be disjoint. A cultivar entry replaces its crop's matching
activity/method entry; an explicitly empty entry means that activity does not
apply. Missing entries mean unknown. The planting window, activity timing, the
care references and the Seasonal guidance screen's list of crops find a crop's entries
and their months through one lookup, `cropCalendar` in
`domain/catalogue/plantingCalendar.ts`. Two readers still look them up on their
own: the crop editor's calendar rows (`calendarRows` in
`features/catalogue/plants/utils/cropDraft.ts`) and the Seasonal guidance screen's
entry item (`entryWindows` and `activeInMonth` in
`features/catalogue/seasonal-guidance/utils/calendarOwners.ts`). Calendar entries are
saved only through the crop editor's `save_crop` RPC, which checks each entry's
revision and replaces its windows in the same transaction. Direct window writes
are denied even to catalogue administrators.

New gardens require a region from the dropdown, with an optional city name. The
list contains those of the twelve supported central/northern Italian regions that a
calendar profile covers; a garden's current region stays on offer even if its
coverage has gone. When no region is covered, nothing opens the form: where the
way to create a garden would be, the gardens screen and the list of gardens say
no garden can be created. A catalogue administrator can import the catalogue
there, where the environment accepts an import, and anyone else is told to ask one. **Garden settings → Garden location** updates
the location of a garden. **Calendar → Open full calendar → Seasonal guidance** automatically
loads the garden's regional calendar and resolves crop/cultivar overrides. With more than
one calendar, or none for the region, a person can look at another one for the time the
screen is open. Every garden has a location; the database requires one.
Location is current garden metadata, stored as `gardens.location` JSON, rather
than part of a historical layout snapshot. Layout autosaves do not overwrite it.

The twelve regions the database accepts are Piemonte, Valle d’Aosta,
Lombardia, Trentino-Alto Adige, Veneto, Friuli-Venezia Giulia, Liguria,
Emilia-Romagna, Toscana, Umbria, Marche and Lazio (`IT-21` to `IT-62` in
`calendar_coverage.region_code`); which profile covers them is catalogue data.
Migrations add no profile or coverage, and a new garden needs a region that a
profile covers, so a fresh database gets its first calendar from a catalogue
file. **Calendar settings** cannot add it: it opens from a garden's calendar,
and there is no garden yet. The sample catalogue in `db/sample-catalogue.json`
has one profile that covers all twelve regions
([README](../README.md#run-locally)).

Region selection saves `countryCode`, `regionCode` and a display name; an optional
`city` is trimmed and included in the display name. It requires no external lookup,
Edge Function or geocoding provider. A location holds these four fields and
nothing else: the app and the database refuse any other field, such as
coordinates.

### Database relationships

```mermaid
erDiagram
  plant_families ||--o{ crops : contains
  crops ||--o{ plant_cultivars : contains
  crops ||--o{ plant_guidance : defaults
  plant_cultivars o|--o| plant_guidance : overrides
  crops ||--o{ plant_depths : defaults
  plant_cultivars o|--o{ plant_depths : overrides
  calendar_profiles ||--o{ calendar_coverage : covers
  calendar_profiles ||--o{ plant_calendar_entries : contains
  crops ||--o{ plant_calendar_entries : defaults
  plant_cultivars o|--o{ plant_calendar_entries : overrides
  plant_calendar_entries ||--o{ calendar_windows : contains
  plant_families ||--o{ care_rules : defaults
  crops o|--o{ care_rules : adds
  plant_cultivars o|--o{ care_rules : adds
  care_rules o|--o{ care_rules : replaces
  product_categories o|--o{ care_rules : names
  mulch_categories ||--o{ mulch_types : groups
```

The tables in the diagram have UUID identities, revisions and timestamps, column
write restrictions and administrator-only write policies; calendar entries and
their windows have no write policy at all, and are saved by `save_crop`, as are the
care rules of a crop or a cultivar. Cultivar/crop composite foreign
keys prevent cross-crop references. Calendar-profile revisions advance
when their coverage or activity entries change.

A feeding or watering flag may be left unknown, stored as SQL `NULL`, which
is not `false`. Adding, changing or removing a row of
care, depths or calendar guidance advances the revision of the crop, cultivar or
calendar profile it describes, and a care rule that of its family, crop or cultivar.

### Care after planting

`care_rules` holds what a crop asks for once it is in the ground. A rule has one
owner, a family, a crop or a cultivar, and those below inherit it. Its `kind` is
`feeding` (top dressing), `treatment` (preventive treatment), `protection`
(protection and shading), `plant_work` (work on the plant) or `mulch`
([a mulch rule](#mulch-rules)). `name`, `notes` (what to do) and `condition_notes`
(when it applies) are its words, in English, with their translations.

A rule that names another in `replaces_id` takes its place for its owner and those
below; with `applies` false it only says that the other does not apply there. A
family has nothing above it to replace, an owner replaces a rule once, and removing
a rule removes what replaced it. The rule replaced is always one first written,
which itself replaces nothing, and one the owner inherits: its family's for a crop,
its crop's or that crop's family's for a cultivar (`private.check_care_rule`). A
rule keeps its owner and the rule it replaces for as long as it exists. A crop that
changes family, and a cultivar that changes crop, lose what they replaced of the
rules they no longer inherit (`private.drop_unheld_care_replacements`).

`careRulesOf` (`domain/catalogue/careRules.ts`) gives the rules of a crop or a
cultivar: each rule first written that it owns or inherits, with its own version
and the one it takes from above. The nearest owner wins: the cultivar, then the
crop, then the family. `followedCareRules`, beside it, gives the rules a crop
follows, each as the crop has it and none it leaves out: the care to do, the
care of a planting and the advice on mulching all read it.

The timing is optional, and a rule without any is advice to read, here and on the
areas where its crops stand ([Care to do](activities.md#care-to-do)):

- `start_days`, from 0 to 730, counts from the day the crop was planted. A rule
  that starts on day 0 and does not repeat is a line of the work that plants the
  crop ([Care after planting](activities.md#care-after-planting)).
- `repeat_days`, from 1 to 365, brings the rule back.
- `end_days` is the last day it is asked for, never before `start_days`.
- `start_month` and `end_month` are its season, both or none; one that ends before
  it starts wraps over the new year.

A care done in two, such as putting a cover on and taking it off again, is one
rule with two steps. `then_name` names the second, translated like the rule's other
words, and `then_days`, from 1 to 730, says how many days after the first it comes;
without them the second comes at the end of the season. A rule with a second step
has a first day or a season, and does not repeat; one without `then_days` has a
season. A mulch rule has one step. The editor has **Second step (optional)** and
**Days after the first step**, and refuses what the database would
(`secondStepProblem`, `catalogue.careThenHint` says how they are used).

`product_category_id` names the kind of product the rule is done with, and
`source_url` where the advice comes from: a web address that starts with `http://`
or `https://`, shown to readers as a link. A product category that a rule names
cannot be removed.

A crop's and a cultivar's page list the rules under **Care after planting**: the
entry's own and those it inherits, which say **Inherited** and whose they are.
**Add care** adds a rule of the entry's own. Changing a field of an inherited rule
makes the entry's own version of it, saved as a replacement that starts with the
translations of the words it kept, and **Leave out here**
saves a replacement that only says the rule does not apply, and has no translations: one
that had some loses them (`care_rules_unapplied`), or the catalogue's file could not be
imported. **Apply again** removes that replacement. A rule its crop leaves out does not reach a cultivar. A season is
both its months or neither: the second follows the first one chosen. A reader sees
the rules that apply, each with its timing in words (`careTimingText`) and its
source. A crop saved with another family sends nothing about the rules of the
family it leaves.

#### Mulch rules

A rule of the kind `mulch` is no care to do: it advises on the mulch of the crop,
which is laid as layers of an area ([Mulch](mulch.md)). It is owned, inherited,
changed and left out as any other rule, and says three things more:

- `mulch_advice`: `advised`, `optional` or `avoid` (better without). Only a mulch
  rule has one, and it always has one.
- `mulch_form`: `loose` for a material laid around the plants, `sheet` for one laid
  under them, or empty for either. A material is loose or a sheet by how the
  catalogue estimates it: by depth or by surface.
- `sowing_start_days`: the days to wait after a direct sowing, when they are not
  the `start_days`, which count after a transplant.

A mulch is laid once and spreads no product, so the rule has no `repeat_days` and
no `product_category_id`; `end_days` is not before either wait. The form keeps
only what the advice can use (`careRuleColumns`): a sheet goes down before the
planting and counts no days, and a rule that says better without has neither days
nor months nor a form. Without days a loose mulch is laid from the planting day.
The form shows **Advice** and **Laid as** in place of the interval and the kind of
product, and says under them what the advice does; a reader sees them with the
rule's timing in words (`mulchTimingText`). What the app does with a mulch rule is
in [Advice on mulching](activities.md#advice-on-mulching).

A family's form has the same section below its fields, for the rules every crop of
the family starts from (`FamilyCareSection`, which draws the `CareRulesSection` of
a crop's page; `hooks/useFamilyCare.ts`): **Add
care**, the fields of each rule, and **Remove**, which takes a rule and what its
crops and cultivars replaced of it. A family has nothing to inherit, so there is no
**Leave out here**. The section appears once the family is saved: a new family is
saved first, then given its rules. **Save** writes the family and the rules that
changed in one call to `save_family`, all or nothing, at the versions the form
read; a family whose rules did not change is written to its table as before.
Pressed again after an answer that was lost, the same save is the same request,
which is answered without being written twice. A reader sees the family's rules
below its values.

#### Care rules from a file

`db/care-rules.json` holds care rules written outside the app: a first set, for
tomato, zucchini, head lettuce, onions and cabbage, with hoeing for every crop of
the cabbage and onion families. Each rule is told in our own words from the crop's
page on [OrtoMio](https://www.ortomio.it/piante-da-orto), which it names as its
source, in English and in Italian. A rule names a `family`, or the `crops` it is
written for, by the English name the catalogue gives them, and then its `kind`,
`name`, `notes`, `condition`, the same three in `it`, its timing (`startDays`,
`repeatDays`, `endDays`, `startMonth`, `endMonth`), the name of a `product`
category and its `source`. The names are those of the catalogue the file was
written for, which is not the sample one. A care done in two says its second step
in `secondStep`, its `name` and, when it does not wait for the season to end, its
`days`, with the Italian name in `it.secondStep`.

The file also holds a first set of [mulch rules](#mulch-rules), for tomato,
zucchini, eggplant, cucumber, watermelon, celery, head lettuce, cabbage, carrot,
onions and garlic, potato and fennel. A mulch rule says `mulchAdvice` (`advised`,
`optional`, `avoid`), may say `mulchForm` (`loose`, `sheet`) and `sowingStartDays`,
the days after a direct sowing, and has no `repeatDays` and no `product`. Where
OrtoMio speaks of mulch the rule follows its page: a film under early transplants,
straw in summer. Where it does not, the rule follows the guide to mulching of
[Orto Da Coltivare](https://www.ortodacoltivare.it/coltivare/pacciamatura.html),
which gives no number of days after a sowing: the 21 days of lettuce and the 35
of carrot are our estimate of when the seedlings are 5 to 10 cm tall, and their
notes say so. Potato and fennel are better without, as they are earthed up. For
onions and garlic the sources disagree, and the rule is optional, without a form
or a day, so that nothing is recalled and nothing warned of: its notes say who says
what.

`node scripts/data/load-care-rules.mjs` writes the file into the catalogue of the
local database, or of the one `MYCO_DATABASE_URL` names; another file can be given,
and `--dry-run` says what would change and writes nothing. A rule is written once
for each family or crop it names, with its Italian wording. A rule the catalogue
already has, with the same owner, kind and name, is brought to what the file says,
so a corrected file can be loaded again; rules the file does not name, and rules
that replace another, are left alone. Nothing is written when the catalogue lacks
a family, a crop or a product category the file names: the loader lists them
(`scripts/data/care-rules.mjs`,
`tests/database/catalogue/care-file.test.mjs`).

The loader is the one thing that writes `care_rules` without the catalogue
functions: it connects as the database's owner, checks no version, and puts a
rule changed in the app back to what the file says. It is for a catalogue that
has none of these rules yet. A catalogue filled from a file exported on the
**Data** page already has the rules that file holds, reviewed or not, and the
loader is not run after it.


## Seed mixtures

Seed mixtures are stored in `seed_mixtures` and
`seed_mixture_components`. Manage them in **Menu → Catalogue → Seed
mixtures**. Each component references a crop and optionally its cultivar and
specifies its percentage by seed weight. Components must be unique and total
100%; one to fifty components are supported.

All signed-in users can read mixtures. Only catalogue administrators can save
them, using the atomic, revision-checked `save_seed_mixture` RPC; a new
mixture is created under the id the app sends, and a call again with that id
writes over the mixture the first one wrote while it is at its first version.
Direct table
writes are denied, including to frontend administrators. Deferred database
constraints also enforce complete composition when trusted tools write data.
Referenced cultivars cannot be removed while a mixture uses them.

The notes of a mixture are its **Green manure care**, under an area of the
recorded garden sown with it, as [care after planting](activities.md#care-after-planting)
says. Without notes, what holds for every green manure is said there.

Broadcast areas capture the mixture name, notes, revision and full component
plant snapshots. They store their own density in g/m². Catalogue changes never
rewrite saved area composition or history. See [Unified areas](areas.md).


## Navigation and seasonal guidance

The top-right **Menu** contains **Gardens**, **Catalogue**, **Help**,
**Account** and the theme, plus **Calendar** when a garden is open.
**Seasonal guidance** belongs to the current garden: use the editor’s **Calendar → Open full calendar → Seasonal guidance**. It waits for pending saves and identifies
the garden and location in its header. Switching gardens resets its browsing
context. No calendar action appears without an active garden. Browsing preserves the mounted editor,
selection and controls. Contextual Back returns to the origin; changing gardens
continues to use the existing save checks. Each catalogue section's search
reads an entry's stored name, its name as the page shows it and its notes as one
line, in either case, so a search may run from one into the next; a crop is also
found by its scientific name and its family's stored name, a product by its
category, and a reference row by every field it shows. The matches are listed by
name in the page's language; the reference sections without names keep their
stored order. Beside its search, **Crops** has a **Family** filter and
**Cultivars** a **Crop** filter: a list of the families that have crops, or of
the crops that have cultivars, by name, after **All families** or **All crops**.
The filter and the search narrow the list together, and a filter whose entry was
removed narrows nothing. In those two lists a crop says its family under its
name, and a cultivar its crop. Catalogue section searches, filters and list
positions are retained when browsing details or switching sections; a section
always opens on its list, so an entry left open there is closed, after the
question about unsaved changes. While a
section is first read it says what it loads; a first read that fails says why,
with **Try again**. Every
section shows one shared copy of the catalogue, read once, so an entry
saved in one section is offered in the others. Failed saves
keep all form values and prevent the requested navigation.

Headers use the same 72 px height, title size, alignment and chevron Back control
as the editors. Calendar details put Back in the header, without a second back
row in the content: it returns to the list before leaving the destination, and
nested Calendar forms return through configuration to the calendar. The
Catalogue's header arrow only leaves the catalogue. An entry open in the
catalogue has its own Back on a line under the sections (under the list of
sections on a phone), which stays at the top of the page while the entry
scrolls and is written out with where it goes: **List of crops**, or **Back to**
and the name of the entry before (see Linked browsing). Pressing the section
shown, or any other, also shows that section's list.
Visits between Catalogue and Calendar unwind in reverse order and preserve the
mounted editor; the browser's Back follows the same order, and on a phone it also
returns from a detail or a form, as the arrow of the Calendar and the Catalogue's
own Back do. Back keeps its destination in an accessible label and tooltip.

Calendar opens Activities first. Choose **Seasonal guidance** for the current month and all catalogue crops. Use
month arrows, **Today**, crop/cultivar search, and activity filtering; **In this garden**
restricts results to crops in the latest saved garden plan, including mixtures.
**Annual view** shows all twelve months. Cultivar results apply cultivar overrides
and label inherited activities. Crop details expose the existing care, depth, and
calendar editor. Month fields use month names. Regional coverage follows the active
garden; an explicit reference-profile choice is available when coverage is missing.
**Refresh calendar** reads again every part of the catalogue on screen: the calendars,
their coverage and windows, the crops and cultivars, and the translated names. The
calendar on screen stays while it reads. A Refresh that fails says so above it until
Refresh is pressed again; a read the app makes on its own fails quietly while the
calendar is shown. This is recurring seasonal guidance rather than a dated work or
harvest prediction.

Saving a calendar entry merges adjacent or overlapping windows, including
December–January adjacency, while preserving every active month. Separate
seasonal gaps remain separate. Notes are kept as written. An entry with no windows still means that the
activity does not apply; it is not converted to missing guidance.


## Linked browsing

- Families link to crops; crops link to cultivars; crop/cultivar pages link to their parents. Empty relationships have an explicit empty state.
- The section shown follows the entry: a family's page is in **Families**, a crop's in **Crops**, a cultivar's in **Cultivars**, whichever list or link opened it. An entry opens with the page at its top, so the sections are in view above it. The pages opened one from another are the catalogue page's trail (`hooks/useCatalogueSections.ts`, `hooks/catalogueBrowsingContext.ts`).
- Back goes one step along that trail: to the entry the link was on, and from the first entry to the list it was opened from, with that list's search, filter, scroll and focus as they were. Previous/Next show another entry in the place of the one open and add no step.
- While Back leads to another entry or to another section's list, a second button on the same line, **List of crops** for the Crops section, shows the list of the section shown and closes the trail.
- A family with crops has **Show in the crops list**, and a crop with cultivars **Show in the cultivars list**: the list of that section, filtered by the entry, with its search emptied, from its top.
- Previous/Next uses the displayed list's order, search and filter captured when opened. Related child links start a sequence of those children. End buttons are disabled; saving a rename does not reorder the active sequence.
- Dirty navigation uses Save and leave, Discard and leave, or Stay: by Back, a link, Previous/Next, a section or the header's arrow.
- Read-only users can follow all links; editing permissions and saved revisions are unchanged.
- Every place that plants a crop has two fields (`CropPickerField.tsx`), **Crop** and **Cultivar (optional)**. Pressing Crop lists the crops from A to Z with their families; typing finds a crop by any word of its name or its family's, ignoring case and accents. On a phone the list fills the screen. Looking plants nothing: leaving the field, or Escape, brings back the crop planted. Cultivar offers the cultivars of the crop chosen, or Unspecified cultivar for the crop alone; with none to offer it is disabled and says so. Another crop starts without a cultivar; the same crop chosen again keeps its own. A crop or cultivar that left the catalogue is shown as a saved reference.

## Remove catalogue entries

Administrators have **Remove** beside Edit for families, crops, cultivars, seed mixtures, mulch materials, mulch categories and product categories. Products are archived and restored, not removed, and calendar profiles and their coverage cannot be removed in the app. Each action confirms the selected name and checks its loaded revision; an entry someone else removed first counts as removed. Saving through the crop editor, a seed mixture or the translations says when someone removed the entry, apart from one that changed; a save written straight to its table, such as a mulch material or a family whose care rules did not change, reports a removed entry as changed. Readers have no removal controls. Each kind of entry has its own function: `delete_plant_family`, `delete_crop`, `delete_cultivar`, `delete_seed_mixture`, `delete_mulch_category`, `delete_mulch_type` and `delete_product_category`. Direct table deletes remain unavailable to clients.

Families with crops or relationship references cannot be removed. Crops used by cultivars or seed mixtures must have those references updated first. Removing an otherwise unreferenced crop also removes its owned care, depths, relationships and calendar guidance. Removing a cultivar removes its own care, depth and calendar overrides with their month windows, and leaves the crop's guidance as it is; a seed mixture that uses the cultivar refuses the removal. Mixture removal also removes its component rows. Mulch categories with stored materials or enabled living plants cannot be removed, nor a product category that products, rates or care guidance still use. A refusal removes nothing.

Saved garden, activity and history snapshots remain unchanged. Removed seed mixtures remain visible as saved references in existing bed plans. Failed or stale requests keep the confirmation open with a recoverable error; duplicate submission and dismissal are blocked while pending. Once the entry is removed the confirmation closes, also when the catalogue cannot be read again after it; the section then says so and asks for **Refresh catalogue**.

## Shared catalogue descriptions and living links

Catalogue lists share one translated access message: administrators see “Shared across all gardens. You can add, edit and remove entries.”; readers see “Shared across all gardens. Catalogue administrators manage these entries.” Plant, mixture and inheritance guidance remains separate and appears only where relevant. Category forms omit cultivar-inheritance guidance.

Living mulch opens the matching crop or cultivar with normal permissions and preserves the originating mulch-list context.

The Activities view contains dated activities and completed records across accessible
gardens, without changing the active editor. Seasonal guidance remains regional.
Its **Plan an activity** action opens work planning with a suggested title.
Choose or create a draft if prompted. Schedule the activity from the planner,
then confirm completion after carrying it out. See
[dated planning](activities.md).

## Content languages

Catalogue names and guidance can be displayed in English and Italian. Use the
**globe/language button beside a text field** to open its entry's language dialog;
the clicked field is shown first. There is no separate Translations section.
The button is an administrator's: both languages are edited together and saved
atomically; readers see each text in their own language. The original entry form stays mounted and
keeps its unsaved fields. Save new or changed original text before translating it.
Scientific names, codes, numeric fields and search inputs remain canonical.
Supported editable fields show a translated preview beneath the original.
Relationship options use translated labels where available.

The interface language is chosen in **Menu → Account** and stored in the current
user's Supabase Auth metadata. English, Italian and browser-language mode are
supported. Changing it preserves open catalogue/garden drafts and Undo history.

Translations live in the `catalogue_translations` table, keyed by the entry's
table name, its stable ID and the locale.
A missing/null translation uses the original text; an empty translated note stays
empty. Translation edits do not change original records, catalogue revisions,
planting identities, scientific names, geometry, growing facts or saved plans.
Stored snapshots retain their captured text and IDs. See
[localization](localization.md#editing-catalogue-translations) for fallback and
history behavior.

Administrators save translations through the atomic `save_catalogue_translations`
function. New entries use original-text fallback until translated.

## Products and preparation

**Catalogue → Products** contains product entries and categories used for
ground work and crop care. Products can carry notes, dose information and
preparation guidance. Signed-in users can browse these references. Catalogue
administrators can edit, archive and restore products, configure product
categories, and manage translations and photos. Archived products remain
visible on existing work that references them. A crop or cultivar's
preparation rates arrive with a catalogue import; the app reads them and does
not edit them. The same holds for the category a crop's care row names for
its preparation (`plant_guidance.preparation_category_id`): the mix of a
[base dressing](activities.md#base-dressing) is that category alone, and no form sets it.

Products, their categories and preparation rates are stored in `products`,
`product_categories` and `preparation_rates`. A category can carry a
preparation role (`preparation_kind`): compost, mature manure, pelleted manure,
fertilizer or soil amendment. Bed preparation uses the category with that role for that kind of
amendment; a category without one is never suggested, whatever its name, and a
mulch counts as organic cover by its role (`compost` or
`green_manure_cuttings`), not by its name. The role comes with the catalogue
import and is not editable in the app. A category's rate and a crop's preparation rates are amounts per square
metre. A product's or category's rate has both an amount and a unit, or
neither; the database refuses one without the other. Preparation and
maintenance use catalogue references when proposing activities. See
[work planning](activities.md#preparation-maintenance-and-harvest).

## Cultivar and product photos

Catalogue administrators can take, choose, replace, or remove one photo while
creating or editing a cultivar or product. Signed-in readers can see saved photos
in the detail view, described with the entry's name. New photos use the same browser compression as
Notes, and the same checks: a file that is not a photo, one over 50 MB and one the browser cannot
open are each refused with the reason, and the photo that was there stays.

Catalogue uploads use the private `catalogue-images` bucket, at the path
`catalogue/<photo id>`, and are readable only after attachment.
`stage_catalogue_photo` reserves the path before the upload. The photo is
attached when the cultivar or product that refers to it is saved; the crop
editor passes a cultivar's photo to `save_crop`. The
[photo cleanup job](deployment.md#photo-cleanup) removes retired and abandoned
uploads.
