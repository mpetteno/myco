/*
 * Which reference sections hold values that a cultivar inherits from its crop and family, so
 * their screens explain the inheritance.
 */

import type { ReferenceTable } from '@/domain/catalogue/referenceModel';

// Sections whose values a cultivar or crop may inherit.
const inheritingSections: readonly ReferenceTable[] = [
  'plant_cultivars',
  'plant_guidance',
  'plant_depths',
  'plant_calendar_entries',
];

/** Whether a section's values may be inherited, so its screen explains the inheritance. */
export function showsInheritance(table: ReferenceTable): boolean {
  return inheritingSections.includes(table);
}
