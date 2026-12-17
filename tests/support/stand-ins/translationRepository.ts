/*
 * The stand-in for translationRepository in the UI tests: the entries and their translations
 * are the fixture's `translations`, none when the fixture has no such key or the test set no
 * fixture, and a save is logged in `writes` and stored, as the database would keep it.
 */

import { emptyTranslations } from '@/domain/catalogue/catalogueTranslation';
import type * as Real from '@/features/catalogue/localization/api/translationRepository';
import { toDataError } from '@/shared/errors/dataError';

import { catalogueWrite, clone, fixture, fixtureIfSet, noteRead, standsInFor } from './fixture';

export const loadTranslations: typeof Real.loadTranslations = async () => {
  noteRead('translations');
  return clone(fixtureIfSet()?.translations ?? emptyTranslations);
};

export const saveEntryTranslations: typeof Real.saveEntryTranslations = async (entry, changes) => {
  await catalogueWrite({ table: 'catalogue_translations', entry, changes }, toDataError);
  const data = fixture();
  const saved = changes.map((change) => ({
    entity: entry.entity,
    entry_id: entry.entry_id,
    locale: change.locale,
    source_version: entry.source_version,
    version: (change.current?.version ?? 0) + 1,
    fields: change.fields,
  }));
  const kept = (data.translations?.translations ?? []).filter(
    (row) =>
      !saved.some((item) => item.entity === row.entity && item.entry_id === row.entry_id && item.locale === row.locale),
  );
  data.translations = { ...(data.translations ?? emptyTranslations), translations: [...kept, ...saved] };
  return saved;
};

standsInFor<typeof Real>({ loadTranslations, saveEntryTranslations });
