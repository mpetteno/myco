import type { Translator, TranslationKey } from '@/shared/i18n/i18n';

// The words for the values a reference row stores: planting methods, sunlight,
// feed levels, calendar activities, rotation relationships, mulch categories,
// countries and regions.
const optionKeys: Record<string, TranslationKey> = {
  seed: 'catalogue.option.seed',
  crown: 'catalogue.option.crown',
  bulb: 'catalogue.option.bulb',
  tuber: 'catalogue.option.tuber',
  sucker: 'catalogue.option.sucker',
  offset: 'catalogue.option.offset',
  plant: 'catalogue.option.plant',
  full_sun: 'catalogue.option.full_sun',
  sun_or_part_shade: 'catalogue.option.sun_or_part_shade',
  low: 'catalogue.option.low',
  medium: 'catalogue.option.medium',
  abundant: 'catalogue.option.abundant',
  seedbed_sowing: 'catalogue.option.seedbed_sowing',
  direct_sowing: 'catalogue.option.direct_sowing',
  transplant: 'catalogue.option.transplant',
  harvest: 'catalogue.option.harvest',
  favourable_after: 'catalogue.option.favourable_after',
  avoid_after: 'catalogue.option.avoid_after',
  organic: 'catalogue.option.organic',
  synthetic: 'catalogue.option.synthetic',
  living: 'catalogue.option.living',
  IT: 'catalogue.option.IT',
  'IT-21': 'catalogue.option.IT-21',
  'IT-23': 'catalogue.option.IT-23',
  'IT-25': 'catalogue.option.IT-25',
  'IT-32': 'catalogue.option.IT-32',
  'IT-34': 'catalogue.option.IT-34',
  'IT-36': 'catalogue.option.IT-36',
  'IT-42': 'catalogue.option.IT-42',
  'IT-45': 'catalogue.option.IT-45',
  'IT-52': 'catalogue.option.IT-52',
  'IT-55': 'catalogue.option.IT-55',
  'IT-57': 'catalogue.option.IT-57',
  'IT-62': 'catalogue.option.IT-62',
};

/** A stored option in the reader's language. Any other value is shown as saved. */
export function referenceText(t: Translator, value: string): string {
  return optionKeys[value] ? t(optionKeys[value]) : value;
}
