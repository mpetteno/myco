/*
 * What the crop field hands to the way of picking the layout has: a list under the field on a
 * computer, a page on a phone.
 */

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';

/** What the two ways of picking a crop take: the list under the field and the page of a phone. */
export type CropPickerProps = {
  id: string;
  catalogue: PlantCatalogue;
  /** The crop planted, in words; empty without one. */
  shown: string;
  /** The id of the crop planted; empty without one. */
  chosen: string;
  /** What is wrong with the crop. */
  error?: string;
  /** Takes the id of the crop chosen. */
  onPick: (cropId: string) => void;
};
