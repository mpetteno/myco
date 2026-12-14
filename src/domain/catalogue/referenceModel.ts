import type { TranslationKey } from '@/shared/i18n/i18n';

import { moonPreferences } from './catalogue';

export const referenceTables = [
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
export type ReferenceRow = { id: string; version: number; [key: string]: unknown };
export type GuidanceOwner = { plant_type_id: string; cultivar_id: string | null };
export type PlantingMethod = 'seed' | 'crown' | 'bulb' | 'tuber' | 'sucker' | 'offset' | 'plant';
export type CalendarActivity = 'seedbed_sowing' | 'direct_sowing' | 'transplant' | 'harvest';
export type CareGuidance = ReferenceRow &
  GuidanceOwner & {
    sun_requirement: 'full_sun' | 'sun_or_part_shade' | null;
    tolerates_shade: boolean | null;
    rotation_years: number | null;
    organic_feed_level: 'low' | 'medium' | 'abundant' | null;
    feed_in_planting_hole: boolean | null;
    monthly_feed: boolean | null;
    reduce_water_before_harvest: boolean | null;
    stop_water_before_harvest: boolean | null;
    watering_notes: string | null;
    seedbed_transplant_min_days?: number | null;
    seedbed_transplant_max_days?: number | null;
    seedbed_survival_percent?: number | null;
  };
export type PlantDepth = ReferenceRow &
  GuidanceOwner & { planting_method: PlantingMethod; depth_cm: number; notes: string };
export type CalendarProfile = ReferenceRow & { name: string; code: string; notes: string };
export type CalendarCoverage = ReferenceRow & {
  calendar_profile_id: string;
  country_code: string;
  region_code: string;
};
export type PlantCalendarEntry = ReferenceRow &
  GuidanceOwner & {
    calendar_profile_id: string;
    activity: CalendarActivity;
    planting_method: PlantingMethod;
    notes: string;
  };
export type CalendarWindow = ReferenceRow & { calendar_entry_id: string; start_month: number; end_month: number };
export type RotationRule = ReferenceRow & {
  current_family_id: string | null;
  current_plant_type_id: string | null;
  previous_family_id: string | null;
  previous_plant_type_id: string | null;
  current_cultivar_id?: string | null;
  previous_cultivar_id?: string | null;
  relationship: 'favourable_after' | 'avoid_after';
  notes: string;
};
export type ReferenceData = {
  plant_cultivars: ReferenceRow[];
  plant_guidance: CareGuidance[];
  plant_depths: PlantDepth[];
  calendar_profiles: CalendarProfile[];
  calendar_coverage: CalendarCoverage[];
  plant_calendar_entries: PlantCalendarEntry[];
  rotation_rules: RotationRule[];
  mulch_categories: ReferenceRow[];
  plant_types: ReferenceRow[];
  plant_families: ReferenceRow[];
  calendar_windows: CalendarWindow[];
  isAdmin: boolean;
};
export type Field = {
  key: string;
  /** The message that names the field. */
  label: TranslationKey;
  type?: 'number' | 'boolean' | 'text' | 'choice';
  required?: boolean;
  reference?: 'plant_types' | 'plant_cultivars' | 'calendar_profiles';
  choices?: readonly string[];
  min?: number;
  max?: number;
  step?: number;
};
const crop: Field = { key: 'plant_type_id', label: 'catalogue.label.crop', required: true, reference: 'plant_types' };
const cultivar: Field = { key: 'cultivar_id', label: 'catalogue.label.cultivar', reference: 'plant_cultivars' };
const yesOrNo = (key: string, label: TranslationKey): Field => ({ key, label, type: 'boolean' });
const notes: Field = { key: 'notes', label: 'catalogue.label.notes' };
const name: Field = { key: 'name', label: 'catalogue.label.name', required: true };
const spacing: Field[] = [
  { key: 'plant_spacing_cm', label: 'catalogue.label.plant_spacing_cm', type: 'number', min: 0.01 },
  { key: 'row_spacing_cm', label: 'catalogue.label.row_spacing_cm', type: 'number', min: 0.01 },
  { key: 'border_distance_cm', label: 'catalogue.label.minimum_border_distance_cm', type: 'number', min: 5, step: 5 },
];
export const plantingMethods = ['seed', 'crown', 'bulb', 'tuber', 'sucker', 'offset', 'plant'] as const;
export const moonPreferenceField: Field = {
  key: 'moon_preference',
  label: 'planning.moonPreference',
  choices: moonPreferences,
};
export const seedbedGrowingDayKeys = ['seedbed_transplant_min_days', 'seedbed_transplant_max_days'] as const;
export const seedbedSurvivalKey = 'seedbed_survival_percent';
export const DEFAULT_SEEDBED_SURVIVAL = 80;
const databaseIntegerMax = 2_147_483_647;
const method: Field = {
  key: 'planting_method',
  label: 'catalogue.label.planting_method',
  choices: plantingMethods,
  required: true,
};
export const referenceSections: Record<ReferenceTable, { label: TranslationKey; fields: Field[] }> = {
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
      { key: 'sun_requirement', label: 'catalogue.label.sunlight', choices: ['full_sun', 'sun_or_part_shade'] },
      { key: 'tolerates_shade', label: 'catalogue.label.tolerates_shade', type: 'boolean' },
      { key: 'rotation_years', label: 'catalogue.label.rotation_interval_years', type: 'number', min: 1, step: 1 },
      {
        key: 'organic_feed_level',
        label: 'catalogue.label.organic_feed_level',
        choices: ['low', 'medium', 'abundant'],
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
      { key: 'country_code', label: 'catalogue.label.country', choices: ['IT'], required: true },
      {
        key: 'region_code',
        label: 'catalogue.label.region',
        choices: [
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
        ],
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
        choices: ['seedbed_sowing', 'direct_sowing', 'transplant', 'harvest'],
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
        choices: ['favourable_after', 'avoid_after'],
        required: true,
      },
      notes,
    ],
  },
  mulch_categories: {
    label: 'catalogue.label.mulch_categories',
    fields: [
      name,
      { key: 'code', label: 'catalogue.label.category', choices: ['organic', 'synthetic', 'living'], required: true },
      notes,
    ],
  },
};

