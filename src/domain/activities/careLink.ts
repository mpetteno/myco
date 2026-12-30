/*
 * The care that a care activity carries out: the care rule of the catalogue as first written,
 * whatever version of it each crop follows, the crops it is done for and the areas of the
 * activity's bed it is done on. Said when the activity is added, and kept: the rule may have left
 * the catalogue since. The database checks the same (`private.valid_care_link`).
 * See docs/activities.md, "Care after planting".
 */

import { isObject } from '@/shared/types/isObject';

/** The most crops, and the most areas, one care activity is done for. */
export const MAX_CARE_LINK_IDS = 200;

export type CareLink = {
  /** The care rule as first written: the one a crop's or a cultivar's own version replaces. */
  readonly ruleId: string;
  readonly cropIds: readonly string[];
  readonly areaIds: readonly string[];
  /** Set for the second step of a care done in two, such as uncovering what was covered. */
  readonly step?: 2;
};

/** Whether a stored value says which care an activity carries out. */
export function validCareLink(value: unknown): value is CareLink {
  if (!isObject(value) || typeof value.ruleId !== 'string') return false;
  return [value.cropIds, value.areaIds].every(isIdList) && (value.step === undefined || value.step === 2);
}

function isIdList(value: unknown): boolean {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_CARE_LINK_IDS) return false;
  return value.every((id) => typeof id === 'string' && id.length > 0);
}
