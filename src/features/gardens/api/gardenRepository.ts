/*
 * Reads, creates, renames, relocates and deletes gardens. The gardens row holds the name,
 * location, owner and starting size, never the layout, so a garden loaded here has no beds.
 * The database makes the person signed in the owner of a garden they create.
 * A change names the loaded version, and a stale version is reported as a conflict. Only the
 * owner renames, relocates and deletes a garden.
 * See docs/saved-gardens.md, "Garden identity and draft layouts".
 */

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { GardenDocument, GardenListItem, SavedGarden } from '@/domain/gardens/gardenDocument';
import { validateGarden } from '@/domain/gardens/gardenDocument';
import { supportedRegions, validGardenLocation } from '@/domain/gardens/gardenLocation';
import type { GardenLocation, RegionCode } from '@/domain/gardens/gardenLocation';
import { dataError, invalidError, toDataError } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { call, dataOf, readOne } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';
import { integer, rowOf, text } from '@/shared/supabase/rows';
import type { DatabaseRow } from '@/shared/supabase/rows';

import {
  gardenCreateTexts,
  gardenDeleteTexts,
  gardenLocationTexts,
  gardenSettingsTexts,
  gardenTexts,
} from './gardenErrors';

const columns = 'id,owner_id,name,width_cm,length_cm,version,updated_at,location';

export async function listGardens(): Promise<GardenListItem[]> {
  const client = getSupabaseClient();
  const rows = await readAll(
    (from, to) =>
      client.from('gardens').select(columns).order('updated_at', { ascending: false }).order('id').range(from, to),
    gardenTexts,
  );
  return rows.map(summary);
}

/**
 * The regions the planting calendar covers, in the order of `supportedRegions`. Only there can a
 * garden be created or moved; the catalogue import fills the coverage.
 */
export async function loadCoveredRegions(): Promise<RegionCode[]> {
  const client = getSupabaseClient();
  const rows = await readAll(
    (from, to) => client.from('calendar_coverage').select('id,region_code').order('id').range(from, to),
    gardenTexts,
  );
  const covered = new Set(rows.map((row) => text(row, 'region_code')));
  return supportedRegions.filter((region) => covered.has(region));
}

export async function loadGarden(id: string): Promise<SavedGarden> {
  const row = await readOne(getSupabaseClient().from('gardens').select(columns).eq('id', id).maybeSingle(), {
    ...gardenTexts,
    gone: 'editor.gardenGone',
  });
  return savedGardenFromRow(row);
}

/**
 * Creates a garden under `id`, made by the form and repeated when the same form retries. A retry
 * whose first insert went through, with its answer lost, finds the id taken and opens that garden.
 */
export async function createGarden(document: GardenDocument, id: string): Promise<SavedGarden> {
  const body = payload(document);
  if (!validGardenLocation(document.location)) throw dataError('editor.requiredRegion');
  const insert = getSupabaseClient()
    .from('gardens')
    .insert({ id, ...body, location: document.location })
    .select(columns)
    .single();
  try {
    return savedGardenFromRow(rowOf(await dataOf(insert, gardenCreateTexts)));
  } catch (problem) {
    if (toDataError(problem).refusal === 'duplicate') return loadGarden(id);
    throw problem;
  }
}

export async function saveGardenLocation(current: SavedGarden, location: GardenLocation): Promise<SavedGarden> {
  if (!validGardenLocation(location)) throw dataError('editor.requiredRegion');
  const row = await call(
    'save_garden_location',
    { p_garden_id: current.id, p_expected_version: current.version, p_location: location },
    { texts: gardenLocationTexts },
  );
  return savedGardenFromRow(rowOf(row));
}

export async function deleteGarden(current: SavedGarden): Promise<void> {
  await call(
    'delete_garden',
    { p_garden_id: current.id, p_expected_version: current.version },
    { texts: gardenDeleteTexts },
  );
}

export async function saveGardenName(current: SavedGarden, name: string): Promise<SavedGarden> {
  if (!name.trim() || name.trim().length > MAX_NAME_LENGTH) throw dataError('editor.gardenNameInvalid');
  const row = await call(
    'save_garden_name',
    { p_garden_id: current.id, p_expected_version: current.version, p_name: name.trim() },
    { texts: gardenSettingsTexts },
  );
  return savedGardenFromRow(rowOf(row));
}

/** A garden's own row as the database answers it: without its layout, so without beds. */
export function savedGardenFromRow(row: DatabaseRow): SavedGarden {
  return { ...summary(row), beds: [] };
}

// The location is JSON the database checked when it was saved; one that fails the app's check is left out.
const summary = (row: DatabaseRow): GardenListItem => ({
  id: text(row, 'id'),
  ownerId: text(row, 'owner_id'),
  name: text(row, 'name'),
  dimensions: { widthCm: integer(row, 'width_cm'), lengthCm: integer(row, 'length_cm') },
  version: integer(row, 'version'),
  updatedAt: text(row, 'updated_at'),
  ...(validGardenLocation(row.location) ? { location: row.location } : {}),
});

function payload(document: GardenDocument) {
  const problem = invalidError(validateGarden(document));
  if (problem) throw problem;
  return { name: document.name.trim(), width_cm: document.dimensions.widthCm, length_cm: document.dimensions.lengthCm };
}
