/*
 * How the reference catalogue list words its rows: each field's value in the reader's language,
 * a row's title, and the rows a search keeps, sorted by title where the section has names.
 */

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import { referenceSections } from '@/domain/catalogue/referenceModel';
import type { Field, ReferenceData, ReferenceRow, ReferenceTable } from '@/domain/catalogue/referenceModel';
import { formText } from '@/features/catalogue/plants/utils/cropEditor';
import type { Translator } from '@/shared/i18n/i18n';

import { referenceText } from './referenceText';
import { isTargetField, targetEnd, targetEntity } from './rotationTargets';

// Fields whose saved text may have a translation.
const translatedKeys = ['name', 'notes', 'watering_notes'];

/** What the list needs to word the rows of one section. */
export type ReferenceListView = {
  readonly data: ReferenceData;
  readonly section: ReferenceTable;
  readonly t: Translator;
  readonly display: CatalogueText;
  readonly locale: string;
};

/** A field of a row in words: a referenced entry's name, yes or no, an option's word or the saved value. */
export function referenceFieldValue(view: ReferenceListView, field: Field, row: ReferenceRow): string {
  const { section, t, display } = view;
  const value = row[field.key];
  if (field.reference) return referencedName(view, field.reference, value);
  if (isTargetField(field.key)) return targetName(view, field, row);
  if (value === null || value === undefined) return t('catalogue.label.inherit_or_unknown');
  if (typeof value === 'boolean') return t(value ? 'catalogue.label.yes' : 'catalogue.label.no');
  if (field.choices) return referenceText(t, formText(value));
  if (translatedKeys.includes(field.key) && section !== 'calendar_coverage')
    return display.field(section, { id: row.id, version: row.version }, field.key, formText(value));
  return formText(value);
}

/** A row's name, or its first two fields other than the notes when it has none. */
export function referenceRowTitle(view: ReferenceListView, row: ReferenceRow): string {
  const { section, display } = view;
  if (row.name)
    return display.field(
      section === 'calendar_coverage' ? 'calendar_profiles' : section,
      { id: row.id, version: row.version },
      'name',
      formText(row.name),
    );
  return referenceSections[section].fields
    .filter((field) => field.key !== 'notes')
    .slice(0, 2)
    .map((field) => referenceFieldValue(view, field, row))
    .join(' · ');
}

/** The section's rows whose words contain the search, by title where the section has names. */
export function visibleReferenceRows(view: ReferenceListView, search: string): ReferenceRow[] {
  const { data, section, locale } = view;
  const fields = referenceSections[section].fields;
  const query = search.trim().toLocaleLowerCase(locale);
  const rows = data[section].filter((row) =>
    fields
      .map((field) => referenceFieldValue(view, field, row))
      .join(' ')
      .toLocaleLowerCase(locale)
      .includes(query),
  );
  if (fields.some((field) => field.key === 'name')) {
    rows.sort((a, b) => referenceRowTitle(view, a).localeCompare(referenceRowTitle(view, b), locale));
  }
  return rows;
}

function referencedName(view: ReferenceListView, table: NonNullable<Field['reference']>, id: unknown): string {
  const item = view.data[table].find((entry) => entry.id === id);
  return item
    ? view.display.field(table, { id: item.id }, 'name', String(item.name))
    : view.t('catalogue.label.unknown');
}

function targetName(view: ReferenceListView, field: Field, row: ReferenceRow): string {
  const end = targetEnd(field.key);
  const entity = targetEntity(row, end);
  const target = row[`${end}_cultivar_id`] ?? row[`${end}_family_id`] ?? row[`${end}_plant_type_id`];
  const item = view.data[entity].find((entry) => entry.id === target);
  return item
    ? view.display.field(entity, { id: item.id, version: item.version }, 'name', String(item.name))
    : view.t('catalogue.label.unknown');
}
