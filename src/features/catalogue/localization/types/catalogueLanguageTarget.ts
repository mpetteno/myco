/* The catalogue field a translation is written for. */

import type { CatalogueEntity } from '@/domain/catalogue/catalogueTranslation';

export type CatalogueLanguageTarget = {
  /** The table of the entry, if it is saved in one; a calendar's coverage has no text to translate. */
  entity: CatalogueEntity | 'calendar_coverage' | undefined;
  current?: { id: string; version: number };
  field: string;
  label: string;
  sourceValue: string;
  disabled?: boolean;
  readOnly?: boolean;
};
