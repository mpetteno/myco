/*
 * The reasons a form gives its fields without a prop on each: `CheckedForm` puts them in the
 * scope by the id of the control, and the kit's fields show theirs. An error a screen passes to
 * a field itself comes first.
 */

import { createContext, useContext } from 'react';

/** What is wrong with the fields of a form, worded, by the id of the control. */
export type FieldErrors = ReadonlyMap<string, string>;

export const FieldErrorsScope = createContext<FieldErrors>(new Map());

/** The error of the control `id`: the one its screen gives it, else the one its form found. */
export function useFieldError(id: string, given: string | undefined): string | undefined {
  const found = useContext(FieldErrorsScope).get(id);
  return given ?? found;
}
