import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const {
  committedGroupStatus,
  companionCrop,
  draftRowKey,
  editableSavedRows,
  greenManureDraftFromCut,
  itemStatus,
  manualDraftActivities,
  manualSowingCrops,
  positionCropKey,
  savedRow,
  storedProposal,
} = await loadModule('src/domain/activities/draftActivities.ts', 'planner-rows');

const { activityKey } = await loadModule('src/domain/activities/activityProposals.ts', 'planner-rows-keys');
after(cleanupModules);

const leek = { id: 'leek', name: 'Leek' };

const line = (crop, bedId = 'bed', areaId = 'rows') => ({
  crop,
  planned: 6,
  buffer: 0,
  sources: [{ bedId, areaId, count: 6 }],
});

const row = (details) => ({
  id: 'row',
  activityType: 'other',
  bedId: 'bed',
  title: 'Weed',
  notes: '',
  plannedDate: '',
  ...details,
});

const review = (related = []) => ({ related });
const source = (beds) => ({ garden: { beds } });

test('a row is saved without its proposal and named by it, so the same proposal finds it again', () => {
  const suggestion = { type: 'transplant', bedId: 'bed', areaId: 'rows', seedbedLines: [line(leek)] };
  const saved = savedRow(row({ activityType: 'transplant', areaId: 'rows', suggestion, seedbedLines: [line(leek)] }));

  assert.equal(saved.suggestion, undefined);
  assert.equal(saved.seedbedLines, undefined);
  assert.equal(saved.sowingLines, undefined);
  assert.equal(saved.activityKey, activityKey(suggestion));
  assert.equal(draftRowKey(saved), `activity:${activityKey(suggestion)}`);
  assert.equal(storedProposal([saved], suggestion), saved);
});

test('a row added by hand is named by its own id, and a sowing batch keeps its lines', () => {
  const manual = savedRow(row({ id: 'weeding' }));
  assert.equal(manual.activityKey, undefined);
  assert.equal(draftRowKey(manual), 'manual:weeding');

  const batch = savedRow(row({ activityType: 'seedbed_sowing', sowingBatchId: 'batch', seedbedLines: [line(leek)] }));
  assert.deepEqual(batch.sowingLines, [line(leek)]);
});

test('scheduled rows, emptied transplants and cuts carried by their sowing are not edited again', () => {
  const key = activityKey({ type: 'transplant', bedId: 'bed', areaId: 'rows', transplantCropKey: 'leek' });
  const emptyBatch = { cropKey: 'leek', source: 'seedbed', positions: [], seedbedCount: 0 };
  const saved = [
    row({ id: 'scheduled' }),
    row({ id: 'proposed', activityKey: key, transplantBatch: emptyBatch, plannedDate: '2026-04-01' }),
    row({ id: 'by-hand', transplantBatch: emptyBatch }),
    row({
      id: 'sowing',
      greenManureDraft: { profile: 'spring', cutDate: '', cutDetails: { title: 'Cut', notes: '' } },
    }),
    row({ id: 'cut', greenManureCut: { profile: 'spring', sowingId: 'sowing' } }),
    row({ id: 'kept' }),
  ];

  const editable = editableSavedRows(saved, review([{ id: 'scheduled', status: 'planned' }]));

  assert.deepEqual(
    editable.map((item) => item.id),
    ['proposed', 'sowing', 'kept'],
  );
  assert.equal(editable[0].transplantBatch, undefined);
  assert.equal(editable[0].plannedDate, '');
});

test('rows added by hand come back for the beds that still exist; proposals come from the review', () => {
  const batch = row({
    id: 'batch',
    activityType: 'seedbed_sowing',
    bedId: '',
    sowingBatchId: 'b',
    sowingLines: [line(leek)],
  });
  const saved = [
    row({ id: 'weeding' }),
    row({ id: 'gone', bedId: 'removed' }),
    row({ id: 'proposed', activityKey: 'key' }),
    batch,
  ];

  const rows = manualDraftActivities(
    saved,
    source([{ id: 'bed', name: 'Bed', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 }]),
  );

  assert.deepEqual(
    rows.map((item) => item.id),
    ['weeding', 'batch'],
  );
  assert.deepEqual(rows[1].seedbedLines, [line(leek)]);
  assert.equal('sowingLines' in rows[1], false);
  assert.equal('activityKey' in rows[0], false);
});

test('a group of plan items is scheduled before it is completed, and cancelled only when nothing else is left', () => {
  const kinds = (...list) => list.map((kind) => ({ kind }));
  assert.equal(committedGroupStatus(kinds('completed', 'scheduled', 'cancelled')), 'scheduled');
  assert.equal(committedGroupStatus(kinds('completed', 'cancelled', 'draft')), 'completed');
  assert.equal(committedGroupStatus(kinds('cancelled', 'draft')), 'scheduled');
  assert.equal(committedGroupStatus(kinds('cancelled')), 'cancelled');
  assert.equal(itemStatus({ kind: 'draft' }), 'remaining');
  assert.equal(itemStatus({ kind: 'completed' }), 'completed');
});

test('a transplant plants its batch beside the sowing of that crop, and its positions stay those of its own crop', () => {
  const garlic = { id: 'garlic', name: 'Garlic' };
  const transplant = {
    type: 'transplant',
    bedId: 'bed',
    seedbedLines: [line(leek)],
    transplantBatch: { cropKey: 'garlic' },
  };

  assert.equal(companionCrop(transplant), 'garlic');
  assert.equal(positionCropKey(transplant), 'leek');
  assert.equal(positionCropKey({ ...transplant, transplantCropKey: 'onion' }), 'onion');
  assert.equal(positionCropKey({ seedbedLines: [line(leek), line(garlic)] }), undefined);
  assert.equal(companionCrop({ type: 'seedbed_sowing', bedId: 'bed', seedbedLines: [line(garlic)] }), 'garlic');
  assert.equal(companionCrop({ type: 'other', bedId: 'bed' }), undefined);
});

test('a green manure sowing keeps the date, the next crop and the details of its cut', () => {
  const workItems = [{ kind: 'tool', name: 'Scythe' }];
  const cut = row({
    activityType: 'green_manure_cut',
    plannedDate: '2027-05-01',
    title: 'Cut the clover',
    notes: 'Before flowering',
    workRecap: 'Two hours',
    workItems,
    greenManureCut: { profile: 'legume', nextCropDate: '2027-05-20' },
  });

  assert.deepEqual(greenManureDraftFromCut(cut, 'grass'), {
    profile: 'grass',
    cutDate: '2027-05-01',
    nextCropDate: '2027-05-20',
    cutDetails: { title: 'Cut the clover', notes: 'Before flowering', workRecap: 'Two hours', workItems },
  });
});

test('only the seedbed sowings among the rows count as crops sown by hand', () => {
  const garlic = { id: 'garlic', name: 'Garlic' };
  const rows = [
    row({ activityType: 'seedbed_sowing', seedbedLines: [line(leek), line(garlic)] }),
    row({ activityType: 'transplant', seedbedLines: [line({ id: 'onion', name: 'Onion' })] }),
    row({ activityType: 'seedbed_sowing' }),
  ];

  assert.deepEqual([...manualSowingCrops(rows)].sort(), ['garlic', 'leek']);
});
