/*
 * Reads the reference catalogue whole: cultivars, care guidance, depths, rotation rules, planting
 * calendars and mulch categories, with the crops and families they name. Saves one row of a table
 * the shared reference editor edits. See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import { referenceTables } from '@/domain/catalogue/referenceModel';
import type { ReferenceRow, ReferenceData } from '@/domain/catalogue/referenceModel';
import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import { removeCatalogueEntry } from '@/features/catalogue/api/catalogueRemovalRepository';
import type { SharedReferenceTable } from '@/features/catalogue/reference/utils/referenceSections';
import { photoTexts } from '@/shared/photos/photoStorage';
import { getSupabaseClient } from '@/shared/supabase/client';
import { saveRow } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';

export const removeCultivar = (current: ReferenceRow): Promise<void> => removeCatalogueEntry('cultivar', current);

/** The reference tables; the administrator flag is read apart (queries.ts). */
export async function loadReferenceData(): Promise<Omit<ReferenceData, 'isAdmin'>> {
  const tables = [...referenceTables, 'crops', 'plant_families', 'calendar_windows'] as const;
  const client = getSupabaseClient();
  const results = await Promise.all(
    tables.map((table) =>
      readAll(
        (from, to) => client.from(table).select('*').order('created_at').order('id').range(from, to),
        catalogueTexts,
      ),
    ),
  );
  // The rows are the domain types: each table name is a key of the reference data.
  return Object.fromEntries(tables.map((table, index) => [table, results[index]])) as unknown as Omit<
    ReferenceData,
    'isAdmin'
  >;
}

export async function saveReference(
  table: SharedReferenceTable,
  payload: Record<string, unknown>,
  current?: ReferenceRow,
): Promise<ReferenceRow> {
  // A photo the database no longer accepts keeps its own words. No row back: the entry changed
  // elsewhere, went away, or the caller may no longer write.
  const row = await saveRow(
    table,
    '*',
    { values: payload, loaded: current },
    { ...catalogueTexts, ...photoTexts, conflict: 'catalogue.saveConflict' },
  );
  return row as ReferenceRow;
}
