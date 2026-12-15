/*
 * Reads the mulch catalogue and saves or removes a material in mulch_types. Living mulch is
 * chosen as a plant: its choices are built from the plants that allow it, a stored living row is
 * never offered, and no living entry is saved or removed here.
 * See docs/mulch.md, "Categories and living mulch".
 */

import { livingMulchTypes, isLivingMulch, validateMulchDetails } from '@/domain/catalogue/mulchCatalogue';
import type {
  MulchCatalogue,
  MulchDetails,
  MulchEstimateMode,
  MulchRole,
  MulchType,
  MulchCategory,
} from '@/domain/catalogue/mulchCatalogue';
import { removeCatalogueEntry } from '@/features/catalogue/api/catalogueRemovalRepository';
import { loadCatalogue } from '@/features/catalogue/api/catalogueRepository';
import { storageError, validationError } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { readAll } from '@/shared/supabase/paging';

import { mulchCatalogueError } from './mulchCatalogueErrors';

const columns = 'id,name,notes,version,category_id,plant_type_id,cultivar_id,estimate_mode,default_depth_cm,role';

type MulchRow = {
  id: string;
  name: string;
  notes: string;
  version: number;
  category_id?: string | null;
  plant_type_id?: string | null;
  cultivar_id?: string | null;
  estimate_mode?: MulchEstimateMode | null;
  default_depth_cm?: number | null;
  role?: MulchRole | null;
};

export async function removeMulchType(current: MulchType): Promise<void> {
  if (isLivingMulch(current) || current.plantTypeId) throw storageError('mulch.livingFromPlants');
  return removeCatalogueEntry('mulch_type', current);
}

export async function loadMulchCatalogue(userId: string): Promise<MulchCatalogue> {
  const client = getSupabaseClient();
  const [types, admin, categoryResult] = await Promise.all([
    readAll((from, to) => client.from('mulch_types').select(columns).order('name').order('id').range(from, to)),
    client.from('catalogue_administrators').select('user_id').eq('user_id', userId).maybeSingle(),
    readAll((from, to) => client.from('mulch_categories').select('*').order('name').order('id').range(from, to)),
  ]);
  if (types.error) throw mulchCatalogueError(types.error);
  if (admin.error) throw mulchCatalogueError(admin.error);
  if (categoryResult.error) throw mulchCatalogueError(categoryResult.error);
  const plants = await loadCatalogue(userId);
  const categories = (categoryResult.data ?? []) as readonly MulchCategory[];
  const stored = (types.data as readonly MulchRow[]).map(fromRow).map((type) => ({
    ...type,
    categoryCode: categories.find((item) => item.id === type.categoryId)?.code,
    // Living mulch is chosen as a plant: a stored living row is never an independent choice.
    available: !isLivingMulch(type, categories),
  }));
  return { types: [...stored, ...livingMulchTypes(plants, categories)], categories, plants, isAdmin: !!admin.data };
}

export async function saveMulchType(details: MulchDetails, current?: MulchType): Promise<MulchType> {
  if ((current && (isLivingMulch(current) || current.plantTypeId)) || details.plantTypeId || details.cultivarId)
    throw storageError('mulch.livingFromPlants');
  const problem = validationError((t) => validateMulchDetails(details, t));
  if (problem) throw problem;
  const payload = {
    name: details.name.trim(),
    notes: details.notes.trim(),
    category_id: details.categoryId ?? null,
    plant_type_id: details.plantTypeId ?? null,
    cultivar_id: details.cultivarId ?? null,
    ...(details.estimateMode !== undefined && {
      estimate_mode: details.estimateMode,
      default_depth_cm: details.defaultDepthCm ?? null,
    }),
  };
  const query = getSupabaseClient().from('mulch_types');
  const { data, error } = current
    ? await query.update(payload).eq('id', current.id).eq('version', current.version).select(columns).maybeSingle()
    : await query.insert(payload).select(columns).single();
  if (error) throw mulchCatalogueError(error);
  if (!data) throw storageError('mulch.errorStaleOrAccess');
  return fromRow(data);
}

const fromRow = (row: MulchRow): MulchType => ({
  id: row.id,
  name: row.name,
  notes: row.notes,
  version: row.version,
  categoryId: row.category_id ?? null,
  plantTypeId: row.plant_type_id ?? null,
  cultivarId: row.cultivar_id ?? null,
  ...(row.estimate_mode != null && { estimateMode: row.estimate_mode }),
  ...(row.default_depth_cm != null && { defaultDepthCm: Number(row.default_depth_cm) }),
  ...(row.role != null && { role: row.role }),
});
