/*
 * The stand-in for seedMixtureRepository in the UI tests: the mixtures are the fixture's
 * `seedMixtures`, and a save is logged in `writes` and stored, as the database would keep it.
 */

import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import type * as Real from '@/features/catalogue/seed-mixtures/api/seedMixtureRepository';
import { toDataError } from '@/shared/errors/dataError';

import { wordedBy } from './failures';
import {
  answer,
  catalogueWrite,
  clone,
  createdBefore,
  fixture,
  noteRead,
  offline,
  refusal,
  savedRevision,
  standsInFor,
} from './fixture';

export const loadSeedMixtures: typeof Real.loadSeedMixtures = async () => {
  noteRead('seed-mixtures');
  const data = fixture();
  if (data.mixtureLoadError) throw toDataError(offline, catalogueTexts);
  return clone(data.seedMixtures ?? []);
};

export const saveSeedMixture: typeof Real.saveSeedMixture = async (details, current, created?: string) => {
  const mapError = wordedBy(catalogueTexts);
  await catalogueWrite({ table: 'seed_mixtures', details, current, created }, mapError);
  const data = fixture();
  const stored = data.seedMixtures ?? [];
  // The database's function refuses a mixture changed since the first press as changed (40001).
  const changed = () => mapError(refusal('40001'));
  const base = current ?? createdBefore(stored, { created, name: details.name }, { mapError, changed });
  const row = {
    ...details,
    name: details.name.trim(),
    notes: details.notes.trim(),
    ...savedRevision(base, created ?? 'new-mix'),
  };
  data.seedMixtures = [...stored.filter((item) => item.id !== row.id), row];
  data.afterMixtureSave?.();
  answer('saveCatalogueEntry', mapError);
  return clone(row);
};

standsInFor<typeof Real>({ loadSeedMixtures, saveSeedMixture });
