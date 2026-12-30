/*
 * The day fields of a care rule's form, each with its label and its limits, in the order they
 * are shown: those of a care, and those of a mulch. See docs/catalogues.md, "Care after planting".
 */

import { MAX_CARE_DAYS, MAX_CARE_REPEAT_DAYS } from '@/domain/catalogue/careRules';
import type { CareRule } from '@/domain/catalogue/referenceTables';
import type { TranslationKey } from '@/shared/i18n/i18n';

/** A field that holds a number of days. */
export type CareDayField = {
  readonly key: keyof Pick<CareRule, 'start_days' | 'repeat_days' | 'end_days' | 'sowing_start_days'>;
  readonly label: TranslationKey;
  readonly min: number;
  readonly max: number;
};

/** The first time, how often the care comes back, and its last day. */
export const careDayFields: readonly CareDayField[] = [
  { key: 'start_days', label: 'catalogue.label.care_start_days', min: 0, max: MAX_CARE_DAYS },
  { key: 'repeat_days', label: 'catalogue.label.care_repeat_days', min: 1, max: MAX_CARE_REPEAT_DAYS },
  { key: 'end_days', label: 'catalogue.label.care_end_days', min: 0, max: MAX_CARE_DAYS },
];

/** The days of a mulch laid loose: how long to wait after a transplant, after a direct sowing, and its last day. */
export const mulchDayFields: readonly CareDayField[] = [
  { key: 'start_days', label: 'catalogue.label.mulch_start_days', min: 0, max: MAX_CARE_DAYS },
  { key: 'sowing_start_days', label: 'catalogue.label.mulch_sowing_start_days', min: 0, max: MAX_CARE_DAYS },
  { key: 'end_days', label: 'catalogue.label.care_end_days', min: 0, max: MAX_CARE_DAYS },
];
