/*
 * Reads the reference catalogue whole: care guidance, depths, rotation and care rules, planting calendars
 * and mulch categories. Saves one row of a table the shared reference editor edits, a cultivar
 * among them. See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import {
  calendarActivities,
  careKinds,
  mulchAdvices,
  mulchForms,
  feedLevels,
  mulchCategoryCodes,
  plantingMethods,
  rotationRelationships,
  sunRequirements,
} from '@/domain/catalogue/referenceOptions';
import type {
  CalendarCoverage,
  CalendarProfile,
  CalendarWindow,
  CareGuidance,
  CareRule,
  GuidanceOwner,
  MulchCategoryRow,
  PlantCalendarEntry,
  PlantDepth,
  ReferenceRow,
  ReferenceTables,
  RotationRule,
} from '@/domain/catalogue/referenceTables';
import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import type { SharedReferenceTable } from '@/features/catalogue/reference/utils/referenceSections';
import { photoTexts } from '@/shared/photos/photoErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { saveRow } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';
import { boolean, checked, integer, nullable, number, oneOf, text } from '@/shared/supabase/rows';
import type { DatabaseRow } from '@/shared/supabase/rows';

const sunRequirement = choice(sunRequirements);

const feedLevel = choice(feedLevels);

const plantingMethod = choice(plantingMethods);

const activity = choice(calendarActivities);

const rotationRelationship = choice(rotationRelationships);

const mulchCategoryCode = choice(mulchCategoryCodes);

const careKind = choice(careKinds);
const mulchAdvice = choice(mulchAdvices);
const mulchForm = choice(mulchForms);

const ownerColumns = 'id,version,crop_id,cultivar_id';

const guidanceColumns = `${ownerColumns},sun_requirement,tolerates_shade,rotation_years,organic_feed_level,feed_in_planting_hole,reduce_water_before_harvest,stop_water_before_harvest,watering_notes,seedbed_transplant_min_days,seedbed_transplant_max_days,seedbed_survival_percent,preparation_category_id,base_compost_kg,base_manure_kg,base_pellets_g,succession_days,succession_turns`;

const depthColumns = `${ownerColumns},planting_method,depth_cm,notes`;

const profileColumns = 'id,version,name,code,notes';

const coverageColumns = 'id,version,calendar_profile_id,country_code,region_code';

const entryColumns = `${ownerColumns},calendar_profile_id,activity,planting_method,notes`;

const rotationColumns =
  'id,version,current_family_id,current_crop_id,current_cultivar_id,previous_family_id,previous_crop_id,previous_cultivar_id,relationship,notes';

const mulchCategoryColumns = 'id,version,code,name,notes';

const careRuleColumns =
  'id,version,family_id,crop_id,cultivar_id,replaces_id,applies,kind,name,notes,condition_notes,start_days,repeat_days,end_days,start_month,end_month,product_category_id,source_url,mulch_advice,mulch_form,sowing_start_days,then_name,then_days';

const windowColumns = 'id,version,calendar_entry_id,start_month,end_month';

/**
 * The reference tables, each column checked as it is read. The plant catalogue they describe
 * and the administrator flag are read apart (queries.ts), so no table is read twice.
 */
export async function loadReferenceTables(): Promise<ReferenceTables> {
  const [guidance, depths, profiles, coverage, entries, rotation, mulch, windows, care] = await readTables();
  return {
    plant_guidance: guidance.map(careGuidance),
    plant_depths: depths.map(depth),
    calendar_profiles: profiles.map(profile),
    calendar_coverage: coverage.map(coverageRow),
    plant_calendar_entries: entries.map(calendarEntry),
    rotation_rules: rotation.map(rotationRule),
    care_rules: care.map(careRule),
    mulch_categories: mulch.map(mulchCategory),
    calendar_windows: windows.map(calendarWindow),
  };
}

/** Saves a row of a shared reference table: `current` at its revision, or a new one under the id `created`. */
export async function saveReference(
  table: SharedReferenceTable,
  payload: Record<string, unknown>,
  current?: ReferenceRow,
  created?: string,
): Promise<ReferenceRow> {
  // A photo the database no longer accepts keeps its own words. No row back: the entry changed
  // elsewhere, went away, or the caller may no longer write.
  const row = await saveRow(
    table,
    '*',
    { values: payload, loaded: current, created },
    { ...catalogueTexts, ...photoTexts, conflict: 'catalogue.saveConflict' },
  );
  // The editor reads the saved row by its columns; its id and revision are what the next save names.
  return { ...row, ...revision(row) };
}

// Each table's rows, oldest first: the order ends in the id, as readAll asks.
function readTables() {
  const client = getSupabaseClient();
  return Promise.all([
    readAll(
      (from, to) =>
        client.from('plant_guidance').select(guidanceColumns).order('created_at').order('id').range(from, to),
      catalogueTexts,
    ),
    readAll(
      (from, to) => client.from('plant_depths').select(depthColumns).order('created_at').order('id').range(from, to),
      catalogueTexts,
    ),
    readAll(
      (from, to) =>
        client.from('calendar_profiles').select(profileColumns).order('created_at').order('id').range(from, to),
      catalogueTexts,
    ),
    readAll(
      (from, to) =>
        client.from('calendar_coverage').select(coverageColumns).order('created_at').order('id').range(from, to),
      catalogueTexts,
    ),
    readAll(
      (from, to) =>
        client.from('plant_calendar_entries').select(entryColumns).order('created_at').order('id').range(from, to),
      catalogueTexts,
    ),
    readAll(
      (from, to) =>
        client.from('rotation_rules').select(rotationColumns).order('created_at').order('id').range(from, to),
      catalogueTexts,
    ),
    readAll(
      (from, to) =>
        client.from('mulch_categories').select(mulchCategoryColumns).order('created_at').order('id').range(from, to),
      catalogueTexts,
    ),
    readAll(
      (from, to) =>
        client.from('calendar_windows').select(windowColumns).order('created_at').order('id').range(from, to),
      catalogueTexts,
    ),
    readAll(
      (from, to) => client.from('care_rules').select(careRuleColumns).order('created_at').order('id').range(from, to),
      catalogueTexts,
    ),
  ]);
}

