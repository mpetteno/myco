/* What the product catalogue has open: a product or a category in its form. */

import type { GroundEntry } from '@/features/catalogue/products/utils/groundEntry';

/** The entry open in the form (none for a new one), its group in list order, and the key that remounts the form. */
export type GroundDetail = {
  readonly current?: GroundEntry;
  /** The ids of the entries of its group, for the previous and next links. */
  readonly sequence: readonly string[];
  readonly key: string;
};
