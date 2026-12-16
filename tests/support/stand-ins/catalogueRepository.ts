/*
 * The stand-in for catalogueRepository in the UI tests: the catalogue is the fixture's
 * `catalogue` (`catalogueLoadError` fails its load, `adminCheckError` the administrator check),
 * and a save is logged in `writes`. A saved family also appears in the reference rows, as the
 * database would show it on the next load. The person administers the catalogue when every
 * catalogue the fixture holds says so, and never without a fixture.
 */

import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import type * as Real from '@/features/catalogue/api/catalogueRepository';
import { toDataError } from '@/shared/errors/dataError';
import type { Mutable } from '@/shared/types/mutable';

import { wordedBy } from './failures';
import { catalogueWrite, clone, fixture, fixtureIfSet, noteRead, offline, savedRevision, standsInFor } from './fixture';

export const loadCatalogue: typeof Real.loadCatalogue = async () => {
  noteRead('plants');
  const { catalogue, catalogueLoadError } = fixture();
  if (catalogueLoadError) throw toDataError(offline, catalogueTexts);
  if (!catalogue) throw new Error('No catalogue in the stand-in fixture');
  return clone(catalogue);
};

export const isCatalogueAdmin: typeof Real.isCatalogueAdmin = async () => {
  noteRead('administrator');
  const data = fixtureIfSet();
  if (!data) return false;
  if (data.adminCheckError) throw toDataError(offline, catalogueTexts);
  const held = [data.catalogue, data.references, data.mulchCatalogue, data.groundCatalogue, data.translations];
  const flags = held.flatMap((catalogue) => (catalogue ? [catalogue.isAdmin] : []));
  return flags.length > 0 && flags.every(Boolean);
};

async function save<T>(table: string, details: object, current?: { id: string; version: number }): Promise<T> {
  await catalogueWrite({ table, details, current }, wordedBy(catalogueTexts));
  return { ...details, ...savedRevision(current, 'new') } as T;
}

export const saveFamily: typeof Real.saveFamily = async (details, current) => {
  const saved = await save<Awaited<ReturnType<typeof Real.saveFamily>>>('families', details, current);
  const data = fixture();
  if (data.catalogue)
    (data.catalogue as Mutable<typeof data.catalogue>).families = [
      ...data.catalogue.families.filter((item) => item.id !== saved.id),
      saved,
    ];
  if (data.references)
    (data.references as Mutable<typeof data.references>).plant_families = [
      ...data.references.plant_families.filter((item) => item.id !== saved.id),
      { ...saved, plant_spacing_cm: saved.plantSpacingCm, row_spacing_cm: saved.rowSpacingCm },
    ];
  return saved;
};

export const savePlant: typeof Real.savePlant = (details, current) => save('plants', details, current);

standsInFor<typeof Real>({ isCatalogueAdmin, loadCatalogue, saveFamily, savePlant });
