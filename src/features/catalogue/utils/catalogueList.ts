/*
 * What a catalogue list shows of its entries: those a search finds in the texts of an entry read
 * as one line, in the reader's language and in the order of the shown names; and the
 * entries before and after the one open, in the order it was opened from. See docs/catalogues.md.
 */

import type { CatalogueDetail } from '@/features/catalogue/types/catalogueView';
import { inTextOrder } from '@/shared/i18n/textOrder';

/** A search of a list: its text, the reader's language, the name shown and the other texts it looks in. */
export type EntrySearch<Entry> = {
  readonly search: string;
  readonly locale: string;
  /** The name the list shows, which it is sorted by. */
  readonly name: (entry: Entry) => string;
  /**
   * What the search reads, as one line in this order, so a search may run from one into the
   * next: the stored name, the shown name, the notes and what else the list finds an entry by.
   */
  readonly texts: (entry: Entry) => readonly (string | null | undefined)[];
};

/** The entries whose texts, read as one line, hold the search, sorted by the shown name. */
export function searchEntries<Entry>(
  entries: readonly Entry[],
  { search, locale, name, texts }: EntrySearch<Entry>,
): Entry[] {
  const query = search.trim().toLocaleLowerCase(locale);
  const found = entries.filter((entry) =>
    texts(entry)
      .map((text) => text ?? '')
      .join(' ')
      .toLocaleLowerCase(locale)
      .includes(query),
  );
  return inTextOrder(found, name, locale);
}

/** The entries before and after the one open, in the order its list showed them. */
export function entriesBeside<Entry extends { readonly id: string }>(
  { current, sequence }: CatalogueDetail<Entry>,
  entries: readonly Entry[],
): { readonly previous?: Entry; readonly next?: Entry } {
  const index = current ? sequence.indexOf(current.id) : -1;
  const find = (id: string | undefined) => entries.find((entry) => entry.id === id);
  return {
    previous: index > 0 ? find(sequence[index - 1]) : undefined,
    next: index >= 0 ? find(sequence[index + 1]) : undefined,
  };
}
