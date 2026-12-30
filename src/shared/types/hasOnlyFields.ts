/*
 * Whether a value that arrived as JSON holds only the fields its type names. The caller writes the
 * fields as a record over the type's keys, so the compiler asks for a new field there too.
 */

/** Every field of `T`, to check a value against. */
export type FieldsOf<T> = Readonly<Record<keyof T, true>>;

/** Whether `value` has no field outside `fields`; it may lack some of them. A field left undefined is not there, as in JSON. */
export const hasOnlyFields = (value: object, fields: Readonly<Record<string, true>>): boolean =>
  Object.entries(value).every(([field, held]) => held === undefined || Object.hasOwn(fields, field));
