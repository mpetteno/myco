/*
 * Reads the mulch tables and saves or removes a material in mulch_types. Living mulch is chosen
 * as a plant: its choices are built from the plant catalogue where the two are read together
 * (the catalogue's queries.ts), and no living entry is saved or removed here.
 * See docs/mulch.md, "Categories and living mulch".
 */

import {
  isLivingMulch,
  mulchEstimateModes,
  mulchLooks,
  mulchRoles,
  validateMulchDetails,
} from '@/domain/catalogue/mulchCatalogue';
import type {
  MulchDetails,
  MulchEstimateMode,
  MulchLook,
  MulchRole,
  MulchType,
  MulchCategory,
  StoredMulch,
} from '@/domain/catalogue/mulchCatalogue';
import { mulchCategoryCodes } from '@/domain/catalogue/referenceOptions';
import type { MulchCategoryCode } from '@/domain/catalogue/referenceOptions';
import { removeCatalogueEntry } from '@/features/catalogue/api/catalogueRemovalRepository';
import { dataError, invalidError } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { saveRow } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';
import { checked, integer, oneOf, text } from '@/shared/supabase/rows';
import type { DatabaseRow } from '@/shared/supabase/rows';

import { mulchTexts } from './mulchCatalogueErrors';

const columns = 'id,name,notes,version,category_id,estimate_mode,default_depth_cm,role,look';

const categoryColumns = 'id,code,name,notes,version';

const isCategoryCode = oneOf<MulchCategoryCode>(mulchCategoryCodes);

const isEstimateMode = oneOf<MulchEstimateMode | null | undefined>([...mulchEstimateModes, null, undefined]);

const isRole = oneOf<MulchRole | null | undefined>([...mulchRoles, null, undefined]);

const isLook = oneOf<MulchLook>(mulchLooks);

export async function removeMulchType(current: MulchType): Promise<void> {
  if (isLivingMulch(current)) throw dataError('mulch.livingFromPlants');
  return removeCatalogueEntry('mulch_type', current);
}

/** The saved materials and the categories: the mulch tables only. */
export async function loadMulchCatalogue(): Promise<StoredMulch> {
  const client = getSupabaseClient();
  const [types, categoryRows] = await Promise.all([
    readAll(
      (from, to) => client.from('mulch_types').select(columns).order('name').order('id').range(from, to),
      mulchTexts,
    ),
    readAll(
      (from, to) => client.from('mulch_categories').select(categoryColumns).order('name').order('id').range(from, to),
      mulchTexts,
    ),
  ]);
  const categories = categoryRows.map(categoryFromRow);
  const stored = types.map(fromRow).map((type) => ({
    ...type,
    categoryCode: categories.find((item) => item.id === type.categoryId)?.code,
  }));
  return { types: stored, categories };
}

/** Saves a mulch material: `current` at its version, or a new one under the id `created`. */
export async function saveMulchType(details: MulchDetails, current?: MulchType, created?: string): Promise<MulchType> {
  if (current && isLivingMulch(current)) throw dataError('mulch.livingFromPlants');
  const problem = invalidError(validateMulchDetails(details));
  if (problem) throw problem;
  const payload = {
    name: details.name.trim(),
    notes: details.notes.trim(),
    category_id: details.categoryId,
    look: details.look,
    ...(details.estimateMode !== undefined && {
      estimate_mode: details.estimateMode,
      default_depth_cm: details.defaultDepthCm ?? null,
    }),
  };
  // No row back: the entry changed elsewhere, went away, or the caller may no longer write.
  const row = await saveRow(
    'mulch_types',
    columns,
    { values: payload, loaded: current, created },
    { ...mulchTexts, conflict: 'catalogue.saveConflict' },
  );
  return fromRow(row);
}

function fromRow(row: DatabaseRow): MulchType {
  const estimateMode = checked(row, 'estimate_mode', isEstimateMode);
  const role = checked(row, 'role', isRole);
  return {
    id: text(row, 'id'),
    name: text(row, 'name'),
    notes: text(row, 'notes'),
    version: integer(row, 'version'),
    categoryId: text(row, 'category_id'),
    ...(estimateMode != null && { estimateMode }),
    ...(row.default_depth_cm != null && { defaultDepthCm: Number(row.default_depth_cm) }),
    ...(role != null && { role }),
    look: checked(row, 'look', isLook),
  };
}

function categoryFromRow(row: DatabaseRow): MulchCategory {
  return {
    id: text(row, 'id'),
    code: checked(row, 'code', isCategoryCode),
    name: text(row, 'name'),
    notes: text(row, 'notes'),
    version: integer(row, 'version'),
  };
}
