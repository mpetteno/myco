# Localization

## Shipped interface languages

The interface ships in English and Italian. Italian covers sign-in, account
settings, garden selection, editors, catalogue, advice, the work calendar and
recorded history. The message catalogue is tested for key and placeholder parity.
Planting, pattern, clearance, split and bed-resize validators use the active
translator in the interface.

The root `I18nProvider` uses the browser language before sign-in. Authenticated
users choose **Menu → Account → Interface language**: **English**, **Italiano** or
**Use browser language**. The Account position keeps this user preference available
from every workspace header without crowding the editor toolbars. The preference
is stored as `auth.users.raw_user_meta_data.ui_language` through the authenticated
Supabase Auth `updateUser` API. It uses the user's own session, preserves other
profile keys, and needs no new table or migration. Supabase persists the updated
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
planting-depth/activity notes and relationship notes. Migration 061 also covers
product content and categories. Relationship lists expose
the same contextual button for saved reason/notes text. Scientific names, codes,
measurements and search inputs do not have translation controls.

The ordinary form edits original names, notes and growing facts. Save a new entry
or changed original text before translating that text; the dialog explains this
and never silently submits the original form. Before editing, it refreshes the
source and independent translation revisions. Inherited guidance can be inspected
without changing the parent plant's translations; save an own override first to
translate it separately.

On supported fields, a preview below the original shows what the active
interface language displays when it differs, including an intentionally empty
translation. Relationship selectors and lists display available translated
family, crop and cultivar names, while saving the selected entry's ID.

Administrators can edit both supported languages. Switching content language
retains both drafts; **Save translations** saves all changed languages for the
entry atomically, closes the dialog and updates displayed labels. Other original
fields and saved plans stay unchanged. A conflict in either language rolls back
the whole request and retains the drafts. An explicit reload discards stale
translation changes. Pending saves block duplicate requests and closing. Closing
a dirty dialog offers Save, Discard and Stay; the original form's unsaved-change
guard remains active afterwards. Dialog forms use a portal and separate scoped
IDs, so they cannot submit the containing entry form or duplicate its field IDs.
Routine loading/saving/success messages are hidden; errors remain visible.

Readers can open the dialog without write controls. Supabase enforces catalogue
administrator access independently of the UI. **Use original text as fallback**
stores null; an intentionally empty translated note remains empty. Names require
1–100 characters and notes allow up to 2000. Additional languages require frontend
registration and an explicit database locale/schema extension. Existing originals,
translations and captured garden/history documents are retained unchanged.

## Supabase storage and rollout

Migrations **038** and **061** define 14 per-entity translation tables with foreign
keys to the original entries and a unique `(entry_id, locale)` key. Deleting a
catalogue entry cascades its translations; saved garden references remain
independent snapshots.

| Original entity | Translatable fields |
| --- | --- |
| Families, crops, cultivars | `name`, `notes` |
| Seed mixtures, mulch materials/categories | `name`, `notes` |
| Calendar profiles | `name`, `notes` |
| Care guidance | `watering_notes` |
| Planting depths, calendar activities, companion/rotation rules | `notes` |
| Products | `name`, `notes` |
| Product categories | `name` |

Each translation has its own revision, the source revision and captured source
fields. Translation writes never change canonical entry revisions. Spacing,
depths, months, percentages, relationships, scientific names, source URLs and
geographic coverage stay shared. A language is separate from a calendar's
region/climate profile.

The read views `catalogue_translation_entries` and `catalogue_translations` use
`security_invoker` and authenticated access. All underlying translation tables
have RLS; anonymous access and direct authenticated writes are denied.
`myco_save_catalogue_translation` checks catalogue-administrator membership and
locks/checks the original revision and the independent translation revision.
`myco_save_catalogue_translations` saves the edited languages atomically.
Unsupported entities/locales/fields and invalid text lengths are rejected.

Migration 039 seeds English and Italian display records from exact source-text
mappings. Migration 081 adds translations for six existing growing-calendar
notes. The backfills preserve existing translations and original growing facts.
New or unmatched source text displays the original until an available
translation applies. See [migration order](deployment.md#apply-the-sql-schema).

The rollout compared all **26 pre-existing public tables**, including complete
garden plans and history, inside the applying transaction; it also checked old
permissions, constraints, RLS policies and function definitions. The transaction
would abort on any difference. Twenty live role/validation/atomicity checks then
ran with rolled-back fixtures, leaving all public table contents unchanged and no
fixtures. Local evidence is retained in `local/MIGRATIONS_038_039_VERIFICATION.json`,
`local/APPLY_MIGRATIONS_038_039.sql` and
`local/VERIFY_MIGRATIONS_038_039.sql` (workspace-only, Git-ignored).

## Frontend display and saved plans

`CatalogueTranslationsProvider` loads both languages after sign-in, independently
of the browser locale, and shares the cache across the catalogue and editors.
Reads paginate with stable entity/entry/language order. Opening **Catalogue
languages** refreshes source revisions after ordinary catalogue edits. Original
text stays readable if the request fails, and the dialog offers a retry.

`useCatalogueText()` resolves labels at render time. Lists/search, planting
selectors, mixed-pattern labels/legends, mulch choices, summaries, seasonal
catalogue names and suggestion display use translations without modifying the
objects used by `snapshotPlant`, mixtures or persisted plans. Scientific names,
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

- `en.ts`: typed fallback catalogue and shared message groups.
- `uiMessages.ts`: paired English and Italian copy for account, garden selection, calendars and history.
- `features/work-calendar/taskWorkMessages.ts`: bilingual generated recap and checklist templates.
- `editorMessages.ts`: English/Italian editor controls.
- `timelineMessages.ts` and `gardenWorkspaceMessages.ts`: Garden inspection, named Drafts, shared calendar, completion/correction forms and checklist controls.
- `plantingValidationMessages.ts`: planting validation feedback.
- `catalogueMessages.ts`: translation-editor/common catalogue controls and Italian catalogue labels.
- `i18n.ts`: registration, fallback and named interpolation.
- `I18nProvider.tsx`: React context and locale resolution.
- `languageMessages.ts`: Account preference and field-dialog messages.
- `UserLanguageProvider.tsx` / `userLanguage.ts`: authenticated account preference, persistence and browser fallback.

Use `const { t, locale } = useI18n()` in components. Keep full sentences in the
catalogue and interpolate named values. Render text as React text, never HTML.
Display-formatted numbers use the resolved locale; numeric input values and
stored centimetres/densities stay unchanged. Pure validators retain English
defaults for non-UI callers. Service errors can carry a typed display key alongside
their English message and conflict flag.

Per-entry names and guidance are stored in Supabase, not frontend dictionaries.
The seed mapping belongs to a database migration; runtime display reads stored
translations by identity. Catalogue source/import provenance remains untouched.

The [in-app Help](../src/features/guide/GuidePage.tsx) loads the matching English
or Italian topic text. Keep topic coverage aligned between both languages.

Newly generated recaps and checklists use the active interface language.
Quantities use the locale’s number formatting. Crop, variety, seed-mixture and
mulch labels use the available catalogue translation for their saved reference.
After generation, the recap and checklist are editable text. Changing the
interface language leaves saved and in-progress instructions as written, along
with checked items and user-entered names. Use the generation control to create
a new version in the active language.
