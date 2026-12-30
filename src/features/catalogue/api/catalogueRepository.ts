/*
 * Reads the plant catalogue (families, crops, cultivars, companion rules, and whether the caller
 * is an administrator) and saves a family or a crop straight to its table. An
 * update names the loaded version; no row back means the entry changed elsewhere or the caller
 * may no longer write. See docs/catalogues.md, "Database and administrators".
 */

import { moonPreferences, validateDetails, validateCropDetails } from '@/domain/catalogue/catalogue';
import type {
  CatalogueRecord,
  PlantCatalogue,
  FamilyDetails,
  PlantCultivar,
  CropDetails,
  PlantFamily,
  Crop,
  CompanionRule,
  CompanionTarget,
  MoonPreference,
  Spacing,
} from '@/domain/catalogue/catalogue';
import { invalidError } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { dataOf, saveRow } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';
import { boolean, checked, integer, isTextList, nullable, number, oneOf, text } from '@/shared/supabase/rows';
import type { DatabaseRow } from '@/shared/supabase/rows';

import { catalogueTexts } from './catalogueErrors';

const isMoonPreference = oneOf<MoonPreference>(moonPreferences);

const isRelationship = oneOf<CompanionRule['relationship']>(['companion', 'caution']);

// What a family and a crop both have.
const entryColumns = 'id,name,notes,plant_spacing_cm,row_spacing_cm,version';

const familyColumns = `${entryColumns},green_manure_note`;

const cropColumns = `${entryColumns},family_id,border_distance_cm,scientific_name,living_mulch_enabled,moon_preference,formats`;

const ruleColumns =
  'id,family_a_id,crop_a_id,family_b_id,crop_b_id,cultivar_a_id,cultivar_b_id,relationship,notes,version';

const cultivarColumns =
  'id,name,notes,version,crop_id,plant_spacing_cm,row_spacing_cm,border_distance_cm,living_mulch_enabled,moon_preference,formats,photo_path';

// A save that no row answers: the entry changed elsewhere, went away, or the caller may no longer write.
const saveTexts: ErrorTexts = { ...catalogueTexts, conflict: 'catalogue.saveConflict' };

/**
 * Whether the signed-in person administers the catalogue: one cheap read. The table shows a
 * person only their own row, so the read names nobody.
 */
export async function isCatalogueAdmin(): Promise<boolean> {
  const query = getSupabaseClient().from('catalogue_administrators').select('user_id');
  return !!(await dataOf(query.maybeSingle(), catalogueTexts));
}

/** The plant catalogue's four lists. */
export async function loadCatalogue(): Promise<PlantCatalogue> {
  const client = getSupabaseClient();
  const [families, crops, rules, cultivars] = await Promise.all([
    readAll(
      (from, to) => client.from('plant_families').select(familyColumns).order('name').order('id').range(from, to),
      catalogueTexts,
    ),
    readAll(
      (from, to) => client.from('crops').select(cropColumns).order('name').order('id').range(from, to),
      catalogueTexts,
    ),
    readAll(
      (from, to) => client.from('companion_rules').select(ruleColumns).order('created_at').order('id').range(from, to),
      catalogueTexts,
    ),
    readAll(
      (from, to) => client.from('plant_cultivars').select(cultivarColumns).order('name').order('id').range(from, to),
      catalogueTexts,
    ),
  ]);
  return {
    families: families.map(family),
    crops: crops.map(crop),
    rules: rules.map(rule),
    cultivars: cultivars.map(cultivar),
  };
}

/** Saves a family: `current` at its version, or a new one under the id `created`. */
export async function saveFamily(
  details: FamilyDetails,
  current?: PlantFamily,
  created?: string,
): Promise<PlantFamily> {
  const values = { ...detailsPayload(details), green_manure_note: details.greenManureNote ?? false };
  return family(await saveRow('plant_families', familyColumns, { values, loaded: current, created }, saveTexts));
}

