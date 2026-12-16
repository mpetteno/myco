/*
 * The stand-in for referenceRepository in the UI tests: the reference rows are the fixture's
 * `references` (or what `referenceLoad` answers), a save is logged in `writes`, and removing a
 * cultivar goes through the catalogue removal stand-in.
 */

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import type * as Real from '@/features/catalogue/reference/api/referenceRepository';
import { toDataError } from '@/shared/errors/dataError';

import { removeCatalogueEntry } from './catalogueRemovalRepository';
import { wordedBy } from './failures';
import { catalogueWrite, clone, fixture, noteRead, offline, savedRevision, standsInFor } from './fixture';

const noReferences = {
  plant_cultivars: [],
  plant_guidance: [],
  plant_depths: [],
  calendar_profiles: [],
  calendar_coverage: [],
  plant_calendar_entries: [],
  rotation_rules: [],
  mulch_categories: [],
  crops: [],
  plant_families: [],
  calendar_windows: [],
  isAdmin: false,
} as unknown as ReferenceData;

export const loadReferenceData: typeof Real.loadReferenceData = async () => {
  noteRead('reference');
  const data = fixture();
  if (data.referenceLoadError) throw toDataError(offline, catalogueTexts);
  if (data.referenceLoad) return (await data.referenceLoad()) as ReferenceData;
  return clone(data.references ?? noReferences);
};

export const saveReference: typeof Real.saveReference = async (table, details, current) => {
  await catalogueWrite({ table, details, current }, wordedBy(catalogueTexts));
  return { ...details, ...savedRevision(current, 'new-reference') };
};

export const removeCultivar: typeof Real.removeCultivar = (current) => removeCatalogueEntry('cultivar', current);

standsInFor<typeof Real>({ loadReferenceData, saveReference, removeCultivar });
