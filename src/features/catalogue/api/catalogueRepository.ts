/*
 * Reads the plant catalogue (families, crops, cultivars, companion rules, and whether the caller
 * is an administrator) and saves a family, a crop or a companion rule straight to its table. An
 * update names the loaded version; no row back means the entry changed elsewhere or the caller
 * may no longer write. See docs/catalogues.md, "Database and administrators".
 */

import {
  DEFAULT_BORDER_DISTANCE_CM,
  orderedTargets,
  validateDetails,
  validatePlantDetails,
} from '@/domain/catalogue/catalogue';
import type {
  Catalogue,
  FamilyDetails,
  PlantDetails,
  RuleDetails,
  PlantFamily,
  PlantType,
  CompanionRule,
  CompanionTarget,
  MoonPreference,
} from '@/domain/catalogue/catalogue';
import { MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { storageError, validationError } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { readAll } from '@/shared/supabase/paging';

import { catalogueError } from './catalogueErrors';

type FamilyRow = {
  id: string;
  name: string;
  notes: string;
  plant_spacing_cm: number | null;
  row_spacing_cm: number | null;
  version: number;
};

type PlantRow = FamilyRow & {
  family_id: string;
  border_distance_cm: number;
  scientific_name?: string;
  living_mulch_enabled?: boolean;
  moon_preference?: MoonPreference;
};

type RuleRow = {
  id: string;
  family_a_id: string | null;
  plant_type_a_id: string | null;
  family_b_id: string | null;
  plant_type_b_id: string | null;
  cultivar_a_id?: string | null;
  cultivar_b_id?: string | null;
  relationship: CompanionRule['relationship'];
  notes: string;
  version: number;
};

const familyColumns = 'id,name,notes,plant_spacing_cm,row_spacing_cm,version';

const plantColumns = `${familyColumns},family_id,border_distance_cm,scientific_name,living_mulch_enabled,moon_preference`;

const ruleColumns =
  'id,family_a_id,plant_type_a_id,family_b_id,plant_type_b_id,cultivar_a_id,cultivar_b_id,relationship,notes,version';

/** Whether the user administers the catalogue: one cheap read, for screens that need only that. */
export async function isCatalogueAdmin(userId: string): Promise<boolean> {
  const { data, error } = await getSupabaseClient()
    .from('catalogue_administrators')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw catalogueError(error);
  return !!data;
}

export async function loadCatalogue(userId: string): Promise<Catalogue> {
  const client = getSupabaseClient();
  const results = await Promise.all([
    readAll((from, to) =>
      client.from('plant_families').select(familyColumns).order('name').order('id').range(from, to),
    ),
    readAll((from, to) => client.from('plant_types').select(plantColumns).order('name').order('id').range(from, to)),
    readAll((from, to) =>
      client.from('companion_rules').select(ruleColumns).order('created_at').order('id').range(from, to),
    ),
    readAll((from, to) => client.from('plant_cultivars').select('*').order('name').order('id').range(from, to)),
    client.from('catalogue_administrators').select('user_id').eq('user_id', userId).maybeSingle(),
  ]);
  for (const result of results) if (result.error) throw catalogueError(result.error);
  return {
    families: (results[0].data as readonly FamilyRow[]).map(family),
    plants: (results[1].data as readonly PlantRow[]).map(plant),
    rules: (results[2].data as readonly RuleRow[]).map(rule),
    cultivars: (results[3].data ?? []).map((row: Record<string, unknown>) => ({
      id: row.id as string,
      name: row.name as string,
      notes: row.notes as string,
      version: Number(row.version),
      plantTypeId: row.plant_type_id as string,
      plantSpacingCm: row.plant_spacing_cm as number | null,
      rowSpacingCm: row.row_spacing_cm as number | null,
      borderDistanceCm: row.border_distance_cm as number | null,
      livingMulchEnabled: row.living_mulch_enabled as boolean | null,
      moonPreference: row.moon_preference as MoonPreference | null,
    })),
    isAdmin: !!results[4].data,
  };
}

export async function saveFamily(details: FamilyDetails, current?: PlantFamily): Promise<PlantFamily> {
  return family((await write('plant_families', familyColumns, detailsPayload(details), current)) as FamilyRow);
}

export async function savePlant(details: PlantDetails, current?: PlantType): Promise<PlantType> {
  const problem = validationError((t) => validatePlantDetails(details, t));
  if (problem) throw problem;
  return plant(
    (await write(
      'plant_types',
      plantColumns,
      {
        ...detailsPayload(details),
        family_id: details.familyId,
        border_distance_cm: details.borderDistanceCm,
        scientific_name: details.scientificName?.trim() ?? '',
        living_mulch_enabled: details.livingMulchEnabled ?? false,
        ...(details.moonPreference && { moon_preference: details.moonPreference }),
      },
      current,
    )) as PlantRow,
  );
}

/** The two sides are saved in the order of their keys: the database refuses a pair stored the other way round. */
export async function saveRule(details: RuleDetails, current?: CompanionRule): Promise<CompanionRule> {
  if (
    !details.first.id ||
    !details.second.id ||
    !['companion', 'caution'].includes(details.relationship) ||
    details.notes.length > MAX_NOTES_LENGTH
  ) {
    throw storageError('translation.errorRule');
  }
  const [a, b] = orderedTargets(details.first, details.second);
  return rule(
    (await write(
      'companion_rules',
      ruleColumns,
      {
        family_a_id: a.kind === 'family' ? a.id : null,
        plant_type_a_id: a.kind === 'plant' ? a.id : null,
        family_b_id: b.kind === 'family' ? b.id : null,
        plant_type_b_id: b.kind === 'plant' ? b.id : null,
        cultivar_a_id: a.kind === 'cultivar' ? a.id : null,
        cultivar_b_id: b.kind === 'cultivar' ? b.id : null,
        relationship: details.relationship,
        notes: details.notes.trim(),
      },
      current,
    )) as RuleRow,
  );
}

const family = (row: FamilyRow): PlantFamily => ({
  id: row.id,
  name: row.name,
  notes: row.notes,
  plantSpacingCm: row.plant_spacing_cm,
  rowSpacingCm: row.row_spacing_cm,
  version: row.version,
});

const plant = (row: PlantRow): PlantType => ({
  ...family(row),
  familyId: row.family_id,
  borderDistanceCm: row.border_distance_cm ?? DEFAULT_BORDER_DISTANCE_CM,
  scientificName: row.scientific_name ?? '',
  livingMulchEnabled: row.living_mulch_enabled ?? false,
  moonPreference: row.moon_preference ?? 'any',
});

const rule = (row: RuleRow): CompanionRule => ({
  id: row.id,
  notes: row.notes,
  relationship: row.relationship,
  version: row.version,
  first: companionTarget(row.cultivar_a_id, row.family_a_id, row.plant_type_a_id),
  second: companionTarget(row.cultivar_b_id, row.family_b_id, row.plant_type_b_id),
});

async function write(
  table: string,
  columns: string,
  payload: object,
  current?: { id: string; version: number },
): Promise<unknown> {
  const query = getSupabaseClient().from(table);
  const { data, error } = current
    ? await query.update(payload).eq('id', current.id).eq('version', current.version).select(columns).maybeSingle()
    : await query.insert(payload).select(columns).single();
  if (error) throw catalogueError(error);
  if (!data) throw storageError('translation.errorStaleOrAccess');
  return data;
}

function detailsPayload(details: FamilyDetails) {
  const problem = validationError((t) => validateDetails(details, t));
  if (problem) throw problem;
  return {
    name: details.name.trim(),
    notes: details.notes.trim(),
    plant_spacing_cm: details.plantSpacingCm,
    row_spacing_cm: details.rowSpacingCm,
  };
}

// One side of a rule names a cultivar, a family or a crop; the first one set is the target.
function companionTarget(
  cultivarId: string | null | undefined,
  familyId: string | null,
  plantTypeId: string | null,
): CompanionTarget {
  if (cultivarId) return { kind: 'cultivar', id: cultivarId };
  if (familyId) return { kind: 'family', id: familyId };
  // The database checks that exactly one of the three is set, so the crop is set here.
  return { kind: 'plant', id: plantTypeId! };
}
