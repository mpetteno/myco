/*
 * How the reference catalogue list words its rows: each field's value in the reader's language,
 * a row's title, and the rows a search keeps, sorted by title where the section has names.
 */

import { isTranslatableCatalogueField } from '@/domain/catalogue/catalogueTranslation';
import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import { referenceSections } from '@/domain/catalogue/referenceTables';
import type { ReferenceField, ReferenceTablesWithCrops, ReferenceRow } from '@/domain/catalogue/referenceTables';
import { formText } from '@/features/catalogue/plants/utils/cropEditor';
import { referencedRows } from '@/features/catalogue/utils/catalogueColumns';
import type { ReferencedTable } from '@/features/catalogue/utils/catalogueColumns';
import type { Translator } from '@/shared/i18n/i18n';
import { inTextOrder } from '@/shared/i18n/textOrder';
import { isTextList } from '@/shared/supabase/rows';

import type { SharedReferenceTable } from './referenceSections';
import { storedOptionText } from './storedOptionText';

/** What the list needs to word the rows of one section. */
export type ReferenceListView = {
  readonly references: ReferenceTablesWithCrops;
  readonly section: SharedReferenceTable;
  readonly t: Translator;
  readonly display: CatalogueText;
  readonly locale: string;
};

/** A row's name, or its first two fields other than the notes when it has none. */
export function referenceRowTitle(view: ReferenceListView, row: ReferenceRow): string {
  if (row.name) return inLanguage(view, row, 'name', formText(row.name));
  return referenceSections[view.section].fields
    .filter((field) => field.key !== 'notes')
    .slice(0, 2)
    .map((field) => referenceFieldValue(view, field, row))
    .join(' · ');
}

/**
 * The section's rows whose words contain the search, by title where the section has names. With
 * `cropId`, only the cultivars of that crop; a crop that is gone narrows nothing.
 */
export function visibleReferenceRows(view: ReferenceListView, search: string, cropId = ''): ReferenceRow[] {
  const { references, section, locale } = view;
  const fields = referenceSections[section].fields;
  const query = search.trim().toLocaleLowerCase(locale);
  const narrowed = section === 'plant_cultivars' && references.plantCatalogue.crops.some((crop) => crop.id === cropId);
  const rows = sectionRows(references, section).filter(
    (row) =>
      (!narrowed || row.crop_id === cropId) &&
      fields
        .map((field) => referenceFieldValue(view, field, row))
        .join(' ')
        .toLocaleLowerCase(locale)
        .includes(query),
  );
  return fields.some((field) => field.key === 'name')
    ? inTextOrder(rows, (row) => referenceRowTitle(view, row), locale)
    : rows;
}

// The rows a section lists, under their column names: its cultivars come from the plant catalogue.
function sectionRows(references: ReferenceTablesWithCrops, section: SharedReferenceTable): readonly ReferenceRow[] {
  return section === 'plant_cultivars' ? referencedRows(references, section) : references[section];
}

function referencedName(view: ReferenceListView, table: ReferencedTable, id: unknown): string {
  const item = referencedRows(view.references, table).find((entry) => entry.id === id);
  return item
    ? view.display.field(table, { id: item.id }, 'name', String(item.name))
    : view.t('catalogue.label.unknown');
}

// A field of a row in words: a referenced entry's name, yes or no, an option's word or the saved value.
function referenceFieldValue(view: ReferenceListView, field: ReferenceField, row: ReferenceRow): string {
  const { t } = view;
  const value = row[field.key];
  if (field.reference) return referencedName(view, field.reference, value);
  if (value === null || value === undefined) return t('catalogue.label.inherit_or_unknown');
  if (typeof value === 'boolean') return t(value ? 'catalogue.label.yes' : 'catalogue.label.no');
  // The search reads these words, so a list keeps the comma a person types between its items.
  if (field.type === 'list') return isTextList(value) ? value.join(', ') : '';
  if (field.choices) return storedOptionText(t, formText(value));
  return inLanguage(view, row, field.key, formText(value));
}

// A field's saved text, in the reader's language where the section's field has a translation.
function inLanguage({ section, display }: ReferenceListView, row: ReferenceRow, key: string, saved: string): string {
  if (!isTranslatableCatalogueField(section, key)) return saved;
  return display.field(section, { id: row.id, version: row.version }, key, saved);
}
