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
import { dataError, validationError } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { saveRow } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';

import { mulchCatalogueError, mulchTexts } from './mulchCatalogueErrors';

const columns = 'id,name,notes,version,category_id,estimate_mode,default_depth_cm,role';

const categoryColumns = 'id,code,name,notes,version';

type MulchRow = {
  id: string;
  name: string;
  notes: string;
  version: number;
  category_id: string;
  estimate_mode?: MulchEstimateMode | null;
  default_depth_cm?: number | null;
  role?: MulchRole | null;
};

export async function removeMulchType(current: MulchType): Promise<void> {
  if (isLivingMulch(current)) throw dataError('mulch.livingFromPlants');
  return removeCatalogueEntry('mulch_type', current);
}

export async function loadMulchCatalogue(userId: string): Promise<MulchCatalogue> {
  const client = getSupabaseClient();
  const [types, admin, categoryResult] = await Promise.all([
    readAll((from, to) => client.from('mulch_types').select(columns).order('name').order('id').range(from, to)),
    client.from('catalogue_administrators').select('user_id').eq('user_id', userId).maybeSingle(),
    readAll((from, to) =>
      client.from('mulch_categories').select(categoryColumns).order('name').order('id').range(from, to),
    ),
  ]);
  if (types.error) throw mulchCatalogueError(types.error);
  if (admin.error) throw mulchCatalogueError(admin.error);
  if (categoryResult.error) throw mulchCatalogueError(categoryResult.error);
  const plants = await loadCatalogue(userId);
  const categories = (categoryResult.data ?? []) as readonly MulchCategory[];
  const stored = (types.data as readonly MulchRow[]).map(fromRow).map((type) => ({
    ...type,
    categoryCode: categories.find((item) => item.id === type.categoryId)?.code,
  }));
  return { types: [...stored, ...livingMulchTypes(plants, categories)], categories, plants, isAdmin: !!admin.data };
}

export async function saveMulchType(details: MulchDetails, current?: MulchType): Promise<MulchType> {
  if (current && isLivingMulch(current)) throw dataError('mulch.livingFromPlants');
  const problem = validationError((t) => validateMulchDetails(details, t));
  if (problem) throw problem;
  const payload = {
    name: details.name.trim(),
    notes: details.notes.trim(),
    category_id: details.categoryId,
    ...(details.estimateMode !== undefined && {
      estimate_mode: details.estimateMode,
      default_depth_cm: details.defaultDepthCm ?? null,
    }),
  };
  // No row back: the entry changed elsewhere, went away, or the caller may no longer write.
  const row = await saveRow(
    'mulch_types',
    columns,
    { values: payload, loaded: current },
    { ...mulchTexts, conflict: 'mulch.errorStaleOrAccess' },
  );
  return fromRow(row as MulchRow);
}

const fromRow = (row: MulchRow): MulchType => ({
  id: row.id,
  name: row.name,
  notes: row.notes,
  version: row.version,
  categoryId: row.category_id,
  ...(row.estimate_mode != null && { estimateMode: row.estimate_mode }),
  ...(row.default_depth_cm != null && { defaultDepthCm: Number(row.default_depth_cm) }),
  ...(row.role != null && { role: row.role }),
});
