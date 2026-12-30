/*
 * Telling an object of named values from anything else: the first step of checking a value
 * that arrived as JSON, before its fields are read. A list is not one.
 */

/** Whether `value` is an object, not null and not a list: its fields can then be read and checked. */
export function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
