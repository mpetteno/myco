/*
 * What a catalogue section shows by itself: its list or the form of one entry; and the entry a
 * form is open on, with the list it was opened from. A plant's page is the catalogue page's
 * (hooks/catalogueBrowsingContext.ts): the section that lists its kind shows it.
 */

/** The entry open in a form (none for a new one), its list in the order shown, and the key that remounts the form. */
export type CatalogueDetail<Entry> = {
  readonly current?: Entry;
  /** The ids of the entries of its list, in the order shown, for the previous and next links. */
  readonly sequence: readonly string[];
  readonly key: string;
};

/** What a catalogue section shows; the list is not mounted behind the form. */
export type CatalogueListView<Editor> =
  | { readonly kind: 'list' }
  | { readonly kind: 'editor'; readonly editor: Editor };
