/*
 * The order of a list a person reads: by the text shown, as the alphabet of their language has it.
 */

/** The items in the order of the text `textOf` shows of each, in the language `locale`; the list given stays as it is. */
export function inTextOrder<Item>(items: readonly Item[], textOf: (item: Item) => string, locale: string): Item[] {
  return [...items].sort((a, b) => textOf(a).localeCompare(textOf(b), locale));
}
