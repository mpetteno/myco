import { getSupabaseClient } from '../../shared/supabase/client';
import { GardenStorageError } from '../gardens/gardenErrors';
import type { CatalogueEntity, CatalogueTranslation, ContentLanguage, TranslatedFields, TranslationData, TranslationEntry } from './catalogueTranslation';

export function translationError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  const code = problem && typeof problem === 'object' && 'code' in problem ? problem.code : '';
  if (code === '40001') return new GardenStorageError('The entry or translation changed. Refresh before saving again.', true, 'translation.conflict');
  if (code === '42501') return new GardenStorageError('Only catalogue administrators can edit translations.', false, 'translation.permission');
  if (['23514', '22023', '22003', '22P02'].includes(String(code))) return new GardenStorageError('Check the language, fields and text lengths.', false, 'translation.invalid');
  if (['42P01', '42883', 'PGRST202', 'PGRST204', 'PGRST205'].includes(String(code))) return new GardenStorageError('Catalogue translations are not available yet.', false, 'translation.unavailable');
  return new GardenStorageError('Could not load or save catalogue translations. Check your connection and try again.', false, 'translation.connection');
}

export async function loadTranslations(userId: string): Promise<TranslationData> {
  const client = getSupabaseClient();
  async function pages<T>(table: string, columns: string, translation = false): Promise<T[]> {
    const rows: T[] = [];
    for (let offset = 0; ; offset += 200) {
      let query = client.from(table).select(columns).order('entity').order('entry_id');
      if (translation) query = query.order('locale');
      const { data, error } = await query.range(offset, offset + 199);
      if (error) throw translationError(error);
      rows.push(...data as T[]);
      if (data.length < 200) return rows;
    }
  }
  const [entries, translations, admin] = await Promise.all([
    pages<TranslationEntry>('catalogue_translation_entries', 'entity,entry_id,source_version,source,label,context'),
    pages<CatalogueTranslation>('catalogue_translations', 'entity,entry_id,locale,source_version,version,fields,source_fields', true),
    client.from('catalogue_administrators').select('user_id').eq('user_id', userId).maybeSingle(),
  ]);
  if (admin.error) throw translationError(admin.error);
  return { entries, translations, isAdmin: !!admin.data };
}

export async function saveTranslation(entry: TranslationEntry, locale: ContentLanguage, current: CatalogueTranslation | undefined, fields: TranslatedFields): Promise<CatalogueTranslation> {
  const { data, error } = await getSupabaseClient().rpc('myco_save_catalogue_translation', {
    p_entity: entry.entity as CatalogueEntity, p_entry_id: entry.entry_id, p_locale: locale,
    p_expected_source_version: Number(entry.source_version), p_expected_version: current?.version ?? 0, p_fields: fields,
  });
  if (error) throw translationError(error);
  return data as CatalogueTranslation;
}

export async function saveEntryTranslations(entry: TranslationEntry, changes: { locale: ContentLanguage; current?: CatalogueTranslation; fields: TranslatedFields }[]): Promise<CatalogueTranslation[]> {
  const { data, error } = await getSupabaseClient().rpc('myco_save_catalogue_translations', {
    p_entity: entry.entity, p_entry_id: entry.entry_id, p_expected_source_version: Number(entry.source_version),
    p_translations: changes.map(change => ({ locale: change.locale, expected_version: change.current?.version ?? 0, fields: change.fields })),
  });
  if (error) throw translationError(error);
  return data as CatalogueTranslation[];
}
