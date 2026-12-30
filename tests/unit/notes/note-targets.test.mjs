import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { noteTargets, ...model } = await loadModule('src/domain/notes/notes.ts', 'note-targets');

after(cleanupModules);

const leek = { id: 'leek', name: 'Leek', typeVersion: 1 };

const sown = (count, date = '2026-03-01') => ({
  date,
  changes: [{ crop: leek, sown: count, transplanted: 0, lost: 0, discarded: 0 }],
});

const garden = {
  beds: [{ id: 'bed-a', name: 'Herbs', areaPlan: { areas: [{ id: 'area-a' }] } }],
  composters: [{ id: 'bin', name: 'Bin' }],
};

const targets = (events, today = '2026-03-10') =>
  noteTargets(garden, () => 'Area 1', { events, today, plantName: (crop) => crop.name });

test('a note can be about the garden, the seedbed, each bed and area, and each composter', () => {
  assert.deepEqual(targets([]), [
    { kind: 'garden' },
    { kind: 'seedbed' },
    { kind: 'bed', id: 'bed-a', label: 'Herbs' },
    { kind: 'area', id: 'area-a', bedId: 'bed-a', label: 'Herbs › Area 1', name: 'Area 1' },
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

test('a bed target is labelled with the name of the bed', () => {
  assert.deepEqual(model.bedNoteTarget({ id: 'bed-a', name: 'Herbs', width: 120 }), {
    kind: 'bed',
    id: 'bed-a',
    label: 'Herbs',
  });
  assert.deepEqual(model.wholeSeedbed, { kind: 'seedbed' });
});

test("an area target keeps the area's name apart from its label", () => {
  const bed = { id: 'bed-a', name: 'Herbs › Kitchen' };
  assert.deepEqual(model.areaNoteTarget(bed, { id: 'area-a' }, 'Basil'), {
    kind: 'area',
    id: 'area-a',
    bedId: 'bed-a',
    label: 'Herbs › Kitchen › Basil',
    name: 'Basil',
  });
  // The targets of a garden are made the same way.
  assert.deepEqual(targets([])[3], model.areaNoteTarget(garden.beds[0], { id: 'area-a' }, 'Area 1'));
});
