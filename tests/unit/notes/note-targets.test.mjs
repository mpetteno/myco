import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { noteTargets } = await loadModule('src/domain/notes/noteModel.ts', 'note-targets');

after(cleanupModules);

const leek = { id: 'leek', name: 'Leek', typeVersion: 1 };

const sown = (count, date = '2026-03-01') => ({
  date,
  changes: [{ plant: leek, sown: count, transplanted: 0, lost: 0, discarded: 0 }],
});

const garden = {
  beds: [{ id: 'bed-a', name: 'Herbs', areaPlan: { areas: [{ id: 'area-a' }] } }],
  composters: [{ id: 'bin', name: 'Bin' }],
};

const targets = (events, today = '2026-03-10') =>
  noteTargets(garden, () => 'Area 1', { events, today, plantName: (plant) => plant.name });

test('a note can be about the garden, the seedbed, each bed and area, and each composter', () => {
  assert.deepEqual(targets([]), [
    { kind: 'garden' },
    { kind: 'seedbed' },
    { kind: 'bed', id: 'bed-a', label: 'Herbs' },
    { kind: 'area', id: 'area-a', bedId: 'bed-a', label: 'Herbs › Area 1' },
    { kind: 'composter', id: 'bin', label: 'Bin' },
  ]);
});

test('a note can be about a crop only while it has seedlings in the seedbed that day', () => {
  const crop = { kind: 'seedbed_crop', id: 'leek', label: 'Leek' };
  assert.deepEqual(targets([sown(6)])[2], crop);
  assert.equal(
    targets([sown(6, '2026-03-20')]).some((target) => target.kind === 'seedbed_crop'),
    false,
  );
});
