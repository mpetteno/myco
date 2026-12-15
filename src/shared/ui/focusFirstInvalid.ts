/*
 * A form that checks its fields itself sets `noValidate`, so the browser does not stop the submit
 * with its own bubble, in its own language. The browser still marks each field it would refuse,
 * and when the app's check refuses the submit, focus goes to the first of them.
 */

/** Focuses the first field of the form that the browser marks invalid, if any. */
export function focusFirstInvalid(form: HTMLFormElement | null): void {
  for (const element of form?.elements ?? []) {
    const field = element as HTMLInputElement;
    if (field.willValidate && !field.validity.valid) {
      field.focus();
      return;
    }
  }
}
