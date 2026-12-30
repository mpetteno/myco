/*
 * Telling a field of a form from its other elements by what it has, not by its class: a form
 * drawn in another window, as a test draws one, has classes of its own.
 */

/** A field of a form that the browser checks, and that the person can be sent to. */
export type FormControl = HTMLElement & { readonly willValidate: boolean; readonly validity: ValidityState };

/** Whether `item` is a field the browser checks. */
export function isFormControl(item: unknown): item is FormControl {
  return typeof item === 'object' && item !== null && 'willValidate' in item && 'validity' in item && 'focus' in item;
}
