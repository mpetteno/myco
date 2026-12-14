/*
 * The two ends of a rotation rule, "current" and "previous", each naming one family, crop or
 * cultivar. The database keeps exactly one of the three columns of an end filled.
 */

import type { ReferenceRow } from '@/domain/catalogue/referenceModel';
import { formText } from '@/features/catalogue/plants/utils/cropEditor';

/** The end of a rotation rule a `…_target` field edits. */
export type TargetEnd = 'current' | 'previous';

/** The table a rotation rule end names. */
export type TargetEntity = 'plant_cultivars' | 'plant_families' | 'plant_types';

/** Whether a field edits one end of a rotation rule rather than one column. */
export function isTargetField(key: string): boolean {
  return key.endsWith('_target');
}

/** The end of a rotation rule a `…_target` field edits. */
export function targetEnd(key: string): TargetEnd {
  return key.startsWith('current') ? 'current' : 'previous';
}

/** The table the filled column of one end points into. */
export function targetEntity(row: ReferenceRow, end: TargetEnd): TargetEntity {
  if (row[`${end}_cultivar_id`]) return 'plant_cultivars';
  if (row[`${end}_family_id`]) return 'plant_families';
  return 'plant_types';
}

/** One end as the form's choice value: `cultivar:<id>`, `family:<id>` or `plant:<id>`. */
export function targetChoice(row: ReferenceRow, end: TargetEnd): string {
  const cultivarId = row[`${end}_cultivar_id`];
  if (cultivarId) return `cultivar:${formText(cultivarId)}`;
  const familyId = row[`${end}_family_id`];
  if (familyId) return `family:${formText(familyId)}`;
  return `plant:${formText(row[`${end}_plant_type_id`])}`;
}
