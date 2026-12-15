/*
 * Where a garden is: Italy, one of the twelve supported regions and an optional city. The region
 * selects the garden's planting calendar. The database checks the same fields.
 * See docs/catalogues.md, "Calendar and location".
 */

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { english } from '@/shared/i18n/i18n';
import type { TranslationKey } from '@/shared/i18n/i18n';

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
  readonly countryCode: string;
  readonly regionCode: string;
  readonly city?: string;
  // Retain existing resolved locations and allow exact geocoding in the future.
  readonly enteredLocation?: string;
  readonly latitude?: number;
  readonly longitude?: number;
};

// The full name of a place, as it is shown.
const MAX_PLACE_LENGTH = 1000;

/** What a person typed to find a place. */
export const MAX_ENTERED_LOCATION_LENGTH = 500;
const MAX_LATITUDE_DEGREES = 90;
const MAX_LONGITUDE_DEGREES = 180;

export function createRegionLocation(regionCode: string, city = ''): GardenLocation | undefined {
  const name = city.trim();
  if (!supportedRegions.some((region) => region === regionCode) || name.length > MAX_NAME_LENGTH) return undefined;
  const region = english(regionLabels[regionCode as RegionCode]);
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
  if (
    typeof location.displayName !== 'string' ||
    !location.displayName.trim() ||
    location.displayName.length > MAX_PLACE_LENGTH ||
    location.countryCode !== 'IT' ||
    !supportedRegions.some((region) => region === location.regionCode) ||
    (location.city !== undefined && (typeof location.city !== 'string' || location.city.length > MAX_NAME_LENGTH)) ||
    (location.enteredLocation !== undefined &&
      (typeof location.enteredLocation !== 'string' ||
        !location.enteredLocation.trim() ||
        location.enteredLocation.length > MAX_ENTERED_LOCATION_LENGTH))
  )
    return false;
  if (location.latitude !== undefined || location.longitude !== undefined) {
    return (
      typeof location.latitude === 'number' &&
      Number.isFinite(location.latitude) &&
      Math.abs(location.latitude) <= MAX_LATITUDE_DEGREES &&
      typeof location.longitude === 'number' &&
      Number.isFinite(location.longitude) &&
      Math.abs(location.longitude) <= MAX_LONGITUDE_DEGREES
    );
  }
  return true;
}
