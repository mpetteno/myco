/*
 * The options a reference form field offers: its own set of values, the entries of a referenced
 * table in the order of their shown names, or yes or no. A field with none is typed in.
 */

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { ReferenceField, ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import { referencedRows } from '@/features/catalogue/utils/catalogueColumns';
import type { ReferencedTable } from '@/features/catalogue/utils/catalogueColumns';
import type { Translator } from '@/shared/i18n/i18n';
import { inTextOrder } from '@/shared/i18n/textOrder';

import { storedOptionText } from './storedOptionText';

/** One option of a select field. */
export type FieldChoice = { readonly value: string; readonly label: string };

/** What a field's options are worked out from. */
export type ChoiceSource = {
  readonly references: ReferenceTablesWithCrops;
  readonly t: Translator;
  readonly locale: string;
  readonly display: CatalogueText;
};

/** The options of a field, or undefined for a field that is typed in. */
export function referenceFieldChoices(field: ReferenceField, source: ChoiceSource): FieldChoice[] | undefined {
  const { t } = source;
  if (field.type === 'boolean')
    return [
      { value: 'true', label: t('catalogue.label.yes') },
      { value: 'false', label: t('catalogue.label.no') },
    ];
  if (field.reference) return referenceChoices(field.reference, source);
  return field.choices?.map((value) => ({ value, label: storedOptionText(t, value) }));
}

function referenceChoices(table: ReferencedTable, source: ChoiceSource): FieldChoice[] {
  const choices = referencedRows(source.references, table).map((row) => ({
    value: row.id,
    label: source.display.field(table, { id: row.id }, 'name', String(row.name)),
  }));
  return inTextOrder(choices, (choice) => choice.label, source.locale);
}
