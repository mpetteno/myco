/*
 * Which history entries are a page's own, by number, as far as the store has seen them. Between
 * one page and the next can lie the entries of steps closed since (a menu the next page was
 * opened from), and the browser does not say what is ahead: Forward passes over them to the
 * page after. An entry added drops every one after it, as the browser does. A reload forgets
 * the pages, and Forward then stays on the page. See addressStore.ts and backSteps.ts.
 */

export type PageEntries = {
  /** A page's own entry was seen. */
  readonly seen: (index: number) => void;
  /** An entry was added with this number: the ones from it on are gone. */
  readonly added: (index: number) => void;
  readonly has: (index: number) => boolean;
  /** The first page after an entry. */
  readonly after: (index: number) => number | undefined;
};

export function createPageEntries(): PageEntries {
  let pages: readonly number[] = [];
  return {
    seen(index) {
      if (!pages.includes(index)) pages = [...pages, index].sort((one, other) => one - other);
    },
    added(index) {
      pages = pages.filter((page) => page < index);
    },
    has: (index) => pages.includes(index),
    after: (index) => pages.find((page) => page > index),
  };
}
