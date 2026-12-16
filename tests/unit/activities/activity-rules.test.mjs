import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { matchesActivityScope, orderDraftActivities } = await loadModule(
  'src/domain/activities/draftActivityPlan.ts',
  'rules-plan',
);

const { needsGroundPreparation, preparationTiming, seedbedShortages, seedbedTiming } = await loadModule(
  'src/domain/activities/draftActivityTiming.ts',
  'rules-timing',
);

const { greenManureCutWindow } = await loadModule('src/domain/activities/greenManurePlan.ts', 'rules-green-manure');

const { isTransplantBatch, transplantSourceCounts } = await loadModule(
  'src/domain/activities/transplantPositions.ts',
  'rules-transplant',
);

const { sameDocument, withListedCreator } = await loadModule(
  'src/domain/activities/gardenTimeline.ts',
  'rules-timeline',
);

const { monthGridDates } = await loadModule('src/domain/calendar/calendarMonth.ts', 'rules-month');

after(cleanupModules);

const leek = { id: 'leek', name: 'Leek', typeVersion: 1 };
const today = '2026-04-01';
const review = (proposals, related = []) => ({ proposals, related });

test('two bed-level proposals of one kind match only in the same bed', () => {
  const care = (bedId) => ({ type: 'care', bedId });
  assert.equal(matchesActivityScope(care('bed-a'), care('bed-a')), true);
  assert.equal(matchesActivityScope(care('bed-a'), care('bed-b')), false);
});

test('a transplant ten days away still offers today to lay out its bed, nine days away it does not', () => {
  const prepare = { type: 'layout', bedId: 'bed-a' };
  const transplantOn = (date) => [{ activity: { type: 'transplant', bedId: 'bed-a' }, date }];
  assert.deepEqual(preparationTiming(prepare, transplantOn('2026-04-11'), today).recommended, [
    { start: today, end: today },
  ]);
  assert.equal(preparationTiming(prepare, transplantOn('2026-04-10'), today), undefined);
});

test('a planting needs the ground prepared when a layout change touches its bed', () => {
  const layout = { type: 'layout', changes: [{ facet: 'area', bed: 'bed-a', area: 'area-a' }] };
  assert.equal(needsGroundPreparation(review([layout]), { type: 'planting', bedId: 'bed-a', areaId: 'area-a' }), true);
  assert.equal(needsGroundPreparation(review([layout]), { type: 'planting', bedId: 'bed-b', areaId: 'area-a' }), false);
});

test('a layout change already planned counts, one already done does not', () => {
  const layout = (status) => ({ type: 'layout', status, changes: [{ facet: 'garden', bed: null, area: null }] });
  const planting = { type: 'planting', bedId: 'bed-a' };
  assert.equal(needsGroundPreparation(review([], [layout('planned')]), planting), true);
  assert.equal(needsGroundPreparation(review([], [layout('completed')]), planting), false);
});

test('a transplant needing more seedlings than are left reports the shortage', () => {
  const events = [{ date: '2026-03-01', changes: [{ plant: leek, sown: 4, transplanted: 0, lost: 0, discarded: 0 }] }];
  const transplant = (planned) => ({
    type: 'transplant',
    seedbedPlan: [{ plant: leek, planned, buffer: 0, sources: [] }],
  });
  assert.deepEqual(seedbedShortages(transplant(6), events, today), [{ plant: leek, needed: 6, available: 4 }]);
  assert.deepEqual(seedbedShortages(transplant(4), events, today), []);
});

test('a sowing with no catalogue window is timed to leave its seedlings ready in every transplant window', () => {
  const sowing = { type: 'seedbed_sowing', seedbedPlan: [{ plant: leek, planned: 4, buffer: 0, sources: [] }] };
  const garden = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [] };
  const timing = (windows) =>
    seedbedTiming(garden, sowing, null, { from: today, readiness: { pending: false, windows } });
  const overlapping = timing([
    { start: '2026-04-10', end: '2026-05-30' },
    { start: '2026-03-01', end: '2026-05-20' },
  ]);
  assert.deepEqual(overlapping.recommended, [{ start: '2026-04-10', end: '2026-05-20' }]);
  assert.equal(overlapping.issue, undefined);
  const apart = timing([
    { start: '2026-04-10', end: '2026-04-20' },
    { start: '2026-05-01', end: '2026-05-20' },
  ]);
  assert.equal(apart.issue, 'noReadinessOverlap');
});

