/* A group of the mulch material list. */

import type { MulchType } from '@/domain/catalogue/mulchCatalogue';

/** A section of the material list: a category, or the materials without one. */
export type MulchGroup = {
  readonly id: string;
  readonly name: string;
  /** The living category, which lists the crops grown as living mulch. */
  readonly living: boolean;
  readonly items: readonly MulchType[];
};
