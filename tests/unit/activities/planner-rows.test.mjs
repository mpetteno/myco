import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { committedGroupStatus, draftRowKey, editableSavedRows, itemStatus, manualDraftRows, savedRow, storedProposal } =
  await loadModule('src/domain/activities/plannerRows.ts', 'planner-rows');

const { activityKey } = await loadModule('src/domain/activities/draftActivityPlan.ts', 'planner-rows-keys');
after(cleanupModules);

const leek = { id: 'leek', name: 'Leek' };

const line = (plant, bedId = 'bed', areaId = 'rows') => ({
  plant,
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
  const suggestion = { type: 'transplant', bedId: 'bed', areaId: 'rows', seedbedPlan: [line(leek)] };
  const saved = savedRow(row({ activityType: 'transplant', areaId: 'rows', suggestion, seedbedPlan: [line(leek)] }));

  assert.equal(saved.suggestion, undefined);
  assert.equal(saved.seedbedPlan, undefined);
  assert.equal(saved.sowingPlan, undefined);
  assert.equal(saved.activityKey, activityKey(suggestion));
  assert.equal(draftRowKey(saved), `activity:${activityKey(suggestion)}`);
  assert.equal(storedProposal([saved], suggestion), saved);
});

test('a row added by hand is named by its own id, and a sowing batch keeps its lines', () => {
  const manual = savedRow(row({ id: 'weeding' }));
  assert.equal(manual.activityKey, undefined);
  assert.equal(draftRowKey(manual), 'manual:weeding');

  const batch = savedRow(row({ activityType: 'seedbed_sowing', sowingBatchId: 'batch', seedbedPlan: [line(leek)] }));
  assert.deepEqual(batch.sowingPlan, [line(leek)]);
});

test('scheduled rows, emptied transplants and cuts carried by their sowing are not edited again', () => {
  const key = activityKey({ type: 'transplant', bedId: 'bed', areaId: 'rows', transplantCropKey: 'leek' });
  const emptyBatch = { cropKey: 'leek', source: 'seedbed', positions: [] };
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
    sowingPlan: [line(leek)],
  });
  const saved = [
    row({ id: 'weeding' }),
    row({ id: 'gone', bedId: 'removed' }),
    row({ id: 'proposed', activityKey: 'key' }),
    batch,
  ];

  const rows = manualDraftRows(
    saved,
    source([{ id: 'bed', name: 'Bed', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 }]),
  );

  assert.deepEqual(
    rows.map((item) => item.id),
    ['weeding', 'batch'],
  );
  assert.deepEqual(rows[1].seedbedPlan, [line(leek)]);
  assert.equal('sowingPlan' in rows[1], false);
  assert.equal('activityKey' in rows[0], false);
});

test('a transplant of one crop finds the row saved for its whole area, under an id of its own', () => {
  const area = { type: 'transplant', bedId: 'bed', areaId: 'rows', seedbedPlan: [line(leek), line({ id: 'chard' })] };
  const saved = [row({ id: 'area', activityType: 'transplant', areaId: 'rows', activityKey: activityKey(area) })];
  const crop = (transplantCropKey) => ({ type: 'transplant', bedId: 'bed', areaId: 'rows', transplantCropKey });

  assert.equal(storedProposal(saved, crop('leek')).id, 'area-leek');
  assert.equal(storedProposal(saved, crop('kale')), undefined);
  assert.equal(storedProposal(saved, { ...crop('leek'), areaId: 'other' }), undefined);
  assert.equal(storedProposal([{ ...saved[0], activityKey: 'not a key' }], crop('leek')), undefined);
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
