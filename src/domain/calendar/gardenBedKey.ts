/*
 * The one text that names a bed among the beds of several gardens: the work calendar's bed
 * filter holds it, and the beds the filter offers are listed by it.
 */

// A garden's id is a UUID, so the first colon ends it whatever the bed's id holds.
const SEPARATOR = ':';

/** One text for a bed of a garden: the same for the same bed. */
export const gardenBedKey = (gardenId: string, bedId: string): string => `${gardenId}${SEPARATOR}${bedId}`;

/** The garden and the bed a `gardenBedKey` names; null when either is missing. */
export function parseGardenBedKey(key: string): { readonly gardenId: string; readonly bedId: string } | null {
  const at = key.indexOf(SEPARATOR);
  const bedId = key.slice(at + 1);
  return at > 0 && bedId ? { gardenId: key.slice(0, at), bedId } : null;
}
