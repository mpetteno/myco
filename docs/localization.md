# Localization

## Shipped interface languages

The interface ships in English and Italian. Italian covers sign-in, account
settings, garden selection, editors, catalogue, advice, the activities calendar and
recorded history. The two languages are tested for the same keys and placeholders.
The planting, pattern, clearance, split and bed-resize checks refuse with a
message the screen words in the active language, the message it holds too (see
"Text stays in the message files").

The root `I18nProvider` uses the browser language before sign-in. Authenticated
users choose **Menu → Account → Interface language**: **English**, **Italiano** or
**Use browser language**. The Account position keeps this user preference available
from every workspace header without crowding the editor toolbars. The preference
is stored as `auth.users.raw_user_meta_data.ui_language` through the authenticated
Supabase Auth `updateUser` API. It uses the user's own session, preserves other
profile keys, and needs no table of its own. Supabase persists the updated
session and emits `USER_UPDATED`; the setting is restored with the user's profile
on subsequent sessions/devices. Invalid or missing values use browser language.

Regional locales resolve to a registered parent (`it-IT` → `it`); unsupported or
invalid locales fall back to English. The provider updates the document's `lang`
without remounting the workspace. Open fields, selections and Undo history remain
intact. A failed preference save keeps the previous selection and displays an
error; pending requests disable the selector and sign-out. Browser-language mode
also follows the browser's `languagechange` event.

Known service errors use localized messages. Unrecognized errors may retain the
text supplied by the service. Interface language and catalogue content-language
editing are independent. An administrator can edit English text while using the
Italian interface.

## Editing catalogue translations

There is no separate Translations catalogue section. A **globe/language button**
beside each translatable text field opens **Catalogue languages** for that saved
entry, with the clicked field first. Change English or Italian, review the saved
original and edit the language-specific text. Names use single-line inputs and
notes use multiline inputs. Supported fields cover families, crops, cultivars,
seed mixtures, mulch materials/categories, calendar profiles, watering guidance,
planting-depth/activity notes, relationship notes, the name, instructions and
condition of a care rule, product names and notes, and product category names. Relationship lists have
the same button for the saved reason of a link. Scientific names, codes,
measurements and search inputs do not have translation controls.

An administrator's form shows and edits the text the administrator reads in the
app. Where a translation applies in their language, the field holds it, and what
is typed changes that translation alone: the saved original and the other
language stay. Where no translation applies (a language with none, a field left
on the original, a new entry), the field holds the original and changes it, as
for any growing fact. No second copy of the text is shown under the field.

What is typed over a translation is kept apart from the original until **Save**.
The save writes the entry first and then the translations, at the versions the
entry has just taken, through `save_catalogue_translations`. If the translations
cannot be written, the entry stays saved, the form says so and keeps what was
typed, and the next **Save** writes it. Editing the translated text of an
inherited row makes an own row for the crop or cultivar, as editing its original
does, and the new row takes along the translations of the texts it keeps, in
both languages.

The dialog shows the translations the app already holds and reads nothing when
it opens; a save against text or a translation that changed since is refused,
and **Reload languages and discard changes** reads them again. A new entry, and
a field with text typed but not saved, ask to be saved first: the dialog never
submits the form around it. Inherited guidance can be inspected without changing
the parent plant's translations. An empty field that inherits shows the
inherited text as its placeholder, in the reader's language. Relationship
selectors and lists display translated family, crop and cultivar names, while
saving the selected entry's ID.

Administrators can edit both supported languages. Switching content language
retains both drafts; **Save translations** saves all changed languages for the
entry atomically, closes the dialog and updates displayed labels. Other original
fields and saved plans stay unchanged. A conflict in either language rolls back
the whole request and retains the drafts. An explicit reload discards stale
translation changes. Pending saves block duplicate requests and closing. Closing
a dirty dialog, by its Close button, Escape or a press outside, asks with the
app's shared leave prompt: **Save and leave**, **Discard and leave** or **Stay**;
the original form's unsaved-change guard remains active afterwards. Dialog forms use a portal and separate scoped
IDs, so they cannot submit the containing entry form or duplicate its field IDs.
Routine loading/saving/success messages are hidden; errors remain visible.

Only administrators have the button: people who may only read the catalogue see
each text in their own language. Supabase enforces catalogue
administrator access independently of the UI. **Use original text as fallback**
stores null; an intentionally empty translated note remains empty. Names require
1–100 characters and notes allow up to 2000. Additional languages require frontend
registration and an explicit database locale/schema extension. Existing originals,
translations and captured garden/history documents are retained unchanged.

## Supabase storage

