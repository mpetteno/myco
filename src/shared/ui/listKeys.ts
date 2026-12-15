/*
 * Keys for a list whose items have no id of their own. React matches an item to what it drew
 * before by its key. The position in the list is not a key: when an item is added or removed,
 * those after it would be taken for one another. The text of an item is, as long as two items
 * with the same text are told apart.
 */

/** Each item with a key made from its text. A text that comes again is numbered, so no key repeats. */
export function keyedByText<T>(items: readonly T[], text: (item: T) => string): { key: string; item: T }[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const own = text(item);
    const count = (seen.get(own) ?? 0) + 1;
    seen.set(own, count);
    return { key: count === 1 ? own : `${own} #${count}`, item };
  });
}
