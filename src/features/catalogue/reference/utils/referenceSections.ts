/*
 * The reference tables the shared editor lists and edits. Care guidance, sowing depths, calendar
 * entries and rotation rules are edited in the crop editor instead.
 */

import type { TranslationKey } from '@/shared/i18n/i18n';

const sharedReferenceTables = [
  'plant_cultivars',
  'mulch_categories',
  'calendar_profiles',
  'calendar_coverage',
] as const;

/** A table the shared reference editor lists and edits. */
export type SharedReferenceTable = (typeof sharedReferenceTables)[number];

/** Whether a table's values may be inherited, so its screen explains the inheritance: a cultivar's, from its crop. */
export function showsInheritance(table: SharedReferenceTable): boolean {
  return table === 'plant_cultivars';
}

/** What the button that adds an entry says, which titles the form of the new entry too. */
export function newReferenceHeading(table: SharedReferenceTable): TranslationKey {
  if (table === 'plant_cultivars') return 'catalogue.addCultivar';
  return table === 'mulch_categories' ? 'catalogue.addMulchCategory' : 'catalogue.addEntry';
}
