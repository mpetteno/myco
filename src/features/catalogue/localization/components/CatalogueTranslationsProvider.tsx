import { createContext, useContext, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { catalogueText, emptyTranslations } from '@/domain/catalogue/catalogueTranslation';
import type { CatalogueText, CatalogueTranslation, TranslationData } from '@/domain/catalogue/catalogueTranslation';
import { loadTranslations } from '@/features/catalogue/localization/api/translationRepository';
import { toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';

type State = {
  data: TranslationData;
  loading: boolean;
  error?: DataError;
  refresh: () => Promise<void>;
  saved: (translation: CatalogueTranslation) => void;
};

const Context = createContext<State>({
  data: emptyTranslations,
  loading: false,
  refresh: async () => {},
  saved: () => {},
});

export function CatalogueTranslationsProvider({
  userId,
  children,
  initial,
}: {
  userId: string;
  children: ReactNode;
  initial?: TranslationData;
}) {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const [data, setData] = useState(initial ?? emptyTranslations),
    [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<DataError>();
  const request = useRef(0);
  // A new person loads again, unless data was given at the start.
  if (useChanged([userId]) && !initial) startLoading();
  const load = useEffectEvent(() => {
    if (!initial) void fetchTranslations();
  });
  useEffect(() => {
    const requests = request;
    load();
    return () => {
      requests.current++;
    };
  }, [userId]);
  function startLoading() {
    setLoading(true);
    setError(undefined);
  }
  async function refresh() {
    startLoading();
    await fetchTranslations();
  }
  // Only the latest request may change the state.
  async function fetchTranslations() {
    const generation = ++request.current;
    try {
      const next = await loadTranslations(userId);
      if (generation === request.current) setData(next);
    } catch (problem) {
      if (generation === request.current) setError(toDataError(problem));
    } finally {
      if (generation === request.current) setLoading(false);
    }
  }
  function saved(translation: CatalogueTranslation) {
    setData((current) => ({
      ...current,
      translations: [
        ...current.translations.filter(
          (row) =>
            !(
              row.entity === translation.entity &&
              row.entry_id === translation.entry_id &&
              row.locale === translation.locale
            ),
        ),
        translation,
      ],
    }));
  }
  return <Context value={{ data, loading, error, refresh, saved }}>{children}</Context>;
}

export const useCatalogueTranslations = (): State => useContext(Context);

export function useCatalogueText(): CatalogueText {
  const { data } = useCatalogueTranslations(),
    { locale } = useI18n();
  return useMemo(() => catalogueText(data, locale), [data, locale]);
}
