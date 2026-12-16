/*
 * A form that checks its fields itself sets `noValidate`, so the browser does not stop the submit
 * with its own bubble, in its own language. The browser still marks each field it would refuse,
 * a kit field given an `error` is marked `aria-invalid`, and when the app's check refuses the
 * submit, focus goes to the first of them.
 */

import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

type InvalidFocus = { form: RefObject<HTMLFormElement | null>; refuse: () => void };

/** Focuses the first field of the form that the browser or the app marks invalid, if any. */
export function focusFirstInvalid(form: HTMLFormElement | null): void {
  for (const element of form?.elements ?? []) {
    const field = element as HTMLInputElement;
    const refused = field.willValidate && !field.validity.valid;
    if (refused || field.getAttribute('aria-invalid') === 'true') {
      field.focus();
      return;
    }
  }
}

/**
 * For a form that gives its fields their errors: `form` is the form's ref, and `refuse`,
 * called when a submit is refused, focuses the first invalid field once the errors of that
 * submit are drawn. A form that already has a ref, as from `useFormLeave`, passes it.
 */
export function useInvalidFocus(given?: RefObject<HTMLFormElement | null>): InvalidFocus {
  const own = useRef<HTMLFormElement>(null);
  const form = given ?? own;
  const [refusals, setRefusals] = useState(0);
  useEffect(() => {
    if (refusals) focusFirstInvalid(form.current);
  }, [refusals, form]);
  return { form, refuse: () => setRefusals((count) => count + 1) };
}