One table, `catalogue_translations`, holds the translated text of every kind of
catalogue entry. Its key is `(entity, entry_id, locale)`, where `entity` is the
name of the entry's table. The table has no foreign key to the entry, because
the entry's table varies; a trigger deletes an entry's translations with the
entry. Saved garden references remain independent snapshots.

| Original entity | Translatable fields |
| --- | --- |
| Families, crops, cultivars | `name`, `notes` |
| Seed mixtures, mulch materials/categories | `name`, `notes` |
| Calendar profiles | `name`, `notes` |
| Care guidance | `watering_notes` |
| Planting depths, calendar activities, companion/rotation rules | `notes` |
| Care rules | `name`, `notes`, `condition_notes` |
| Products | `name`, `notes` |
| Product categories | `name` |

Each translation has its own revision, the source revision and captured source
fields. Translation writes never change canonical entry revisions. Spacing,
depths, months, percentages, relationships, scientific names, source URLs and
geographic coverage stay shared. A language is separate from a calendar's
region/climate profile.

The read view `catalogue_translation_entries` lists every translatable entry
with its source text. It uses `security_invoker` and authenticated access.
`catalogue_translations` has RLS: signed-in users read it, and anonymous access
and direct authenticated writes are denied. `save_catalogue_translations`
checks catalogue-administrator membership, locks and checks the original
revision and each translation's own revision, and saves the edited languages
atomically. Unsupported entities/locales/fields and invalid text lengths are
rejected.

