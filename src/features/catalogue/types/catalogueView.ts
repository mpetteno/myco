/*
 * What a catalogue section shows: its list, the form of one entry, or a plant's page opened from
 * the list; and the entry a form is open on, with the list it was opened from.
 */

import type { PlantPage } from '@/features/catalogue/plants/types/plantDetail';

/** The entry open in a form (none for a new one), its list in the order shown, and the key that remounts the form. */
export type CatalogueDetail<Entry> = {
  readonly current?: Entry;
  /** The ids of the entries of its list, in the order shown, for the previous and next links. */
  readonly sequence: readonly string[];
  readonly key: string;
};

/** What a catalogue section shows; the list stays mounted behind none of the others. */
export type CatalogueListView<Editor> =
  | { readonly kind: 'list' }
  | { readonly kind: 'editor'; readonly editor: Editor }
  | { readonly kind: 'plant'; readonly page: PlantPage };
