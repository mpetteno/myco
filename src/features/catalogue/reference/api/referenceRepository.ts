/*
 * Reads the reference catalogue whole: cultivars, care guidance, depths, rotation rules, planting
 * calendars and mulch categories, with the crops and families they name. Saves one row of a table
 * the shared reference editor edits. See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import { referenceTables } from '@/domain/catalogue/referenceModel';
import type { ReferenceRow, ReferenceData } from '@/domain/catalogue/referenceModel';
import { catalogueError } from '@/features/catalogue/api/catalogueErrors';
import { removeCatalogueEntry } from '@/features/catalogue/api/catalogueRemovalRepository';
import type { SharedReferenceTable } from '@/features/catalogue/reference/utils/referenceSections';
import { storageError } from '@/shared/errors/gardenErrors';
import { photoError } from '@/shared/photos/photoStorage';
import { getSupabaseClient } from '@/shared/supabase/client';
import { readAll } from '@/shared/supabase/paging';

export const removeCultivar = (current: ReferenceRow): Promise<void> => removeCatalogueEntry('cultivar', current);

export async function loadReferenceData(userId: string): Promise<ReferenceData> {
  const tables = [...referenceTables, 'plant_types', 'plant_families', 'calendar_windows'] as const;
  const client = getSupabaseClient();
  const results = await Promise.all(
    tables.map(async (table) => {
      const { data, error } = await readAll((from, to) =>
        client.from(table).select('*').order('created_at').order('id').range(from, to),
      );
      if (error) throw catalogueError(error);
      return data as ReferenceRow[];
    }),
  );
  const admin = await client.from('catalogue_administrators').select('user_id').eq('user_id', userId).maybeSingle();
  if (admin.error) throw catalogueError(admin.error);
  return {
    ...Object.fromEntries(tables.map((table, index) => [table, results[index]])),
    isAdmin: !!admin.data,
  } as ReferenceData;
}

export async function saveReference(
  table: SharedReferenceTable,
  payload: Record<string, unknown>,
  current?: ReferenceRow,
): Promise<ReferenceRow> {
  const query = getSupabaseClient().from(table);
  const { data, error } = current
    ? await query.update(payload).eq('id', current.id).eq('version', current.version).select('*').maybeSingle()
    : await query.insert(payload).select('*').single();
  if (error) throw photoError(error) ? error : catalogueError(error);
  if (!data) throw storageError('translation.errorStaleOrAccess');
  return data as ReferenceRow;
}
