/*
 * What a catalogue list shows of its entries: those a search finds, in the shown name or in the
 * other texts of an entry, in the reader's language and in the order of the shown names; and the
 * entries before and after the one open, in the order it was opened from. See docs/catalogues.md.
 */

import type { CatalogueDetail } from '@/features/catalogue/types/catalogueView';

/** A search of a list: its text, the reader's language, the name shown and the other texts it looks in. */
export type EntrySearch<Entry> = {
  readonly search: string;
  readonly locale: string;
  /** The name the list shows, which it is sorted by. */
  readonly name: (entry: Entry) => string;
  /** The other texts the search looks in, such as the stored name and the notes. */
  readonly texts: (entry: Entry) => readonly (string | null | undefined)[];
};

/** The entries whose shown name or other texts hold the search, sorted by the shown name. */
export function searchEntries<Entry>(
  entries: readonly Entry[],
  { search, locale, name, texts }: EntrySearch<Entry>,
): Entry[] {
  const query = search.trim().toLocaleLowerCase(locale);
  return entries
    .filter((entry) => [name(entry), ...texts(entry)].some((text) => text?.toLocaleLowerCase(locale).includes(query)))
    .sort((a, b) => name(a).localeCompare(name(b), locale));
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
