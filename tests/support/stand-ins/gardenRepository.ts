/*
 * The stand-in for gardenRepository in the UI tests: gardens come from the test's fixture
 * (`gardens`, `currentGarden`, `historyDocument`, `uncoveredRegions`), and a refusal is the error the real
 * repository throws. Creating a garden is outside every fixture and fails.
 */

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { supportedRegions } from '@/domain/gardens/gardenLocation';
import { gardenDeleteTexts, gardenTexts } from '@/features/gardens/api/gardenErrors';
import type * as Real from '@/features/gardens/api/gardenRepository';
import { dataError, toDataError } from '@/shared/errors/dataError';

import { wordedBy } from './failures';
import { clone, fixture, logTo, passGate, refusal, standsInFor } from './fixture';

export const listGardens: typeof Real.listGardens = async () => {
  const data = fixture();
  if (data.gardenListGate) return data.gardenListGate;
  return clone(data.gardens ?? []);
};

export const loadCoveredRegions: typeof Real.loadCoveredRegions = async () => {
  const uncovered = fixture().uncoveredRegions ?? [];
  return supportedRegions.filter((region) => !uncovered.includes(region));
};

export const loadGarden: typeof Real.loadGarden = async (id) => {
  const data = fixture();
  if (id === data.deniedGardenId) throw toDataError(refusal('42501'), gardenTexts);
  if (data.currentGarden) return clone(data.currentGarden);
  if (data.historyDocument)
    return clone({
      ...data.historyDocument,
      id,
      ownerId: 'owner-a',
      version: 1,
      updatedAt: '2026-11-16T12:00:00Z',
    });
  const found = data.gardens?.find((garden) => garden.id === id);
  if (!found) throw dataError('editor.gardenGone', { kind: 'gone' });
  return clone(found as SavedGarden);
};

export const createGarden: typeof Real.createGarden = async () => {
  throw new Error('Garden creation is outside the stand-in fixture');
};

export const deleteGarden: typeof Real.deleteGarden = async (garden) => {
  const data = fixture();
  logTo('gardenDeletions', garden);
  await passGate(data.gardenDelete, wordedBy(gardenDeleteTexts));
  data.gardens = data.gardens?.filter((item) => item.id !== garden.id);
};

export const saveGardenName: typeof Real.saveGardenName = async (current, name) => {
  await passGate(fixture().gardenRename, wordedBy(gardenTexts));
  return { ...current, name, version: current.version + 1 };
};

export const saveGardenLocation: typeof Real.saveGardenLocation = async (current, location) => ({
  ...current,
  location,
  version: current.version + 1,
});

/** No screen reads a row: the import's own stand-in answers a garden. */
export const savedGardenFromRow: typeof Real.savedGardenFromRow = () => {
  throw new Error('Reading a garden row is outside the stand-in fixture');
};

standsInFor<typeof Real>({
  listGardens,
  loadCoveredRegions,
  loadGarden,
  createGarden,
  deleteGarden,
  saveGardenName,
  saveGardenLocation,
  savedGardenFromRow,
});
