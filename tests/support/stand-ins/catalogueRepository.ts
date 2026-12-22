/*
 * The stand-in for catalogueRepository in the UI tests: the catalogue is the fixture's
 * `catalogue` (`catalogueLoadError` fails its load, `catalogueLoadWait` holds it, `adminCheckError`
 * fails the administrator check, `adminCheckWait` holds it), and a save is logged in `writes` and kept in the fixture's catalogue, in the order of the names,
 * as the database shows it on the next load. The person administers the catalogue when every
 * catalogue the fixture holds says so, and never without a fixture.
 */

import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import type * as Real from '@/features/catalogue/api/catalogueRepository';
import { dataErrorOfKind, toDataError } from '@/shared/errors/dataError';
import type { Mutable } from '@/shared/types/mutable';

import { wordedBy } from './failures';
import {
  answer,
  catalogueWrite,
  clone,
  createdBefore,
  fixture,
  fixtureIfSet,
  noteRead,
  offline,
  savedRevision,
  standsInFor,
} from './fixture';

export const loadCatalogue: typeof Real.loadCatalogue = async () => {
  noteRead('plants');
  await fixture().catalogueLoadWait?.();
  const { catalogue, catalogueLoadError } = fixture();
  if (catalogueLoadError) throw toDataError(offline, catalogueTexts);
  if (!catalogue) throw new Error('No catalogue in the stand-in fixture');
  return clone(catalogue);
};

export const isCatalogueAdmin: typeof Real.isCatalogueAdmin = async () => {
  noteRead('administrator');
  const data = fixtureIfSet();
  if (!data) return false;
  await data.adminCheckWait?.();
  if (data.adminCheckError) throw toDataError(offline, catalogueTexts);
  const held = [data.catalogue, data.references, data.mulchCatalogue, data.groundCatalogue, data.translations];
  const flags = held.flatMap((catalogue) => (catalogue ? [catalogue.isAdmin] : []));
  return flags.length > 0 && flags.every(Boolean);
};

// A save of a family or a crop, logged in `writes` whatever it answers: a new one named `created`
// that an earlier press wrote is written over (createdBefore); a name another entry of `entries`
// has is refused; else it is written.
async function save<T extends { readonly id: string; readonly name: string; readonly version: number }>(
  table: string,
  { details, current, created }: { details: { readonly name: string }; current?: T; created?: string },
  entries: readonly T[],
): Promise<T> {
  const mapError = wordedBy(catalogueTexts);
  await catalogueWrite({ table, details, current, created }, mapError);
  const changed = () => dataErrorOfKind('conflict', catalogueTexts);
  const base = current ?? createdBefore(entries, { created, name: details.name }, { mapError, changed });
  return { ...details, ...savedRevision(base, created ?? 'new') } as unknown as T;
}

export const saveFamily: typeof Real.saveFamily = async (details, current, created?: string) => {
  const data = fixture();
  const saved = await save('families', { details, current, created }, data.catalogue?.families ?? []);
  if (data.catalogue)
    (data.catalogue as Mutable<typeof data.catalogue>).families = withSaved(data.catalogue.families, saved);
  answer('saveCatalogueEntry', wordedBy(catalogueTexts));
  return saved;
};

export const savePlant: typeof Real.savePlant = async (details, current, created?: string) => {
  const data = fixture();
  const crops = (data.catalogue?.plants ?? []).filter((item) => item.familyId === details.familyId);
  const saved = await save('plants', { details, current, created }, crops);
  if (data.catalogue)
    (data.catalogue as Mutable<typeof data.catalogue>).plants = withSaved(data.catalogue.plants, saved);
  answer('saveCatalogueEntry', wordedBy(catalogueTexts));
  return saved;
};

// `list` with `saved` in place of its old version, in the order of the names, as the database reads it.
function withSaved<Entry extends { readonly id: string; readonly name: string }>(
  list: readonly Entry[],
  saved: Entry,
): Entry[] {
  return [...list.filter((item) => item.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name));
}

standsInFor<typeof Real>({ isCatalogueAdmin, loadCatalogue, saveFamily, savePlant });
