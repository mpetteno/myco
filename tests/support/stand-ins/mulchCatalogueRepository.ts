/*
 * The stand-in for mulchCatalogueRepository in the UI tests: the catalogue is the fixture's
 * `mulchCatalogue`, a save is logged in `writes`, and a removal goes through the catalogue
 * removal stand-in after the same check the real repository makes.
 */

import { isLivingMulch } from '@/domain/catalogue/mulchCatalogue';
import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import { mulchCatalogueError } from '@/features/catalogue/mulch-materials/api/mulchCatalogueErrors';
import type * as Real from '@/features/catalogue/mulch-materials/api/mulchCatalogueRepository';
import { storageError } from '@/shared/errors/gardenErrors';

import { removeCatalogueEntry } from './catalogueRemovalRepository';
import { catalogueWrite, clone, fixture, offline, savedRevision, standsInFor } from './fixture';

const noMulch = { types: [], categories: [], plants: undefined, isAdmin: false } as unknown as MulchCatalogue;

export const loadMulchCatalogue: typeof Real.loadMulchCatalogue = async () => {
  const data = fixture();
  if (data.mulchLoadError) throw mulchCatalogueError(offline);
  return clone(data.mulchCatalogue ?? noMulch);
};

export const saveMulchType: typeof Real.saveMulchType = async (details, current) => {
  await catalogueWrite({ table: 'mulch', details, current }, mulchCatalogueError);
  return {
    ...details,
    ...savedRevision(current, 'new-mulch'),
    name: details.name.trim(),
    notes: details.notes.trim(),
  };
};

export const removeMulchType: typeof Real.removeMulchType = async (current) => {
  if (isLivingMulch(current) || current.plantTypeId) throw storageError('mulch.livingFromPlants');
  return removeCatalogueEntry('mulch_type', current);
};

standsInFor<typeof Real>({ loadMulchCatalogue, saveMulchType, removeMulchType });