/** Saves a crop: `current` at its version, or a new one under the id `created`. */
export async function saveCrop(details: CropDetails, current?: Crop, created?: string): Promise<Crop> {
  const problem = invalidError(validateCropDetails(details));
  if (problem) throw problem;
  const values = {
    ...detailsPayload(details),
    family_id: details.familyId,
    border_distance_cm: details.borderDistanceCm,
    scientific_name: details.scientificName?.trim() ?? '',
    living_mulch_enabled: details.livingMulchEnabled ?? false,
    ...(details.moonPreference && { moon_preference: details.moonPreference }),
    formats: (details.formats ?? []).map((format) => format.trim()),
  };
  return crop(await saveRow('crops', cropColumns, { values, loaded: current, created }, saveTexts));
}

// What a family and a crop both have.
const entry = (row: DatabaseRow): CatalogueRecord & Spacing => ({
  id: text(row, 'id'),
  name: text(row, 'name'),
  notes: text(row, 'notes'),
  plantSpacingCm: nullable(row, 'plant_spacing_cm', number),
  rowSpacingCm: nullable(row, 'row_spacing_cm', number),
  version: integer(row, 'version'),
});

const family = (row: DatabaseRow): PlantFamily => ({
  ...entry(row),
  greenManureNote: boolean(row, 'green_manure_note'),
});

const crop = (row: DatabaseRow): Crop => ({
  ...entry(row),
  familyId: text(row, 'family_id'),
  borderDistanceCm: number(row, 'border_distance_cm'),
  scientificName: text(row, 'scientific_name'),
  livingMulchEnabled: boolean(row, 'living_mulch_enabled'),
  moonPreference: moonPreference(row, 'moon_preference'),
  formats: checked(row, 'formats', isTextList),
});

// A cultivar's empty value is null: it inherits its crop's.
const cultivar = (row: DatabaseRow): PlantCultivar => ({
  id: text(row, 'id'),
  name: text(row, 'name'),
  notes: text(row, 'notes'),
  version: integer(row, 'version'),
  cropId: text(row, 'crop_id'),
  plantSpacingCm: nullable(row, 'plant_spacing_cm', number),
  rowSpacingCm: nullable(row, 'row_spacing_cm', number),
  borderDistanceCm: nullable(row, 'border_distance_cm', number),
  livingMulchEnabled: nullable(row, 'living_mulch_enabled', boolean),
  moonPreference: nullable(row, 'moon_preference', moonPreference),
  formats: checked(row, 'formats', isTextList),
  photoPath: nullable(row, 'photo_path', text),
});

const rule = (row: DatabaseRow): CompanionRule => ({
  id: text(row, 'id'),
  notes: text(row, 'notes'),
  relationship: checked(row, 'relationship', isRelationship),
  version: integer(row, 'version'),
  first: companionTarget(row, 'a'),
  second: companionTarget(row, 'b'),
});

// The fields a family and a crop both send.
function detailsPayload(details: Omit<FamilyDetails, 'greenManureNote'>) {
  const problem = invalidError(validateDetails(details));
  if (problem) throw problem;
  return {
    name: details.name.trim(),
    notes: details.notes.trim(),
    plant_spacing_cm: details.plantSpacingCm,
    row_spacing_cm: details.rowSpacingCm,
  };
}

// One side of a rule names a cultivar, a family or a crop; the first one set is the target. The
// database checks that exactly one of the three is set, so a side with none fails on its crop.
function companionTarget(row: DatabaseRow, side: 'a' | 'b'): CompanionTarget {
  const cultivarId = nullable(row, `cultivar_${side}_id`, text);
  if (cultivarId) return { kind: 'cultivar', id: cultivarId };
  const familyId = nullable(row, `family_${side}_id`, text);
  if (familyId) return { kind: 'family', id: familyId };
  return { kind: 'crop', id: text(row, `crop_${side}_id`) };
}

function moonPreference(row: DatabaseRow, column: string): MoonPreference {
  return checked(row, column, isMoonPreference);
}
