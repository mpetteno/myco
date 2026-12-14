/* What the mulch catalogue has open: a material in its form, and a group of the list. */

import type { MulchType } from '@/domain/catalogue/mulchCatalogue';

/** The material open in the form, the list it was opened from and the key that remounts the form. */
export type MulchEditing = {
  readonly current?: MulchType;
  /** The ids of the materials of its group, in list order, for the previous and next links. */
  readonly sequence?: readonly string[];
  readonly formKey: string;
};

/** A section of the material list: a category, or the materials without one. */
export type MulchGroup = {
  readonly id: string;
  readonly name: string;
  /** The living category, which lists the crops grown as living mulch. */
  readonly living: boolean;
  readonly items: readonly MulchType[];
};
