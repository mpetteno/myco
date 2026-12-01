import { validGardenLocation } from './gardenLocation';
import type { GardenLocation } from './gardenLocation';
import { getSupabaseClient } from '../../shared/supabase/client';
import type { GardenDocument, GardenSummary, SavedGarden } from './gardenDocument';
import { validateGarden } from './gardenDocument';
import { GardenStorageError, gardenStorageError } from './gardenErrors';

const summaryColumns = 'id,owner_id,name,width_cm,length_cm,version,updated_at,location';
const columns = `${summaryColumns},beds`;
type Row = { id: string; owner_id: string; name: string; width_cm: number; length_cm: number;
  version: number; updated_at: string; location?: GardenLocation | null; beds?: SavedGarden['beds'] };
const summary = (row: Row): GardenSummary => ({ id: row.id, ownerId: row.owner_id, name: row.name,
  dimensions: { widthCm: row.width_cm, lengthCm: row.length_cm }, version: row.version, updatedAt: row.updated_at, ...(row.location ? { location: row.location } : {}) });

function saved(row: Row): SavedGarden {
  const garden = { ...summary(row), beds: row.beds ?? [] };
  if (validateGarden(garden)) throw new GardenStorageError('This saved garden contains an invalid layout.', false, 'editor.invalidSaved');
  return garden;
}

function payload(document: GardenDocument) {
  const error = validateGarden(document);
  if (error) throw new GardenStorageError(error);
  return { name: document.name.trim(), width_cm: document.dimensions.widthCm,
    length_cm: document.dimensions.lengthCm, beds: document.beds };
}

export async function listGardens(): Promise<GardenSummary[]> {
  const { data, error } = await getSupabaseClient().from('gardens').select(summaryColumns)
    .order('updated_at', { ascending: false });
  if (error) throw gardenStorageError(error);
  return (data as Row[]).map(summary);
}

export async function loadGarden(id: string): Promise<SavedGarden> {
  const { data, error } = await getSupabaseClient().from('gardens').select(columns).eq('id', id).maybeSingle();
  if (error) throw gardenStorageError(error);
  if (!data) throw new GardenStorageError('This garden is no longer available, or your access was removed.', false, 'editor.gardenGone');
  return saved(data as Row);
}

export async function createGarden(ownerId: string, document: GardenDocument): Promise<SavedGarden> {
  const body = payload(document);
  if (!validGardenLocation(document.location)) throw new GardenStorageError('Choose a supported garden region.', false, 'editor.requiredRegion');
  const { data, error } = await getSupabaseClient().from('gardens')
    .insert({ ...body, owner_id: ownerId, location: document.location }).select(columns).single();
  if (error) throw gardenStorageError(error);
  return saved(data as Row);
}

export async function saveGarden(current: SavedGarden, document: GardenDocument): Promise<SavedGarden> {
  const { data, error } = await getSupabaseClient().from('gardens').update(payload(document))
    .eq('id', current.id).eq('version', current.version).select(columns).maybeSingle();
  if (error) throw gardenStorageError(error);
  if (!data) throw new GardenStorageError('This garden changed in another session, or your access was removed. Reload the saved version or discard changes and reload your gardens.', true, 'editor.gardenConflict');
  return saved(data as Row);
}

export async function saveGardenLocation(current: SavedGarden, location: GardenLocation): Promise<SavedGarden> {
  if (!validGardenLocation(location)) throw new GardenStorageError('Choose a supported garden region.', false, 'editor.requiredRegion');
  const { data, error } = await getSupabaseClient().from('gardens').update({ location }).eq('id', current.id).eq('version', current.version).select(columns).maybeSingle();
  if (error) throw gardenStorageError(error);
  if (!data) throw new GardenStorageError('Garden changed; reload before changing its location.', true, 'editor.locationConflict');
  return saved(data as Row);
}

export async function deleteGarden(current: SavedGarden): Promise<void> {
  const { error } = await getSupabaseClient().rpc('delete_garden', { p_garden_id: current.id, p_expected_version: current.version });
  if (error?.code === '40001') throw new GardenStorageError('This garden changed in another session. Reload it before deleting.', true, 'editor.deleteConflict');
  if (error?.code === '42501') throw new GardenStorageError('Only the garden owner can delete this garden.', false, 'editor.deleteOwner');
  if (error) throw gardenStorageError(error);
}

export async function saveGardenName(current: SavedGarden, name: string): Promise<SavedGarden> {
  if (!name.trim() || name.trim().length > 100) throw new GardenStorageError('Enter a garden name of 1 to 100 characters.');
  const {data,error} = await getSupabaseClient().from('gardens').update({name:name.trim()}).eq('id',current.id).eq('version',current.version).select(columns).maybeSingle();
  if (error) throw gardenStorageError(error);
  if (!data) throw new GardenStorageError('This garden changed. Reload before renaming it.',true,'editor.gardenConflict');
  return saved(data as Row);
}
