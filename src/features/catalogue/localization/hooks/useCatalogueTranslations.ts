/*
 * The catalogue's translations, read through the shared query, and the catalogue text a screen
 * shows in the person's language. Until the read answers, names show as they are stored.
 * See docs/localization.md.
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { catalogueText, emptyTranslations } from '@/domain/catalogue/catalogueTranslation';
import type { CatalogueText, CatalogueTranslation, TranslationData } from '@/domain/catalogue/catalogueTranslation';
import { translationsKey, translationsQuery } from '@/features/catalogue/api/queries';
import { toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The translations as a screen reads them, and the ways to read them again or add a saved one. */
export type CatalogueTranslations = {
  /** The entries and their translations as last read; none until a read succeeds. */
  readonly data: TranslationData;
  /** A read runs. */
  readonly loading: boolean;
  /** Why the last read failed. */
  readonly error?: DataError;
  /** Reads again; resolves when the read ends, whether it failed or not. */
  readonly refresh: () => Promise<void>;
  /** Writes a saved translation into the copy every screen reads. */
  readonly saved: (translation: CatalogueTranslation) => void;
};

export function useCatalogueTranslations(): CatalogueTranslations {
  const client = useQueryClient();
  const { data, error, isFetching, refetch } = useQuery(translationsQuery);
  return {
    data: data ?? emptyTranslations,
    loading: isFetching,
    error: error ? toDataError(error) : undefined,
    refresh: async () => {
      await refetch();
    },
    saved: (translation) =>
      client.setQueryData<TranslationData>(
        translationsKey,
        (current) => current && { ...current, translations: withSaved(current.translations, translation) },
      ),
  };
}

/** The catalogue's names and texts in the person's language. */
export function useCatalogueText(): CatalogueText {
  const { data = emptyTranslations } = useQuery(translationsQuery);
  const { locale } = useI18n();
  return useMemo(() => catalogueText(data, locale), [data, locale]);
}

// The translations with `saved` in place of the one for the same entry and language.
function withSaved(
  translations: readonly CatalogueTranslation[],
  saved: CatalogueTranslation,
): readonly CatalogueTranslation[] {
  const same = (row: CatalogueTranslation) =>
    row.entity === saved.entity && row.entry_id === saved.entry_id && row.locale === saved.locale;
  return [...translations.filter((row) => !same(row)), saved];
}