// A column holding one of `values`.
function choice<Value>(values: readonly Value[]): (row: DatabaseRow, column: string) => Value {
  const guard = oneOf(values);
  return (row, column) => checked(row, column, guard);
}

const revision = (row: DatabaseRow) => ({ id: text(row, 'id'), version: integer(row, 'version') });

const owner = (row: DatabaseRow): GuidanceOwner => ({
  crop_id: text(row, 'crop_id'),
  cultivar_id: nullable(row, 'cultivar_id', text),
});

const careGuidance = (row: DatabaseRow): CareGuidance => ({
  ...revision(row),
  ...owner(row),
  sun_requirement: nullable(row, 'sun_requirement', sunRequirement),
  tolerates_shade: nullable(row, 'tolerates_shade', boolean),
  rotation_years: nullable(row, 'rotation_years', integer),
  organic_feed_level: nullable(row, 'organic_feed_level', feedLevel),
  feed_in_planting_hole: nullable(row, 'feed_in_planting_hole', boolean),
  reduce_water_before_harvest: nullable(row, 'reduce_water_before_harvest', boolean),
  stop_water_before_harvest: nullable(row, 'stop_water_before_harvest', boolean),
  watering_notes: nullable(row, 'watering_notes', text),
  seedbed_transplant_min_days: nullable(row, 'seedbed_transplant_min_days', integer),
  seedbed_transplant_max_days: nullable(row, 'seedbed_transplant_max_days', integer),
  seedbed_survival_percent: nullable(row, 'seedbed_survival_percent', integer),
  preparation_category_id: nullable(row, 'preparation_category_id', text),
  base_compost_kg: nullable(row, 'base_compost_kg', number),
  base_manure_kg: nullable(row, 'base_manure_kg', number),
  base_pellets_g: nullable(row, 'base_pellets_g', number),
  succession_days: nullable(row, 'succession_days', integer),
  succession_turns: nullable(row, 'succession_turns', integer),
});

const depth = (row: DatabaseRow): PlantDepth => ({
  ...revision(row),
  ...owner(row),
  planting_method: plantingMethod(row, 'planting_method'),
  depth_cm: number(row, 'depth_cm'),
  notes: text(row, 'notes'),
});

const profile = (row: DatabaseRow): CalendarProfile => ({
  ...revision(row),
  name: text(row, 'name'),
  code: text(row, 'code'),
  notes: text(row, 'notes'),
});

const coverageRow = (row: DatabaseRow): CalendarCoverage => ({
  ...revision(row),
  calendar_profile_id: text(row, 'calendar_profile_id'),
  country_code: text(row, 'country_code'),
  region_code: text(row, 'region_code'),
});

const calendarEntry = (row: DatabaseRow): PlantCalendarEntry => ({
  ...revision(row),
  ...owner(row),
  calendar_profile_id: text(row, 'calendar_profile_id'),
  activity: activity(row, 'activity'),
  planting_method: plantingMethod(row, 'planting_method'),
  notes: text(row, 'notes'),
});

const rotationRule = (row: DatabaseRow): RotationRule => ({
  ...revision(row),
  current_family_id: nullable(row, 'current_family_id', text),
  current_crop_id: nullable(row, 'current_crop_id', text),
  current_cultivar_id: nullable(row, 'current_cultivar_id', text),
  previous_family_id: nullable(row, 'previous_family_id', text),
  previous_crop_id: nullable(row, 'previous_crop_id', text),
  previous_cultivar_id: nullable(row, 'previous_cultivar_id', text),
  relationship: rotationRelationship(row, 'relationship'),
  notes: text(row, 'notes'),
});

const careRule = (row: DatabaseRow): CareRule => ({
  ...revision(row),
  family_id: nullable(row, 'family_id', text),
  crop_id: nullable(row, 'crop_id', text),
  cultivar_id: nullable(row, 'cultivar_id', text),
  replaces_id: nullable(row, 'replaces_id', text),
  applies: boolean(row, 'applies'),
  kind: careKind(row, 'kind'),
  name: text(row, 'name'),
  notes: text(row, 'notes'),
  condition_notes: text(row, 'condition_notes'),
  start_days: nullable(row, 'start_days', integer),
  repeat_days: nullable(row, 'repeat_days', integer),
  end_days: nullable(row, 'end_days', integer),
  start_month: nullable(row, 'start_month', integer),
  end_month: nullable(row, 'end_month', integer),
  product_category_id: nullable(row, 'product_category_id', text),
  source_url: text(row, 'source_url'),
  mulch_advice: nullable(row, 'mulch_advice', mulchAdvice),
  mulch_form: nullable(row, 'mulch_form', mulchForm),
  sowing_start_days: nullable(row, 'sowing_start_days', integer),
  then_name: nullable(row, 'then_name', text),
  then_days: nullable(row, 'then_days', integer),
});

const mulchCategory = (row: DatabaseRow): MulchCategoryRow => ({
  ...revision(row),
  code: mulchCategoryCode(row, 'code'),
  name: text(row, 'name'),
  notes: text(row, 'notes'),
});

const calendarWindow = (row: DatabaseRow): CalendarWindow => ({
  ...revision(row),
  calendar_entry_id: text(row, 'calendar_entry_id'),
  start_month: integer(row, 'start_month'),
  end_month: integer(row, 'end_month'),
});
