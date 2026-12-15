/*
 * Domain data is read-only: a document is changed by building a new one. A function that
 * builds a value step by step holds its own working copy as Mutable<…> and returns it as
 * the read-only type, so the writable view never leaves the function that made the value.
 */

/** `T` as its maker sees it: fields can be set and lists added to. Not deep. */
export type Mutable<T> = {
  -readonly [Key in keyof T]: T[Key] extends readonly (infer Item)[] ? Item[] : T[Key];
};
