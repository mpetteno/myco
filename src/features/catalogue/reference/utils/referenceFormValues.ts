/*
 * The reference form's text values and the row saved from them. An empty name or note saves as
 * empty text, any other empty field as null.
 */

import type { Field, ReferenceRow } from '@/domain/catalogue/referenceModel';

// Fields that save empty text rather than null.
const textKeys = ['notes', 'name'];

/** Each field's starting text: the entry's value, or the only choice of a required field. */
export function initialFormValues(fields: readonly Field[], source: ReferenceRow | undefined): Record<string, string> {
  return Object.fromEntries(
    fields.map((field) => {
      // The form's columns hold text, numbers and booleans; anything else starts empty.
      const value = source?.[field.key];
      const shown = typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
      return [field.key, shown ? String(value) : emptyValue(field)];
    }),
  );
}

/** The row to save from the form's values, in the order of the fields. */
export function referencePayload(fields: readonly Field[], values: Record<string, string>): Record<string, unknown> {
  return Object.fromEntries(fields.map((field) => [field.key, savedValue(field, values[field.key].trim())]));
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
