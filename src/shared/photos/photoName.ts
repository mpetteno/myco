/*
 * The name each of several photos goes by, in what a screen reader says of it. See
 * docs/activities.md, "Photos".
 */

/** What one of several photos is called: the name of what they are of, with its number when there are more. */
export const photoName = (name: string, index: number, count: number): string =>
  count > 1 && name.trim() ? `${name} (${index + 1})` : name;
