/*
 * What number fields share. A field's `min` admits the value itself, so a field for an amount
 * that must be above zero takes this small amount as its `min` and the browser refuses 0.
 */

/** The least a field for an amount above zero accepts. */
export const SMALLEST_POSITIVE_AMOUNT = 0.000001;
