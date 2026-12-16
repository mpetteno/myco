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
import type { ErrorTexts } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { call } from '@/shared/supabase/database';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { readAll } from '@/shared/supabase/paging';

const translationTexts: ErrorTexts = {
  [errorCodes.notFound]: 'translation.errorRemoved',
  [errorCodes.notAllowed]: 'translation.permission',
  [errorCodes.checkFailed]: 'translation.invalid',
  [errorCodes.invalidInput]: 'translation.invalid',
  [errorCodes.numberOutOfRange]: 'translation.invalid',
  [errorCodes.malformedValue]: 'translation.invalid',
};

/** One language of an entry as a save writes it: its saved row, if it has one, and its values as edited. */
export type TranslationChange = {
  readonly locale: ContentLanguage;
  readonly current?: CatalogueTranslation;
  readonly fields: TranslatedFields;
};

/** Every entry and its translations; the administrator flag is read apart (queries.ts). */
export async function loadTranslations(): Promise<Omit<TranslationData, 'isAdmin'>> {
  const client = getSupabaseClient();
  const [entries, translations] = await Promise.all([
    readAll(
      (from, to) =>
        client
          .from('catalogue_translation_entries')
          .select('entity,entry_id,source_version,source,label,context')
          .order('entity')
          .order('entry_id')
          .range(from, to),
      translationTexts,
    ),
    readAll(
      (from, to) =>
        client
          .from('catalogue_translations')
          .select('entity,entry_id,locale,source_version,version,fields,source_fields')
          .order('entity')
          .order('entry_id')
          .order('locale')
          .range(from, to),
      translationTexts,
    ),
  ]);
  // The rows are the domain types: each names the columns of its table.
  return {
    entries: entries as TranslationEntry[],
    translations: translationsOf(translations),
  };
}

export async function saveEntryTranslations(
  entry: TranslationEntry,
  changes: readonly TranslationChange[],
): Promise<CatalogueTranslation[]> {
  const saved = await call(
    'save_catalogue_translations',
    {
      p_entity: entry.entity,
      p_entry_id: entry.entry_id,
      p_expected_source_version: Number(entry.source_version),
      p_translations: changes.map((change) => ({
        locale: change.locale,
        expected_version: change.current?.version ?? 0,
        fields: change.fields,
      })),
    },
    { texts: translationTexts },
  );
  return translationsOf(saved);
}

// The rows are the domain type: it names the columns of the table and of the function's answer.
function translationsOf(rows: unknown): CatalogueTranslation[] {
  return rows as CatalogueTranslation[];
}
