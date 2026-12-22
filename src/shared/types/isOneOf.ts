/*
 * Telling a value of a list from any other value. A select, an address or a saved row hands
 * over text, or anything at all; this is how it becomes one of the app's own values, where a
 * cast would only claim it.
 */

/** Whether `value` is one of `values`. Where it is, the compiler knows it by the list's type. */
export function isOneOf<const T>(values: readonly T[], value: unknown): value is T {
  return values.some((item) => item === value);
}

/** The one of `values` a select chose, or '' for its "any" option and for any other text. */
export function oneOfOrAny<const T>(values: readonly T[], value: unknown): T | '' {
  return isOneOf(values, value) ? value : '';
}
