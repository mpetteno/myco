/*
 * The options a reference form field offers: its own set of values, the entries of a referenced
 * table, or yes or no. A field with none is typed in.
 */

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { Field, ReferenceTablesWithCrops } from '@/domain/catalogue/referenceModel';
import { referencedRows } from '@/features/catalogue/utils/catalogueColumns';
import type { ReferencedTable } from '@/features/catalogue/utils/catalogueColumns';
import type { Translator } from '@/shared/i18n/i18n';

import { referenceText } from './referenceText';

/** One option of a select field. */
export type FieldChoice = { readonly value: string; readonly label: string };

/** What a field's options are worked out from. */
export type ChoiceSource = {
  readonly data: ReferenceTablesWithCrops;
  readonly t: Translator;
  readonly display: CatalogueText;
};

/** The options of a field, or undefined for a field that is typed in. */
export function referenceFieldChoices(field: Field, source: ChoiceSource): FieldChoice[] | undefined {
  const { t } = source;
  if (field.type === 'boolean')
    return [
      { value: 'true', label: t('catalogue.label.yes') },
      { value: 'false', label: t('catalogue.label.no') },
    ];
  if (field.reference) return referenceChoices(field.reference, source);
  return field.choices?.map((value) => ({ value, label: referenceText(t, value) }));
}

function referenceChoices(table: ReferencedTable, source: ChoiceSource): FieldChoice[] {
  return referencedRows(source.data, table).map((row) => ({
    value: row.id,
    label: source.display.field(table, { id: row.id }, 'name', String(row.name)),
  }));
}
