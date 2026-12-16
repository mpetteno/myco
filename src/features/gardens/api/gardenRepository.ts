/*
 * Reads, creates, renames, relocates and deletes gardens. The gardens row holds the name,
 * location, owner and starting size, never the layout, so a garden loaded here has no beds.
 * A change names the loaded version, and a stale version is reported as a conflict. Only the
 * owner renames, relocates and deletes a garden.
 * See docs/saved-gardens.md, "Garden identity and draft layouts".
 */

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { GardenDocument, GardenSummary, SavedGarden } from '@/domain/gardens/gardenDocument';
import { validateGarden } from '@/domain/gardens/gardenDocument';
import { validGardenLocation } from '@/domain/gardens/gardenLocation';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { gardenStorageError, gardenTexts, dataError, validationError } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { readOne } from '@/shared/supabase/database';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { readAll } from '@/shared/supabase/paging';
import { integer, rowOf, rowsOf, text } from '@/shared/supabase/rows';
import type { Row } from '@/shared/supabase/rows';

const columns = 'id,owner_id,name,width_cm,length_cm,version,updated_at,location';

const deleteMessages: ErrorTexts = {
  [errorCodes.rowChanged]: 'editor.deleteConflict',
  [errorCodes.notAllowed]: 'editor.deleteOwner',
};

const nameMessages: ErrorTexts = {
  [errorCodes.rowChanged]: 'editor.gardenConflict',
  [errorCodes.notAllowed]: 'editor.settingsOwner',
  [errorCodes.notFound]: 'editor.gardenGone',
};

const locationMessages: ErrorTexts = { ...nameMessages, [errorCodes.rowChanged]: 'editor.locationConflict' };

export async function listGardens(): Promise<GardenSummary[]> {
  const client = getSupabaseClient();
  const { data, error } = await readAll((from, to) =>
    client.from('gardens').select(columns).order('updated_at', { ascending: false }).order('id').range(from, to),
  );
  if (error) throw gardenStorageError(error);
  return rowsOf(data).map(summary);
}

export async function loadGarden(id: string): Promise<SavedGarden> {
  const row = await readOne(getSupabaseClient().from('gardens').select(columns).eq('id', id).maybeSingle(), {
    ...gardenTexts,
    gone: 'editor.gardenGone',
  });
  return saved(row);
}

/**
 * Creates a garden under `id`, made by the form and repeated when the same form retries. A retry
 * whose first insert went through, with its answer lost, finds the id taken and opens that garden.
 */
export async function createGarden(ownerId: string, document: GardenDocument, id: string): Promise<SavedGarden> {
  const body = payload(document);
  if (!validGardenLocation(document.location)) throw dataError('editor.requiredRegion');
  const { data, error } = await getSupabaseClient()
    .from('gardens')
    .insert({ id, ...body, owner_id: ownerId, location: document.location })
    .select(columns)
    .single();
  if (error?.code === errorCodes.duplicate) return loadGarden(id);
  if (error) throw gardenStorageError(error);
  return saved(rowOf(data));
}

export async function saveGardenLocation(current: SavedGarden, location: GardenLocation): Promise<SavedGarden> {
  if (!validGardenLocation(location)) throw dataError('editor.requiredRegion');
  const { data, error } = await getSupabaseClient().rpc('save_garden_location', {
    p_garden_id: current.id,
    p_expected_version: current.version,
    p_location: location,
  });
  if (error) throw gardenStorageError(error, locationMessages);
  return saved(rowOf(data));
}

export async function deleteGarden(current: SavedGarden): Promise<void> {
  const { error } = await getSupabaseClient().rpc('delete_garden', {
    p_garden_id: current.id,
    p_expected_version: current.version,
  });
  if (error) throw gardenStorageError(error, deleteMessages);
}

export async function saveGardenName(current: SavedGarden, name: string): Promise<SavedGarden> {
  if (!name.trim() || name.trim().length > MAX_NAME_LENGTH) throw dataError('editor.gardenNameInvalid');
  const { data, error } = await getSupabaseClient().rpc('save_garden_name', {
    p_garden_id: current.id,
    p_expected_version: current.version,
    p_name: name.trim(),
  });
  if (error) throw gardenStorageError(error, nameMessages);
  return saved(rowOf(data));
}

// The location is JSON the database checked when it was saved.
const summary = (row: Row): GardenSummary => ({
  id: text(row, 'id'),
  ownerId: text(row, 'owner_id'),
  name: text(row, 'name'),
  dimensions: { widthCm: integer(row, 'width_cm'), lengthCm: integer(row, 'length_cm') },
  version: integer(row, 'version'),
  updatedAt: text(row, 'updated_at'),
  ...(row.location ? { location: row.location as GardenLocation } : {}),
});

function saved(row: Row): SavedGarden {
  return { ...summary(row), beds: [] };
}

function payload(document: GardenDocument) {
  const problem = validationError((t) => validateGarden(document, t));
  if (problem) throw problem;
  return { name: document.name.trim(), width_cm: document.dimensions.widthCm, length_cm: document.dimensions.lengthCm };
}
