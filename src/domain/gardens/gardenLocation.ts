/*
 * Where a garden is: Italy, one of the twelve supported regions and an optional city. The region
 * selects the garden's planting calendar. The database checks the same fields.
 * See docs/catalogues.md, "Calendar and location".
 */

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { english } from '@/shared/i18n/i18n';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { isOneOf } from '@/shared/types/isOneOf';

export const supportedRegions = [
  'IT-21',
  'IT-23',
  'IT-25',
  'IT-32',
  'IT-34',
  'IT-36',
  'IT-42',
  'IT-45',
  'IT-52',
  'IT-55',
  'IT-57',
  'IT-62',
] as const;

export type RegionCode = (typeof supportedRegions)[number];

/** The message that names each region. */
export const regionLabels = {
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
} as const satisfies Record<RegionCode, TranslationKey>;

export type GardenLocation = {
  readonly displayName: string;
  readonly countryCode: 'IT';
  readonly regionCode: RegionCode;
  readonly city?: string;
};

const locationKeys: ReadonlySet<string> = new Set(['displayName', 'countryCode', 'regionCode', 'city']);

// The full name of a place, as it is shown.
const MAX_PLACE_LENGTH = 1000;

export function createRegionLocation(regionCode: string, city = ''): GardenLocation | undefined {
  const name = city.trim();
  if (!isOneOf(supportedRegions, regionCode) || name.length > MAX_NAME_LENGTH) return undefined;
  const region = english(regionLabels[regionCode]);
  return {
    countryCode: 'IT',
    regionCode,
    displayName: name ? `${name}, ${region}` : region,
    ...(name ? { city: name } : {}),
  };
}

export function validGardenLocation(value: unknown): value is GardenLocation {
  if (!value || typeof value !== 'object') return false;
  const location = value as GardenLocation;
  return (
    typeof location.displayName === 'string' &&
    !!location.displayName.trim() &&
    location.displayName.length <= MAX_PLACE_LENGTH &&
    location.countryCode === 'IT' &&
    isOneOf(supportedRegions, location.regionCode) &&
    (location.city === undefined || (typeof location.city === 'string' && location.city.length <= MAX_NAME_LENGTH)) &&
    Object.keys(location).every((key) => locationKeys.has(key))
  );
}
