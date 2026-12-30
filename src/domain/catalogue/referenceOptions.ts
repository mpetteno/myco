/*
 * The fixed choices of the reference catalogue: each list of stored values, its
 * type, and the message that names each value. See docs/localization.md, "A
 * value names its message through a table".
 */

import type { TranslationKey } from '@/shared/i18n/i18n';

export const plantingMethods = ['seed', 'crown', 'bulb', 'tuber', 'sucker', 'offset', 'plant'] as const;
export type PlantingMethod = (typeof plantingMethods)[number];

/** The message that names each way of planting. */
export const plantingMethodLabels = {
  seed: 'catalogue.option.seed',
  crown: 'catalogue.option.crown',
  bulb: 'catalogue.option.bulb',
  tuber: 'catalogue.option.tuber',
  sucker: 'catalogue.option.sucker',
  offset: 'catalogue.option.offset',
  plant: 'catalogue.option.plant',
} as const satisfies Record<PlantingMethod, TranslationKey>;

export const calendarActivities = ['seedbed_sowing', 'direct_sowing', 'transplant', 'harvest'] as const;
export type CalendarActivity = (typeof calendarActivities)[number];

/** The message that names each activity of the growing calendar. */
export const calendarActivityLabels = {
  seedbed_sowing: 'catalogue.option.seedbed_sowing',
  direct_sowing: 'catalogue.option.direct_sowing',
  transplant: 'catalogue.option.transplant',
  harvest: 'catalogue.option.harvest',
} as const satisfies Record<CalendarActivity, TranslationKey>;

export const sunRequirements = ['full_sun', 'sun_or_part_shade'] as const;
export type SunRequirement = (typeof sunRequirements)[number];

/** The message that names each need for sun. */
export const sunRequirementLabels = {
  full_sun: 'catalogue.option.full_sun',
  sun_or_part_shade: 'catalogue.option.sun_or_part_shade',
} as const satisfies Record<SunRequirement, TranslationKey>;

export const feedLevels = ['low', 'medium', 'abundant'] as const;
export type FeedLevel = (typeof feedLevels)[number];

/** The message that names each level of organic feed. */
export const feedLevelLabels = {
  low: 'catalogue.option.low',
  medium: 'catalogue.option.medium',
  abundant: 'catalogue.option.abundant',
} as const satisfies Record<FeedLevel, TranslationKey>;

export const rotationRelationships = ['favourable_after', 'avoid_after'] as const;
export type RotationRelationship = (typeof rotationRelationships)[number];

/** The message that names each rotation relationship. */
export const rotationRelationshipLabels = {
  favourable_after: 'catalogue.option.favourable_after',
  avoid_after: 'catalogue.option.avoid_after',
} as const satisfies Record<RotationRelationship, TranslationKey>;

export const careKinds = ['feeding', 'treatment', 'protection', 'plant_work', 'mulch'] as const;
export type CareKind = (typeof careKinds)[number];

/** The message that names each kind of care after planting. */
export const careKindLabels = {
  feeding: 'catalogue.option.feeding',
  treatment: 'catalogue.option.treatment',
  protection: 'catalogue.option.protection',
  plant_work: 'catalogue.option.plant_work',
  mulch: 'catalogue.option.mulch',
} as const satisfies Record<CareKind, TranslationKey>;

/** What a mulch rule says of mulching its crop: do it, do as you like, or better not. */
export const mulchAdvices = ['advised', 'optional', 'avoid'] as const;
export type MulchAdvice = (typeof mulchAdvices)[number];

/** The message that names each advice on mulching. */
export const mulchAdviceLabels = {
  advised: 'catalogue.option.advised',
  optional: 'catalogue.option.optional',
  avoid: 'catalogue.option.avoid',
} as const satisfies Record<MulchAdvice, TranslationKey>;

/** What a mulch is laid as: a loose material around the plants, or a sheet under them. */
export const mulchForms = ['loose', 'sheet'] as const;
export type MulchForm = (typeof mulchForms)[number];

/** The message that names each way a mulch is laid. */
export const mulchFormLabels = {
  loose: 'catalogue.option.loose',
  sheet: 'catalogue.option.sheet',
} as const satisfies Record<MulchForm, TranslationKey>;

export const mulchCategoryCodes = ['organic', 'synthetic', 'living'] as const;
export type MulchCategoryCode = (typeof mulchCategoryCodes)[number];

/** The message that names each mulch category. */
export const mulchCategoryLabels = {
  organic: 'catalogue.option.organic',
  synthetic: 'catalogue.option.synthetic',
  living: 'catalogue.option.living',
} as const satisfies Record<MulchCategoryCode, TranslationKey>;

export const supportedCountries = ['IT'] as const;

/** The message that names each country. */
export const countryLabels = {
  IT: 'catalogue.option.IT',
} as const satisfies Record<(typeof supportedCountries)[number], TranslationKey>;
