/*
 * The reference catalogue: care guidance, planting depths, calendars and rotation rules, as rows
 * under the database's column names, and the fields each table shows in its form. A variety
 * overrides its crop one value at a time: what it leaves empty comes from the crop.
 * See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import { DATABASE_INTEGER_MAX } from '@/domain/fieldLimits';
import { supportedRegions } from '@/domain/gardens/gardenLocation';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { FULL_PERCENT } from '@/shared/units/percent';

import { moonPreferences } from './catalogue';
import type { Catalogue } from './catalogue';
import {
  calendarActivities,
  type CalendarActivity,
  type FeedLevel,
  feedLevels,
  mulchCategoryCodes,
  type MulchCategoryCode,
  type PlantingMethod,
  plantingMethods,
  type RotationRelationship,
  rotationRelationships,
  type SunRequirement,
  sunRequirements,
  supportedCountries,
} from './referenceOptions';

const referenceTables = [
  'plant_cultivars',
  'plant_guidance',
  'plant_depths',
  'calendar_profiles',
  'calendar_coverage',
  'plant_calendar_entries',
  'rotation_rules',
  'mulch_categories',
] as const;

export type ReferenceTable = (typeof referenceTables)[number];

/** A row of any reference table, as the generic editors and the translations handle it. */
export type ReferenceRow = { readonly id: string; readonly version: number; readonly [key: string]: unknown };

// Every reference row has these; type aliases, not interfaces, so each row is still a ReferenceRow.
type Revision = { readonly id: string; readonly version: number };

/** Whose a guidance row is: a crop's, or one of its varieties' when `cultivar_id` is set. */
export type GuidanceOwner = { readonly crop_id: string; readonly cultivar_id: string | null };

export type CareGuidance = Revision &
  GuidanceOwner & {
    readonly sun_requirement: SunRequirement | null;
    readonly tolerates_shade: boolean | null;
    readonly rotation_years: number | null;
    readonly organic_feed_level: FeedLevel | null;
    readonly feed_in_planting_hole: boolean | null;
    readonly monthly_feed: boolean | null;
    readonly reduce_water_before_harvest: boolean | null;
    readonly stop_water_before_harvest: boolean | null;
    readonly watering_notes: string | null;
    readonly seedbed_transplant_min_days: number | null;
    readonly seedbed_transplant_max_days: number | null;
    readonly seedbed_survival_percent: number | null;
    /** The product category a bed preparation uses for this crop, in place of the one its kind names. */
    readonly preparation_category_id: string | null;
  };

export type PlantDepth = Revision &
  GuidanceOwner & { readonly planting_method: PlantingMethod; readonly depth_cm: number; readonly notes: string };

export type CalendarProfile = Revision & { readonly name: string; readonly code: string; readonly notes: string };

export type CalendarCoverage = Revision & {
  readonly calendar_profile_id: string;
  readonly country_code: string;
  readonly region_code: string;
};

export type PlantCalendarEntry = Revision &
  GuidanceOwner & {
    readonly calendar_profile_id: string;
    readonly activity: CalendarActivity;
    readonly planting_method: PlantingMethod;
    readonly notes: string;
  };

export type CalendarWindow = Revision & {
  readonly calendar_entry_id: string;
  readonly start_month: number;
  readonly end_month: number;
};

export type RotationRule = Revision & {
  readonly current_family_id: string | null;
  readonly current_crop_id: string | null;
  readonly current_cultivar_id: string | null;
  readonly previous_family_id: string | null;
  readonly previous_crop_id: string | null;
  readonly previous_cultivar_id: string | null;
  readonly relationship: RotationRelationship;
  readonly notes: string;
};

/** A mulch category as the shared editor edits it; the mulch catalogue reads its own (mulchCatalogue.ts). */
export type MulchCategoryRow = Revision & {
  readonly code: MulchCategoryCode;
  readonly name: string;
  readonly notes: string;
};

/**
 * The reference catalogue: its tables, and the plant catalogue whose crops and varieties they
 * describe, read once by its own query (queries.ts). Crops, families and varieties are read there
 * only.
 */
export type ReferenceData = {
  readonly plants: Catalogue;
  readonly plant_guidance: readonly CareGuidance[];
  readonly plant_depths: readonly PlantDepth[];
  readonly calendar_profiles: readonly CalendarProfile[];
  readonly calendar_coverage: readonly CalendarCoverage[];
  readonly plant_calendar_entries: readonly PlantCalendarEntry[];
  readonly rotation_rules: readonly RotationRule[];
  readonly mulch_categories: readonly MulchCategoryRow[];
  readonly calendar_windows: readonly CalendarWindow[];
  readonly isAdmin: boolean;
};

