/*
 * The catalogue's translations, read through the shared query, and the catalogue text a screen
 * shows in the person's language. Until the read answers, names show as they are stored.
 * See docs/localization.md.
 */

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { catalogueText, emptyTranslations } from '@/domain/catalogue/catalogueTranslation';
import type { CatalogueText, CatalogueTranslations } from '@/domain/catalogue/catalogueTranslation';
import { translationsQuery } from '@/features/catalogue/api/queries';
import { toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The translations as a screen reads them, and the way to read them again. */
export type CatalogueTranslationsState = {
  /** The entries and their translations as last read; none until a read succeeds. */
  readonly translations: CatalogueTranslations;
  /** A read runs. */
  readonly loading: boolean;
  /** Why the last read failed. */
  readonly error?: DataError;
  /** Reads again; resolves when the read ends, whether it failed or not. */
  readonly reload: () => Promise<void>;
};

export function useCatalogueTranslations(): CatalogueTranslationsState {
  const { data, error, isFetching, refetch } = useQuery(translationsQuery);
  return {
    translations: data ?? emptyTranslations,
    loading: isFetching,
    error: error ? toDataError(error) : undefined,
    reload: async () => {
      await refetch();
    },
  };
}

/** The catalogue's names and texts in the person's language. */
export function useCatalogueText(): CatalogueText {
  const { data = emptyTranslations } = useQuery(translationsQuery);
  const { locale } = useI18n();
  // Kept by hand: it builds the lookup of every translation, and the screens' kept values read it.
  return useMemo(() => catalogueText(data, locale), [data, locale]);
}
