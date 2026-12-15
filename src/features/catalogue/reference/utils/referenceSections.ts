/*
 * The reference tables the shared editor lists and edits. Care guidance, sowing depths, calendar
 * entries and rotation rules are edited in the crop editor instead.
 */

/** A table the shared reference editor lists and edits. */
export type SharedReferenceTable = 'plant_cultivars' | 'mulch_categories' | 'calendar_profiles' | 'calendar_coverage';

/** Whether a table's values may be inherited, so its screen explains the inheritance: a cultivar's, from its crop. */
export function showsInheritance(table: SharedReferenceTable): boolean {
  return table === 'plant_cultivars';
}
