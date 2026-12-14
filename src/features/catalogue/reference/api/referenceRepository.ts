/*
 * Reads the reference catalogue whole: cultivars, care guidance, depths, rotation rules, planting
 * calendars and mulch categories, with the crops and families they name. Saves one row to its
 * table, or a calendar entry with its month windows through save_calendar_entry.
 * See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import { referenceTables } from '@/domain/catalogue/referenceModel';
import type { ReferenceTable, ReferenceRow, ReferenceData } from '@/domain/catalogue/referenceModel';
import { catalogueError } from '@/features/catalogue/api/catalogueErrors';
import { removeCatalogueEntry } from '@/features/catalogue/api/catalogueRemovalRepository';
import { storageError } from '@/shared/errors/gardenErrors';
import { photoError } from '@/shared/photos/photoStorage';
import { getSupabaseClient } from '@/shared/supabase/client';
import { READ_PAGE_SIZE } from '@/shared/supabase/paging';

export const removeCultivar = (current: ReferenceRow): Promise<void> => removeCatalogueEntry('cultivar', current);

export async function loadReferenceData(userId: string): Promise<ReferenceData> {
  const tables = [...referenceTables, 'plant_types', 'plant_families', 'calendar_windows'] as const;
  const client = getSupabaseClient();
  const results = await Promise.all(
    tables.map(async (table) => {
      const rows: ReferenceRow[] = [];
      for (let offset = 0; ; offset += READ_PAGE_SIZE) {
        const { data, error } = await client
          .from(table)
          .select('*')
          .order('created_at')
          .order('id')
          .range(offset, offset + READ_PAGE_SIZE - 1);
        if (error) throw catalogueError(error);
        rows.push(...(data as readonly ReferenceRow[]));
        if (data.length < READ_PAGE_SIZE) return rows;
      }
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
  table: ReferenceTable,
  payload: Record<string, unknown>,
  current?: ReferenceRow,
  windows?: readonly { start_month: number; end_month: number }[],
): Promise<ReferenceRow> {
  if (!referenceTables.includes(table)) throw storageError('translation.errorFields');
  const client = getSupabaseClient();
  if (table === 'plant_calendar_entries') {
    const { data, error } = await client.rpc('save_calendar_entry', {
      p_entry_id: current?.id ?? null,
      p_expected_version: current?.version ?? null,
      p_details: payload,
      p_windows: windows ?? [],
    });
    if (error) throw catalogueError(error);
    return data as ReferenceRow;
  }
  const query = client.from(table);
  const { data, error } = current
    ? await query.update(payload).eq('id', current.id).eq('version', current.version).select('*').maybeSingle()
    : await query.insert(payload).select('*').single();
  if (error) throw photoError(error) ? error : catalogueError(error);
  if (!data) throw storageError('translation.errorStaleOrAccess');
  return data as ReferenceRow;
}
