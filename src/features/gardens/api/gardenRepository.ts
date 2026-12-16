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
import { gardenStorageError, storageError, storageErrorForCode, validationError } from '@/shared/errors/gardenErrors';
import type { CodeMessages } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { readAll } from '@/shared/supabase/paging';

const columns = 'id,owner_id,name,width_cm,length_cm,version,updated_at,location';

type Row = {
  id: string;
  owner_id: string;
  name: string;
  width_cm: number;
  length_cm: number;
  version: number;
  updated_at: string;
  location?: GardenLocation | null;
};

const deleteMessages: CodeMessages = {
  [errorCodes.rowChanged]: 'editor.deleteConflict',
  [errorCodes.notAllowed]: 'editor.deleteOwner',
};

const nameMessages: CodeMessages = {
  [errorCodes.rowChanged]: 'editor.gardenConflict',
  [errorCodes.notAllowed]: 'editor.settingsOwner',
  [errorCodes.notFound]: 'editor.gardenGone',
};

const locationMessages: CodeMessages = { ...nameMessages, [errorCodes.rowChanged]: 'editor.locationConflict' };

export async function listGardens(): Promise<GardenSummary[]> {
  const client = getSupabaseClient();
  const { data, error } = await readAll((from, to) =>
    client.from('gardens').select(columns).order('updated_at', { ascending: false }).order('id').range(from, to),
  );
  if (error) throw gardenStorageError(error);
  return (data as readonly Row[]).map(summary);
}

export async function loadGarden(id: string): Promise<SavedGarden> {
  const { data, error } = await getSupabaseClient().from('gardens').select(columns).eq('id', id).maybeSingle();
  if (error) throw gardenStorageError(error);
  if (!data) throw storageError('editor.gardenGone');
  return saved(data);
}

/**
 * Creates a garden under `id`, made by the form and repeated when the same form retries. A retry
 * whose first insert went through, with its answer lost, finds the id taken and opens that garden.
 */
export async function createGarden(ownerId: string, document: GardenDocument, id: string): Promise<SavedGarden> {
  const body = payload(document);
  if (!validGardenLocation(document.location)) throw storageError('editor.requiredRegion');
  const { data, error } = await getSupabaseClient()
    .from('gardens')
    .insert({ id, ...body, owner_id: ownerId, location: document.location })
    .select(columns)
    .single();
  if (error?.code === errorCodes.duplicate) return loadGarden(id);
  if (error) throw gardenStorageError(error);
  return saved(data);
}

export async function saveGardenLocation(current: SavedGarden, location: GardenLocation): Promise<SavedGarden> {
  if (!validGardenLocation(location)) throw storageError('editor.requiredRegion');
  const { data, error } = await getSupabaseClient().rpc('save_garden_location', {
    p_garden_id: current.id,
    p_expected_version: current.version,
    p_location: location,
  });
  if (error) throw storageErrorForCode(error, locationMessages) ?? gardenStorageError(error);
  return saved(data as Row);
}

export async function deleteGarden(current: SavedGarden): Promise<void> {
  const { error } = await getSupabaseClient().rpc('delete_garden', {
    p_garden_id: current.id,
    p_expected_version: current.version,
  });
  if (error) throw storageErrorForCode(error, deleteMessages) ?? gardenStorageError(error);
}

export async function saveGardenName(current: SavedGarden, name: string): Promise<SavedGarden> {
  if (!name.trim() || name.trim().length > MAX_NAME_LENGTH) throw storageError('editor.gardenNameInvalid');
  const { data, error } = await getSupabaseClient().rpc('save_garden_name', {
    p_garden_id: current.id,
    p_expected_version: current.version,
    p_name: name.trim(),
  });
  if (error) throw storageErrorForCode(error, nameMessages) ?? gardenStorageError(error);
  return saved(data as Row);
}

const summary = (row: Row): GardenSummary => ({
  id: row.id,
  ownerId: row.owner_id,
  name: row.name,
  dimensions: { widthCm: row.width_cm, lengthCm: row.length_cm },
  version: row.version,
  updatedAt: row.updated_at,
  ...(row.location ? { location: row.location } : {}),
});

function saved(row: Row): SavedGarden {
  return { ...summary(row), beds: [] };
}

function payload(document: GardenDocument) {
  const problem = validationError((t) => validateGarden(document, t));
  if (problem) throw problem;
  return { name: document.name.trim(), width_cm: document.dimensions.widthCm, length_cm: document.dimensions.lengthCm };
}
