/* The catalogue field a translation is written for. */

import type { CatalogueEntity, EntryRevision } from '@/domain/catalogue/catalogueTranslation';

export type CatalogueLanguageTarget = {
  /** The table of the entry, if it is saved in one; a calendar's coverage has no text to translate. */
  entity: CatalogueEntity | 'calendar_coverage' | undefined;
  current?: EntryRevision;
  field: string;
  label: string;
  sourceValue: string;
  disabled?: boolean;
  readOnly?: boolean;
  /** The field holds text typed over the translation and not saved yet. */
  unsaved?: boolean;
};
