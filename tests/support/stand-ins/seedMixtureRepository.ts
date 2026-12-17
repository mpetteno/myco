/*
 * The stand-in for seedMixtureRepository in the UI tests: the mixtures are the fixture's
 * `seedMixtures`, and a save is logged in `writes` and stored, as the database would keep it.
 */

import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import type * as Real from '@/features/catalogue/seed-mixtures/api/seedMixtureRepository';
import { toDataError } from '@/shared/errors/dataError';

import { wordedBy } from './failures';
import { catalogueWrite, clone, fixture, noteRead, offline, savedRevision, standsInFor } from './fixture';

export const loadSeedMixtures: typeof Real.loadSeedMixtures = async () => {
  noteRead('seed-mixtures');
  const data = fixture();
  if (data.mixtureLoadError) throw toDataError(offline, catalogueTexts);
  return clone(data.seedMixtures ?? []);
};

export const saveSeedMixture: typeof Real.saveSeedMixture = async (details, current) => {
  await catalogueWrite({ table: 'seed_mixtures', details, current }, wordedBy(catalogueTexts));
  const data = fixture();
  const row = { ...details, ...savedRevision(current, 'new-mix') };
  data.seedMixtures = [...(data.seedMixtures ?? []).filter((item) => item.id !== row.id), row];
  data.afterMixtureSave?.();
  return row.id;
};

standsInFor<typeof Real>({ loadSeedMixtures, saveSeedMixture });
