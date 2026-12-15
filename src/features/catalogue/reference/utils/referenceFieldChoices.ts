/*
 * The options a reference form field offers: its own set of values, the entries of a referenced
 * table (a crop's cultivars only), yes or no, or every family, cultivar and crop for a rotation
 * rule end. A field with none is typed in.
 */

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { Field, ReferenceData } from '@/domain/catalogue/referenceModel';
import type { Translator } from '@/shared/i18n/i18n';

import { referenceText } from './referenceText';
import { isTargetField } from './rotationTargets';

// What a rotation rule end may name, in the order the options list them.
const targets = [
  { entity: 'plant_families', kind: 'family', label: 'catalogue.label.family' },
  { entity: 'plant_cultivars', kind: 'cultivar', label: 'catalogue.label.cultivar' },
  { entity: 'plant_types', kind: 'plant', label: 'catalogue.label.crop' },
] as const;

/** One option of a select field. */
export type FieldChoice = { readonly value: string; readonly label: string };

/** What a field's options are worked out from. */
export type ChoiceSource = {
  readonly data: ReferenceData;
  /** The form's current values; a cultivar list follows the chosen crop. */
  readonly values: Record<string, string>;
  readonly t: Translator;
  readonly display: CatalogueText;
};

/** The options of a field, or undefined for a field that is typed in. */
export function referenceFieldChoices(field: Field, source: ChoiceSource): FieldChoice[] | undefined {
  const { t } = source;
  if (isTargetField(field.key)) return targetChoices(source);
  if (field.type === 'boolean')
    return [
      { value: 'true', label: t('catalogue.label.yes') },
      { value: 'false', label: t('catalogue.label.no') },
    ];
  if (field.reference) return referenceChoices(field.reference, source);
  return field.choices?.map((value) => ({ value, label: referenceText(t, value) }));
}

function referenceChoices(table: NonNullable<Field['reference']>, source: ChoiceSource): FieldChoice[] {
  return source.data[table]
    .filter((row) => table !== 'plant_cultivars' || row.plant_type_id === source.values.plant_type_id)
    .map((row) => ({ value: row.id, label: source.display.field(table, { id: row.id }, 'name', String(row.name)) }));
}

function targetChoices({ data, t, display }: ChoiceSource): FieldChoice[] {
  return targets.flatMap(({ entity, kind, label }) =>
    data[entity].map((row) => ({
      value: `${kind}:${row.id}`,
      label: `${display.field(entity, { id: row.id, version: row.version }, 'name', String(row.name))} · ${t(label)}`,
    })),
  );
}