/** How long a seedling grows in the seedbed before it is transplanted, in days. */
export type GrowingDays = { readonly minDays: number; readonly maxDays: number };

export type Field = {
  readonly key: string;
  /** The message that names the field. */
  readonly label: TranslationKey;
  readonly type?: 'number' | 'boolean' | 'text' | 'choice';
  readonly required?: boolean;
  readonly reference?: 'crops' | 'plant_cultivars' | 'calendar_profiles';
  readonly choices?: readonly string[];
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
};

const crop: Field = { key: 'crop_id', label: 'catalogue.label.crop', required: true, reference: 'crops' };

const cultivar: Field = { key: 'cultivar_id', label: 'catalogue.label.cultivar', reference: 'plant_cultivars' };

const notes: Field = { key: 'notes', label: 'catalogue.label.notes' };

const name: Field = { key: 'name', label: 'catalogue.label.name', required: true };

const spacing: Field[] = [
  { key: 'plant_spacing_cm', label: 'catalogue.label.plant_spacing_cm', type: 'number', min: 0.01 },
  { key: 'row_spacing_cm', label: 'catalogue.label.row_spacing_cm', type: 'number', min: 0.01 },
  { key: 'border_distance_cm', label: 'catalogue.label.minimum_border_distance_cm', type: 'number', min: 5, step: 5 },
];

const moonPreferenceField: Field = {
  key: 'moon_preference',
  label: 'planning.moonPreference',
  choices: moonPreferences,
};

export const seedbedGrowingDayKeys = ['seedbed_transplant_min_days', 'seedbed_transplant_max_days'] as const;

export const seedbedSurvivalKey = 'seedbed_survival_percent';

/** Percent of seeds expected to give a seedling when the catalogue gives no figure. */
export const DEFAULT_SEEDBED_SURVIVAL = 80;

const method: Field = {
  key: 'planting_method',
  label: 'catalogue.label.planting_method',
  choices: plantingMethods,
  required: true,
};

export const referenceSections: Record<ReferenceTable, { label: TranslationKey; fields: readonly Field[] }> = {
  plant_cultivars: {
    label: 'catalogue.label.cultivars',
    fields: [
      crop,
      name,
      notes,
      ...spacing,
      moonPreferenceField,
      { key: 'living_mulch_enabled', label: 'catalogue.label.can_be_used_as_living_mulch', type: 'boolean' },
    ],
  },
  plant_guidance: {
    label: 'catalogue.label.care_guidance',
    fields: [
      crop,
      cultivar,
      { key: 'sun_requirement', label: 'catalogue.label.sunlight', choices: sunRequirements },
      { key: 'tolerates_shade', label: 'catalogue.label.tolerates_shade', type: 'boolean' },
      { key: 'rotation_years', label: 'catalogue.label.rotation_interval_years', type: 'number', min: 1, step: 1 },
      {
        key: 'organic_feed_level',
        label: 'catalogue.label.organic_feed_level',
        choices: feedLevels,
      },
      yesOrNo('feed_in_planting_hole', 'catalogue.label.feed_in_planting_hole'),
      yesOrNo('monthly_feed', 'catalogue.label.monthly_feeding'),
      yesOrNo('reduce_water_before_harvest', 'catalogue.label.reduce_water_before_harvest'),
      yesOrNo('stop_water_before_harvest', 'catalogue.label.stop_water_before_harvest'),
      { key: 'watering_notes', label: 'catalogue.label.watering_notes' },
      { key: seedbedGrowingDayKeys[0], label: 'planning.seedbedGrowingMinDays', type: 'number', min: 1, step: 1 },
      { key: seedbedGrowingDayKeys[1], label: 'planning.seedbedGrowingMaxDays', type: 'number', min: 1, step: 1 },
      { key: seedbedSurvivalKey, label: 'planning.seedbedSurvivalPercent', type: 'number', min: 1, max: 100, step: 1 },
    ],
  },
  plant_depths: {
    label: 'catalogue.label.planting_depths',
    fields: [
      crop,
      cultivar,
      method,
      { key: 'depth_cm', label: 'catalogue.label.depth_cm', type: 'number', min: 0.01, required: true },
      notes,
    ],
  },
  calendar_profiles: {
    label: 'catalogue.label.calendars',
    fields: [name, { key: 'code', label: 'catalogue.label.calendar_identifier', required: true }, notes],
  },
  calendar_coverage: {
    label: 'catalogue.label.calendar_coverage',
    fields: [
      { key: 'calendar_profile_id', label: 'catalogue.label.calendar', reference: 'calendar_profiles', required: true },
      { key: 'country_code', label: 'catalogue.label.country', choices: supportedCountries, required: true },
      {
        key: 'region_code',
        label: 'catalogue.label.region',
        choices: supportedRegions,
        required: true,
      },
    ],
  },
  plant_calendar_entries: {
    label: 'catalogue.label.growing_calendar',
    fields: [
      crop,
      cultivar,
      { key: 'calendar_profile_id', label: 'catalogue.label.calendar', required: true, reference: 'calendar_profiles' },
      {
        key: 'activity',
        label: 'catalogue.label.activity',
        required: true,
        choices: calendarActivities,
      },
      method,
      notes,
    ],
  },
  rotation_rules: {
    label: 'catalogue.label.rotation_rules',
    fields: [
      { key: 'current_target', label: 'catalogue.label.current_crop_or_family', required: true },
      { key: 'previous_target', label: 'catalogue.label.previous_crop_or_family', required: true },
      {
        key: 'relationship',
        label: 'catalogue.label.relationship',
        choices: rotationRelationships,
        required: true,
      },
      notes,
    ],
  },
  mulch_categories: {
    label: 'catalogue.label.mulch_categories',
    fields: [
      name,
      { key: 'code', label: 'catalogue.label.category', choices: mulchCategoryCodes, required: true },
      notes,
    ],
  },
};

