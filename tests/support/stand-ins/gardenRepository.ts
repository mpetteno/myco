/*
 * The stand-in for gardenRepository in the UI tests: gardens come from the test's fixture
 * (`gardens`, `currentGarden`, `historyDocument`), and a refusal is the error the real
 * repository throws. Creating a garden is outside every fixture and fails.
 */

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type * as Real from '@/features/gardens/api/gardenRepository';
import { gardenStorageError, dataError, messageForCode } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';

import { clone, fixture, logTo, passGate, refusal, standsInFor } from './fixture';

// The refusals of a delete the real repository names, as it names them.
const deleteRefusals = {
  [errorCodes.rowChanged]: 'editor.deleteConflict',
  [errorCodes.notAllowed]: 'editor.deleteOwner',
} as const;

export const listGardens: typeof Real.listGardens = async () => {
  const data = fixture();
  if (data.gardenListGate) return data.gardenListGate;
  return clone(data.gardens ?? []);
};

export const loadGarden: typeof Real.loadGarden = async (id) => {
  const data = fixture();
  if (id === data.deniedGardenId) throw gardenStorageError(refusal('42501'));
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
  if (!found) throw dataError('editor.gardenGone');
  return clone(found as SavedGarden);
};

export const createGarden: typeof Real.createGarden = async () => {
  throw new Error('Garden creation is outside the stand-in fixture');
};

export const deleteGarden: typeof Real.deleteGarden = async (garden) => {
  const data = fixture();
  logTo('gardenDeletions', garden);
  await passGate(data.gardenDelete, (problem) =>
    messageForCode(problem, deleteRefusals) ? gardenStorageError(problem, deleteRefusals) : problem,
  );
  data.gardens = data.gardens?.filter((item) => item.id !== garden.id);
};

export const saveGardenName: typeof Real.saveGardenName = async (current, name) => ({
  ...current,
  name,
  version: current.version + 1,
});

export const saveGardenLocation: typeof Real.saveGardenLocation = async (current, location) => ({
  ...current,
  location,
  version: current.version + 1,
});

standsInFor<typeof Real>({
  listGardens,
  loadGarden,
  createGarden,
  deleteGarden,
  saveGardenName,
  saveGardenLocation,
});
