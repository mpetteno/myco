/*
 * The reference catalogue: care guidance, planting depths, calendars and rotation rules, as rows
 * under the database's column names, and the fields each table shows in its form. A cultivar
 * overrides its crop one value at a time: what it leaves empty comes from the crop.
 * See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import { supportedRegions } from '@/domain/gardens/gardenLocation';
import type { TranslationKey } from '@/shared/i18n/i18n';

import { moonPreferences } from './catalogue';
import type { PlantCatalogue } from './catalogue';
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

/** Whose a guidance row is: a crop's, or one of its cultivars' when `cultivar_id` is set. */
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

/** A crop's care values, without the row that holds them (`effectiveGuidance`); each is empty when unknown. */
export type CareValues = Omit<CareGuidance, keyof Revision | keyof GuidanceOwner>;

export type PlantDepth = Revision &
  GuidanceOwner & { readonly planting_method: PlantingMethod; readonly depth_cm: number; readonly notes: string };

/** How long a calendar's code may be. */
export const MAX_CALENDAR_CODE_LENGTH = 64;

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
 * The reference catalogue: its tables, and the plant catalogue whose crops and cultivars they
 * describe, as its own query holds it (queries.ts). Crops, families and cultivars are read there
 * only.
 */
export type ReferenceTablesWithCrops = {
  readonly plantCatalogue: PlantCatalogue;
  readonly plant_guidance: readonly CareGuidance[];
  readonly plant_depths: readonly PlantDepth[];
  readonly calendar_profiles: readonly CalendarProfile[];
  readonly calendar_coverage: readonly CalendarCoverage[];
  readonly plant_calendar_entries: readonly PlantCalendarEntry[];
  readonly rotation_rules: readonly RotationRule[];
  readonly mulch_categories: readonly MulchCategoryRow[];
  readonly calendar_windows: readonly CalendarWindow[];
};

/** The reference tables as read, without the plant catalogue they describe. */
export type ReferenceTables = Omit<ReferenceTablesWithCrops, 'plantCatalogue'>;

export type ReferenceField = {
  readonly key: string;
  /** The message that names the field. */
  readonly label: TranslationKey;
  /** A `list` is several texts, which a form holds one on each line (formats.ts). */
  readonly type?: 'number' | 'boolean' | 'text' | 'choice' | 'list';
  readonly required?: boolean;
  readonly reference?: 'crops' | 'plant_cultivars' | 'calendar_profiles';
  readonly choices?: readonly string[];
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
};

const crop: ReferenceField = { key: 'crop_id', label: 'catalogue.label.crop', required: true, reference: 'crops' };

const cultivar: ReferenceField = {
  key: 'cultivar_id',
  label: 'catalogue.label.cultivar',
  reference: 'plant_cultivars',
};

const notes: ReferenceField = { key: 'notes', label: 'catalogue.label.notes' };

const name: ReferenceField = { key: 'name', label: 'catalogue.label.name', required: true };

const spacing: ReferenceField[] = [
  { key: 'plant_spacing_cm', label: 'catalogue.label.plant_spacing_cm', type: 'number', min: 0.01 },
  { key: 'row_spacing_cm', label: 'catalogue.label.row_spacing_cm', type: 'number', min: 0.01 },
  { key: 'border_distance_cm', label: 'catalogue.label.minimum_border_distance_cm', type: 'number', min: 5, step: 5 },
];

const moonPreferenceField: ReferenceField = {
  key: 'moon_preference',
  label: 'planning.moonPreference',
  choices: moonPreferences,
};

export const seedbedGrowingDayKeys = ['seedbed_transplant_min_days', 'seedbed_transplant_max_days'] as const;

export const seedbedSurvivalKey = 'seedbed_survival_percent';

const method: ReferenceField = {
  key: 'planting_method',
  label: 'catalogue.label.planting_method',
  choices: plantingMethods,
  required: true,
};

export const referenceSections: Record<ReferenceTable, { label: TranslationKey; fields: readonly ReferenceField[] }> = {
  plant_cultivars: {
    label: 'catalogue.label.cultivars',
    fields: [
      crop,
      name,
      notes,
      ...spacing,
      moonPreferenceField,
      { key: 'living_mulch_enabled', label: 'catalogue.label.can_be_used_as_living_mulch', type: 'boolean' },
      { key: 'formats', label: 'catalogue.label.formats', type: 'list' },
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

/** Whether the database takes `code` for a calendar: small letters, numbers, _ and -, starting with a letter. */
export function isCalendarCode(code: string): boolean {
  return code.length <= MAX_CALENDAR_CODE_LENGTH && /^[a-z][a-z0-9_-]*$/.test(code);
}

function yesOrNo(key: string, label: TranslationKey): ReferenceField {
  return { key, label, type: 'boolean' };
}