export function effectiveGuidance(data: ReferenceData, cropId: string, cultivarId?: string): Record<string, unknown> {
  const base = data.plant_guidance.find((row) => row.plant_type_id === cropId && !row.cultivar_id) ?? {};
  const overrides = data.plant_guidance.find((row) => row.cultivar_id === cultivarId && cultivarId) ?? {};
  return { ...base, ...Object.fromEntries(Object.entries(overrides).filter(([, value]) => value !== null)) };
}

function validSurvivalPercent(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 100;
}

export function validSeedbedSurvival(values: Record<string, string>) {
  const value = values[seedbedSurvivalKey]?.trim();
  return !value || validSurvivalPercent(Number(value));
}

export function seedbedSurvivalPercent(data: ReferenceData | null, cropId: string, cultivarId?: string) {
  const value = data && effectiveGuidance(data, cropId, cultivarId)[seedbedSurvivalKey];
  return validSurvivalPercent(value) ? value : DEFAULT_SEEDBED_SURVIVAL;
}

function growingDaysRange(minDays: unknown, maxDays: unknown) {
  if (
    typeof minDays !== 'number' ||
    typeof maxDays !== 'number' ||
    !Number.isInteger(minDays) ||
    !Number.isInteger(maxDays) ||
    minDays < 1 ||
    maxDays < minDays ||
    maxDays > databaseIntegerMax
  )
    return undefined;
  return { minDays, maxDays };
}

export function validSeedbedGrowingDays(values: Record<string, string>) {
  const [min, max] = seedbedGrowingDayKeys.map((key) => values[key]?.trim() ?? '');
  return (!min && !max) || !!growingDaysRange(Number(min), Number(max));
}

export function seedbedGrowingDays(data: ReferenceData, cropId: string, cultivarId?: string) {
  const guidance = effectiveGuidance(data, cropId, cultivarId);
  return growingDaysRange(guidance[seedbedGrowingDayKeys[0]], guidance[seedbedGrowingDayKeys[1]]);
}
export function effectiveCalendar(
  data: ReferenceData,
  cropId: string,
  profileId: string,
  cultivarId?: string,
): PlantCalendarEntry[] {
  const rows = data.plant_calendar_entries.filter(
    (row) => row.calendar_profile_id === profileId && row.plant_type_id === cropId,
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