Migrations add no translations. They arrive with the
[catalogue import](deployment.md#catalogue-transfer) or are entered by
administrators. Source text without a translation displays the original.

## Frontend display and saved plans

The translations are one catalogue query, read with `useCatalogueTranslations()`:
both languages are loaded once per person, independently of the browser locale,
and shared across the catalogue and editors. Reads paginate with stable
entity/entry/language order. Every catalogue save, a translation's included,
reads them again with the rest of the catalogue before its form is ready, so
the source revisions follow ordinary catalogue edits. Original text
stays readable if the request fails, and the dialog offers **Refresh translations**.

`useCatalogueText()` resolves labels at render time. Lists/search, planting
selectors, mixed-pattern labels/legends, mulch choices, summaries, seasonal
catalogue names and suggestion display use translations without modifying the
objects used by `snapshotCrop`, mixtures or persisted plans. Scientific names,
user-entered garden/bed names, saved work text and historical records stay intact.

Saved references use their captured IDs and source revisions. Matching captured
source text also permits translated display across spacing-only revisions. An
older name with a different source revision falls back to the captured label;
a removed entry also retains its saved label. After a canonical rename,
administrators can review the flagged translation and save it against the newer
source revision. This does not rewrite old plan/history documents.

Changing interface language, refreshing translations or saving a display name
must not autosave a garden, replace snapshots, alter crop colours/identity or add
an Undo step. Tests exercise an actual mixed-pattern editor across translation
updates and language changes, then verify that subsequent planting edits retain
canonical snapshots.

## Fixed frontend messages

Buttons, labels and other fixed application text belong in `src/shared/i18n/`:

- `messages/`: one file for each namespace of keys, English and Italian side
  by side. `'record.delete'` is in `recordMessages.ts`. A key takes the
  namespace of the place that shows it; `common.` holds the few words every
  area shares (Cancel, Try again, Loading), `leave.` the unsaved-changes prompt,
  `menu.` the app menu, `filters.` the filter sheet and `photo.` the photo
  field. The Italian table is typed by the English one, so a key missing from
  either does not compile.
- `en.ts` and `it.ts`: every message of a language, spread from those files.
  The keys of `en.ts` are the type of a message key.
- `i18n.ts`: the message tables, the fallback to English, named interpolation
  and the word that goes with a count.
- `I18nProvider.tsx`: the React context; it follows the browser's language
  and sets the document's `lang`. Which language a locale gets is decided in
  `i18n.ts`.
- `userLanguage.ts`: the interface languages an account can choose.
- `searchText.ts` and `textOrder.ts`: how text is matched by a search and
  put in order, in the reader's language.
- `lists.ts`: several names or numbers as one list, ended as the language
  ends it ("a, b, and c", "a, b e c").

`features/account/components/UserLanguageProvider.tsx` holds the signed-in account's
preference, saves it and falls back to the browser language.

Use `const { t, locale } = useI18n()` in components. Keep full sentences in the
catalogue and interpolate named values. Render text as React text, never HTML.
A number given to a message is written as the language writes it (`12,500`,
`12.500`), so callers pass the number, not its text. A word that changes with a
count is chosen in the message: `'{count} {count:plant|plants}'` reads "1 plant"
and "2 plants", and Italian agrees every word that needs it
(`'{count} {count:seme pianificato|semi pianificati}'`). Either word may hold
a value of its own, so the number is left out where one reads better without
it: `'every {days:day|{days} days}'` reads "every day" and "every 21 days". No
screen compares a count with 1 to choose between two messages. Numbers shown
outside a message use the resolved locale; numeric input values and stored centimetres/densities stay
unchanged. Every domain check returns a
message, never text; code that writes text kept in a record, such as a copy's
name or an activity's generated work, takes a translator, English by default for
callers outside the interface.

### Text stays in the message files

No sentence, label or option name is written in code outside the message files
and the guide's content. Code passes a message key and the screen translates it:

- Every failure is a `DataError` (`shared/errors/dataError.ts`): it carries its
  kind, the key of its message and the values that word it. The app raises its
  own with `dataError(key)`, and `toDataError` makes one from whatever the
  Supabase client reported. A screen shows any failure with
  `errorText(problem, t)`, which reads what is not the app's error and has no
  code as a lost connection. A lost connection, a change someone else made
  and an answer the app has no words for have one text each (`error.offline`,
  `error.conflict`, `error.unknown`); an operation adds a message only to say
  more than those do. See [Error codes](database.md#error-codes). The error's
  `message` is the English text, for logs.
- A domain check or edit refuses with a `Message` (`shared/i18n/i18n.ts`):
  a key and its values, a value being a string, a number, a day (`{ day }`, written as the
  language writes dates), another
  message or the name of a catalogue entry, worded in the reader's language,
  as the fit of an area holds its row count and a refused resize
  holds why it failed. It takes no translator. A screen words it with
  `messageText(t, message)` while it draws; a repository returns it as its
  invalid error with `invalidError(message)`, which `errorText` words the
  same way.
- A screen keeps what it will say as the key, the `Message` or the
  `DataError`, in its state, and words it while it draws: a saved line, a
  refusal, a copied area's name and a notice are worded again after a
  language switch. `tests/architecture/messages.test.mjs` fails on a setter
  whose argument words text (`t`, `errorText`, `messageText` or `english`)
  and on a text state named as a message (ending in Error, Message, Notice,
  Status, Problem or Feedback); text worded earlier and passed through a
  variable, a reducer or another hook is the reviewer's to find.
- A field or section of the reference catalogue names its label by key
  (`Field.label` in `domain/catalogue/referenceTables.ts`).
- A stored option, such as a planting method or a region, names its message
  through a table (see below).

A plain `new Error('…')` with English text guards a case the interface does not
lead to; its message is for the log. The app's name, each language's own name
and unit symbols are the same in every language and stay in the markup.
`tests/architecture/text.test.mjs` names any other text written in code.

### A value names its message through a table

A set of fixed values, such as note categories, activity statuses or planting
methods, is defined once: an `as const` list in `src/domain/`, with its type
derived from the list. Beside it sits a table that gives each value its message:

```ts
export const feedLevels = ['low', 'medium', 'abundant'] as const;
export type FeedLevel = (typeof feedLevels)[number];
export const feedLevelLabels = {
  low: 'catalogue.option.low',
  medium: 'catalogue.option.medium',
  abundant: 'catalogue.option.abundant',
} as const satisfies Record<FeedLevel, TranslationKey>;
```

A screen writes `t(feedLevelLabels[level])`. A message key is never built from
a value, as in ``t(`catalogue.option.${level}`)``: the compiler cannot see such
a key, so a value added to the list would show no text and a message could be
deleted while still in use. With the table, a value without a message does not
compile. The reference catalogue's sets are in
`domain/catalogue/referenceOptions.ts`; a set used by one area only may sit in
that area's folder.

`tests/architecture/messages.test.mjs` keeps the message files in step with the
code: every message exists in both languages, is defined once in each, in the
file of its namespace, is named by some code, and no key is built from a
template.
`tests/architecture/value-sets.test.mjs` refuses the other ways of writing a
set: an `enum`, a class of static members, and the literals written as a type
(see [Values](code-style.md#values) for what counts as a set).

Per-entry names and guidance are stored in Supabase, not frontend dictionaries.
Runtime display reads stored translations by identity.

The [in-app Help](../src/features/guide/components/GuidePage.tsx) loads the matching English
or Italian topic text. Keep topic coverage aligned between both languages.

New instructions of an activity use the active interface language.
Quantities use the locale’s number formatting. Crop, cultivar, seed-mixture and
mulch labels use the available catalogue translation for their saved reference.
Changing the interface language leaves scheduled instructions as written, along
with checked items and user-entered names. Those of a draft are written again in the
active language when the planner opens, except the lines a person changed.