test('a planting that clears a crop is ordered with the layout work, after the sowings', () => {
  const clearing = { type: 'planting', changes: [{ facet: 'crop', after: null }] };
  const planting = { type: 'planting', changes: [{ facet: 'crop', after: {} }] };
  const sowing = { type: 'seedbed_sowing' };
  const mulch = { type: 'mulch' };
  assert.deepEqual(
    orderDraftActivities([mulch, clearing, sowing, planting], (row) => row),
    [planting, sowing, clearing, mulch],
  );
});

test('an autumn green manure sown from April on is cut the next spring; one sown before April that spring', () => {
  assert.deepEqual(greenManureCutWindow('autumn', '2026-04-01'), { start: '2027-04-01', end: '2027-05-31' });
  assert.deepEqual(greenManureCutWindow('autumn', '2026-03-31'), { start: '2026-04-01', end: '2026-05-31' });
});

test('a spring green manure is cut six to nine weeks after sowing', () => {
  assert.deepEqual(greenManureCutWindow('spring', '2026-04-01'), { start: '2026-05-13', end: '2026-06-03' });
});

test('a transplant batch may not repeat a position or take more seedlings than positions', () => {
  const batch = (values) => ({ cropKey: 'leek', source: 'seedbed', positions: ['0:0:0', '0:0:1'], ...values });
  assert.equal(isTransplantBatch(batch({ seedbedCount: 2 })), true);
  assert.equal(isTransplantBatch(batch({})), false, 'the seedbed count is required');
  assert.equal(isTransplantBatch(batch({ positions: ['0:0:0', '0:0:0'], seedbedCount: 0 })), false);
  assert.equal(isTransplantBatch(batch({ seedbedCount: 3 })), false);
});

test('the plants of a transplant not grown in the seedbed are bought', () => {
  const batch = { cropKey: 'leek', source: 'seedbed', positions: ['0:0:0', '0:0:1', '0:0:2'], seedbedCount: 1 };
  assert.deepEqual(transplantSourceCounts(batch), { home: 1, purchased: 2 });
  assert.deepEqual(transplantSourceCounts({ ...batch, seedbedCount: 0, source: 'external' }), {
    home: 0,
    purchased: 3,
  });
  assert.deepEqual(transplantSourceCounts(batch, 3, 3), { home: 3, purchased: 0 });
});

test(
  'a draft loaded or saved alone keeps what the draft list knew of its creator',
  { todo: 'red: former member (Stage 4)' },
  () => {
    const saved = { id: 'a', gardenId: 'g', title: 'Spring', version: 3, createdBy: 'editor-b' };
    const listed = { ...saved, version: 2 };
    assert.deepEqual(withListedCreator(saved, { ...listed, creatorLabel: 'b@example.test' }), {
      ...saved,
      creatorLabel: 'b@example.test',
    });
    assert.deepEqual(withListedCreator(saved, { ...listed, creatorLabelMissing: true }), {
      ...saved,
      creatorLabelMissing: true,
    });
    assert.deepEqual(withListedCreator(saved, { ...listed, creatorLeft: true }), { ...saved, creatorLeft: true });
    assert.deepEqual(withListedCreator(saved, undefined), saved);
  },
);

test('a garden with no composters is the same as one with an empty list of them', () => {
  const garden = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [] };
  assert.equal(sameDocument(garden, { ...garden, composters: [] }), true);
  assert.equal(sameDocument(garden, { ...garden, dimensions: { widthCm: 505, lengthCm: 500 } }), false);
});

test('a month grid shows six whole weeks from the Monday on or before the 1st', () => {
  const days = monthGridDates('2026-04').map((date) => date.toISOString().slice(0, 10));
  assert.equal(days.length, 42);
  assert.equal(days[0], '2026-03-30');
  assert.equal(days.at(-1), '2026-05-10');
});

test('a month that does not exist is refused with a range error', () => {
  assert.throws(() => monthGridDates('2026-13'), RangeError);
});
