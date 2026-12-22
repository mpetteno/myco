/*
 * Comparing two values of plain data, the kind JSON can hold, by what they hold: a saved row with
 * its edited copy, a stored document with the one on screen.
 */

import { isObject } from './isObject';

/**
 * Whether `a` and `b` hold the same data: lists item by item, objects field by field in any order.
 * A field set to `undefined` counts as missing, as it does once the value is saved as JSON.
 */
export function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b))
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, i) => sameData(item, b[i]));
  if (!isObject(a) || !isObject(b)) return false;
  const fields = definedFields(a);
  return fields.length === definedFields(b).length && fields.every((key) => sameData(a[key], b[key]));
}

// The fields of `value` that hold something.
function definedFields(value: Readonly<Record<string, unknown>>): string[] {
  return Object.keys(value).filter((key) => value[key] !== undefined);
}