export function effectiveGuidance(data: ReferenceData, cropId: string, cultivarId?: string): Record<string, unknown> {
  const base = data.plant_guidance.find((row) => row.crop_id === cropId && !row.cultivar_id) ?? {};
  const overrides = data.plant_guidance.find((row) => row.cultivar_id === cultivarId && cultivarId) ?? {};
  return { ...base, ...Object.fromEntries(Object.entries(overrides).filter(([, value]) => value !== null)) };
}

export function validSeedbedSurvival(values: Record<string, string>): boolean {
  const value = values[seedbedSurvivalKey]?.trim();
  return !value || validSurvivalPercent(Number(value));
}

export function seedbedSurvivalPercent(data: ReferenceData | null, cropId: string, cultivarId?: string): number {
  const value = data && effectiveGuidance(data, cropId, cultivarId)[seedbedSurvivalKey];
  return validSurvivalPercent(value) ? value : DEFAULT_SEEDBED_SURVIVAL;
}

export function validSeedbedGrowingDays(values: Record<string, string>): boolean {
  const [min, max] = seedbedGrowingDayKeys.map((key) => values[key]?.trim() ?? '');
  return (!min && !max) || !!growingDaysRange(Number(min), Number(max));
}

export function seedbedGrowingDays(data: ReferenceData, cropId: string, cultivarId?: string): GrowingDays | undefined {
  const guidance = effectiveGuidance(data, cropId, cultivarId);
  return growingDaysRange(guidance[seedbedGrowingDayKeys[0]], guidance[seedbedGrowingDayKeys[1]]);
}

/** A variety's entry replaces its crop's for the same activity and method; the crop's other entries still apply. */
export function effectiveCalendar(
  data: ReferenceData,
  cropId: string,
  profileId: string,
  cultivarId?: string,
): PlantCalendarEntry[] {
  const rows = data.plant_calendar_entries.filter(
    (row) => row.calendar_profile_id === profileId && row.crop_id === cropId,
  );
  const overrides = rows.filter((row) => cultivarId && row.cultivar_id === cultivarId);
  return [
    ...rows.filter(
      (row) =>
        !row.cultivar_id &&
        !overrides.some((other) => other.activity === row.activity && other.planting_method === row.planting_method),
    ),
    ...overrides,
  ];
}

function yesOrNo(key: string, label: TranslationKey): Field {
  return { key, label, type: 'boolean' };
}

function validSurvivalPercent(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= FULL_PERCENT;
}

function growingDaysRange(minDays: unknown, maxDays: unknown) {
  if (
    typeof minDays !== 'number' ||
    typeof maxDays !== 'number' ||
    !Number.isInteger(minDays) ||
    !Number.isInteger(maxDays) ||
    minDays < 1 ||
    maxDays < minDays ||
    maxDays > DATABASE_INTEGER_MAX
  )
    return undefined;
  return { minDays, maxDays };
}
