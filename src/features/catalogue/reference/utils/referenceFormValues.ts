/*
 * The reference form's text values and the row saved from them. A rotation rule end is one
 * `kind:id` choice in the form and three columns in the row; an empty name or note saves as empty
 * text, any other empty field as null.
 */

import type { Field, ReferenceRow } from '@/domain/catalogue/referenceModel';

import { isTargetField, targetChoice, targetEnd } from './rotationTargets';

// Fields that save empty text rather than null.
const textKeys = ['notes', 'name'];

/** Each field's starting text: a fixed value, the entry's value, or the only choice of a required field. */
export function initialFormValues(
  fields: readonly Field[],
  fixedValues: Record<string, string>,
  source: ReferenceRow | undefined,
): Record<string, string> {
  return Object.fromEntries(
    fields.map((field) => {
      let value = fixedValues[field.key] ?? source?.[field.key];
      if (isTargetField(field.key) && source && !(field.key in fixedValues))
        value = targetChoice(source, targetEnd(field.key));
      return [field.key, value == null ? emptyValue(field) : String(value)];
    }),
  );
}

/** The row to save from the form's values, in the order of the fields. */
export function referencePayload(fields: readonly Field[], values: Record<string, string>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const field of fields) {
    const value = values[field.key].trim();
    if (isTargetField(field.key)) {
      const end = targetEnd(field.key);
      const [kind, id] = value.split(':');
      payload[`${end}_family_id`] = kind === 'family' ? id : null;
      payload[`${end}_plant_type_id`] = kind === 'plant' ? id : null;
      payload[`${end}_cultivar_id`] = kind === 'cultivar' ? id : null;
    } else payload[field.key] = savedValue(field, value);
  }
  return payload;
}

function emptyValue(field: Field): string {
  return field.required && field.choices?.length === 1 ? field.choices[0] : '';
}

function savedValue(field: Field, value: string): unknown {
  if (value === '') return textKeys.includes(field.key) ? '' : null;
  if (field.type === 'number') return Number(value);
  if (field.type === 'boolean') return value === 'true';
  return value;
}
