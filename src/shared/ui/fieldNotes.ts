/*
 * What a kit field shows under its control, and the attributes that tie the control to it.
 * `Field` draws the hint and the error with the ids this module names.
 */

/** What a kit field can show under its control. */
export type FieldNotes = {
  /** An explanation that stays under the control. */
  hint?: string;
  /** What is wrong with the value. While it has text the control is marked invalid. */
  error?: string;
};

// What the control's own attributes say about its description and validity.
type Given = {
  'aria-describedby'?: string;
  'aria-invalid'?: boolean | 'true' | 'false' | 'grammar' | 'spelling';
};

/** The id of the hint of the control `id`. */
export const hintId = (id: string): string => `${id}-hint`;

/** The id of the error of the control `id`. */
export const errorId = (id: string): string => `${id}-error`;

/**
 * The attributes that tie the control `id` to its hint and its error. What the caller names
 * as a description stays, in front; without an error its own `aria-invalid` stays too.
 */
export function describedBy(id: string, { hint, error }: FieldNotes, given: Given): Given {
  const ids = [given['aria-describedby'], hint && hintId(id), error && errorId(id)].filter(Boolean);
  return {
    'aria-describedby': ids.length ? ids.join(' ') : undefined,
    'aria-invalid': error ? true : given['aria-invalid'],
  };
}
