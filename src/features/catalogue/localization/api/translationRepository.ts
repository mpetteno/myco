/*
 * Reads every translatable catalogue entry with its saved translations, and saves the
 * translations of one entry through save_catalogue_translations. The save names the loaded
 * version of the entry and of each translation, so a stale one is refused and nothing is
 * written. See docs/localization.md, "Supabase storage".
 */

import type {
  CatalogueTranslation,
  ContentLanguage,
  TranslatedFields,
  TranslationData,
  TranslationEntry,
} from '@/domain/catalogue/catalogueTranslation';
import { GardenStorageError, storageError, storageErrorForCode } from '@/shared/errors/gardenErrors';
import type { CodeMessages } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { READ_PAGE_SIZE } from '@/shared/supabase/paging';

const translationMessages: CodeMessages = {
  [errorCodes.rowChanged]: 'translation.conflict',
  [errorCodes.notAllowed]: 'translation.permission',
  [errorCodes.checkFailed]: 'translation.invalid',
  [errorCodes.invalidInput]: 'translation.invalid',
  [errorCodes.numberOutOfRange]: 'translation.invalid',
  [errorCodes.malformedValue]: 'translation.invalid',
};

export function translationError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  return storageErrorForCode(problem, translationMessages) ?? storageError('translation.connection');
}

export async function loadTranslations(userId: string): Promise<TranslationData> {
  const client = getSupabaseClient();
  async function pages<T>(table: string, columns: string, { byLocale = false } = {}): Promise<T[]> {
    const rows: T[] = [];
    for (let offset = 0; ; offset += READ_PAGE_SIZE) {
      let query = client.from(table).select(columns).order('entity').order('entry_id');
      if (byLocale) query = query.order('locale');
      const { data, error } = await query.range(offset, offset + READ_PAGE_SIZE - 1);
      if (error) throw translationError(error);
      rows.push(...(data as T[]));
      if (data.length < READ_PAGE_SIZE) return rows;
    }
  }
  const [entries, translations, admin] = await Promise.all([
    pages<TranslationEntry>('catalogue_translation_entries', 'entity,entry_id,source_version,source,label,context'),
    pages<CatalogueTranslation>(
      'catalogue_translations',
      'entity,entry_id,locale,source_version,version,fields,source_fields',
      { byLocale: true },
    ),
    client.from('catalogue_administrators').select('user_id').eq('user_id', userId).maybeSingle(),
  ]);
  if (admin.error) throw translationError(admin.error);
  return { entries, translations, isAdmin: !!admin.data };
}

export async function saveEntryTranslations(
  entry: TranslationEntry,
  changes: readonly { locale: ContentLanguage; current?: CatalogueTranslation; fields: TranslatedFields }[],
): Promise<CatalogueTranslation[]> {
  const { data, error } = await getSupabaseClient().rpc('save_catalogue_translations', {
    p_entity: entry.entity,
    p_entry_id: entry.entry_id,
    p_expected_source_version: Number(entry.source_version),
    p_translations: changes.map((change) => ({
      locale: change.locale,
      expected_version: change.current?.version ?? 0,
      fields: change.fields,
    })),
  });
  if (error) throw translationError(error);
  return data as CatalogueTranslation[];
}
