/*
 * The stand-in for mulchCatalogueRepository in the UI tests: the saved materials and the
 * categories are the fixture's `mulchCatalogue`, a save is logged in `writes` and kept there, and a removal
 * goes through the catalogue removal stand-in after the same check the real repository makes.
 */

import { isLivingMulch } from '@/domain/catalogue/mulchCatalogue';
import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import { mulchTexts } from '@/features/catalogue/mulch-materials/api/mulchCatalogueErrors';
import type * as Real from '@/features/catalogue/mulch-materials/api/mulchCatalogueRepository';
import { dataError, dataErrorOfKind, toDataError } from '@/shared/errors/dataError';
import type { Mutable } from '@/shared/types/mutable';

import { removeCatalogueEntry } from './catalogueRemovalRepository';
import { wordedBy } from './failures';
import {
  answer,
  catalogueWrite,
  clone,
  createdBefore,
  fixture,
  noteRead,
  offline,
  savedRevision,
  standsInFor,
} from './fixture';

export const loadMulchCatalogue: typeof Real.loadMulchCatalogue = async () => {
  noteRead('mulch');
  const data = fixture();
  if (data.mulchLoadError) throw toDataError(offline, mulchTexts);
  const { types = [], categories = [] } = data.mulchCatalogue ?? {};
  return clone({ types, categories });
};

export const saveMulchType: typeof Real.saveMulchType = async (details, current, created?: string) => {
  const mapError = wordedBy(mulchTexts);
  await catalogueWrite({ table: 'mulch', details, current, created }, mapError);
  const stored = fixture().mulchCatalogue as Mutable<MulchCatalogue> | undefined;
  const changed = () => dataErrorOfKind('conflict', { ...mulchTexts, conflict: 'catalogue.saveConflict' });
  const base = current ?? createdBefore(stored?.types ?? [], { created, name: details.name }, { mapError, changed });
  // The row keeps its role, which no save writes.
  const saved = {
    ...details,
    ...(base?.role && { role: base.role }),
    ...savedRevision(base, created ?? 'new-mulch'),
    name: details.name.trim(),
    notes: details.notes.trim(),
  };
  // What the next read answers: the saved material in place of its old version, in the order of the names.
  if (stored)
    stored.types = [...stored.types.filter((item) => item.id !== saved.id), saved].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  answer('saveCatalogueEntry', mapError);
  return saved;
};

export const removeMulchType: typeof Real.removeMulchType = async (current) => {
  if (isLivingMulch(current)) throw dataError('mulch.livingFromPlants');
  return removeCatalogueEntry('mulch_type', current);
};

standsInFor<typeof Real>({ loadMulchCatalogue, saveMulchType, removeMulchType });
