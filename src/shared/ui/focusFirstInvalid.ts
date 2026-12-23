/*
 * A form that checks its fields itself sets `noValidate`, so the browser does not stop the submit
 * with its own bubble, in its own language. The browser still marks each field it would refuse,
 * a kit field given an `error` is marked `aria-invalid`, and when the app's check refuses the
 * submit, focus goes to the first field the app marked, whose error the person is told, else to
 * the first the browser would refuse. The two can differ: the app snaps a size to its grid where
 * the browser sees a step it refuses.
 */

import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import { isFormControl } from './formControl';

type InvalidFocus = { form: RefObject<HTMLFormElement | null>; refuse: () => void };

/** Focuses the first field of the form, or of the group of fields, that the app marks invalid, else the first the browser would refuse, if any. */
export function focusFirstInvalid(form: HTMLFormElement | HTMLFieldSetElement | null): void {
  const fields = [...(form?.elements ?? [])].filter(isFormControl);
  const field =
    fields.find((item) => item.getAttribute('aria-invalid') === 'true') ??
    fields.find((item) => item.willValidate && !item.validity.valid);
  // A field in a closed part cannot take the focus.
  for (let part = closedPart(field); part; part = closedPart(part)) part.open = true;
  field?.focus();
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

const closedPart = (element: Element | undefined) => element?.closest<HTMLDetailsElement>('details:not([open])');
