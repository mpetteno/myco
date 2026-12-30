import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { matchesActivityScope } = await loadModule('src/domain/activities/activityProposals.ts', 'rules-plan');

const { orderDraftActivities, orderPlanActivities, orderWorkDone } = await loadModule(
  'src/domain/activities/activityOrder.ts',
  'rules-order',
);

const { needsGroundPreparation, preparationTiming, seedbedShortages, seedbedTiming } = await loadModule(
  'src/domain/activities/draftActivityTiming.ts',
  'rules-timing',
);

const { greenManureCutWindow } = await loadModule('src/domain/activities/greenManurePlan.ts', 'rules-green-manure');

const { transplantSourceCounts } = await loadModule('src/domain/activities/transplantPositions.ts', 'rules-transplant');

const { sameDocument } = await loadModule('src/domain/gardens/gardenDocument.ts', 'rules-document');

const { withListedCreator } = await loadModule('src/domain/activities/drafts.ts', 'rules-drafts');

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

test('a dressing is spread before the first planting of the areas it feeds', () => {
  const dressing = { type: 'care', bedId: 'bed-a', dressedAreas: ['area-b'] };
  const planted = (areaId, date) => ({ activity: { type: 'planting', bedId: 'bed-a', areaId }, date });
  const outdoor = [planted('area-a', '2026-04-20'), planted('area-b', '2026-05-01')];
  assert.deepEqual(preparationTiming(dressing, outdoor, today).recommended, [
    { start: '2026-04-16', end: '2026-04-21' },
  ]);
  assert.equal(
    preparationTiming({ type: 'care', bedId: 'bed-a' }, outdoor, today),
    undefined,
    'other care has no window',
  );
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
  const events = [{ date: '2026-03-01', changes: [{ crop: leek, sown: 4, transplanted: 0, lost: 0, discarded: 0 }] }];
  const transplant = (planned) => ({
    type: 'transplant',
    seedbedLines: [{ crop: leek, planned, buffer: 0, sources: [] }],
  });
  assert.deepEqual(seedbedShortages(transplant(6), events, today), [{ crop: leek, needed: 6, available: 4 }]);
  assert.deepEqual(seedbedShortages(transplant(4), events, today), []);
});

test('a sowing with no catalogue window is timed to leave its seedlings ready in every transplant window', () => {
  const sowing = { type: 'seedbed_sowing', seedbedLines: [{ crop: leek, planned: 4, buffer: 0, sources: [] }] };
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

const planBed = (id, ...areas) => ({
  ...bed,
  id,
  areaPlan: patternPlan(...areas.map((area) => patternArea('single', { id: area }))),
});

test('the plan lists beds in the garden order, then the plants of a bed by area, the draft areas first', () => {
  const documents = {
    garden: { beds: [planBed('b', 'b1', 'b2', 'b3'), planBed('a', 'a1')] },
    base: { beds: [planBed('b', 'b3', 'b2'), planBed('gone', 'g1')] },
  };
  const planting = (bedId, areaId) => ({ type: 'planting', bedId, areaId });
  const listed = [
    { type: 'layout', bedId: 'gone', areaId: 'g1' },
    planting('a', 'a1'),
    { type: 'mulch', bedId: 'b', areaId: 'b1' },
    planting('b', 'b3'),
    { type: 'transplant', bedId: 'b', areaId: 'b2' },
    { type: 'layout', bedId: 'b' },
    planting('b', 'b1'),
    { type: 'seedbed_sowing' },
    { type: 'other' },
  ];
  assert.deepEqual(
    orderPlanActivities(listed, (row) => row, documents).map(({ type, areaId }) => areaId ?? type),
    ['other', 'seedbed_sowing', 'b1', 'b2', 'b3', 'layout', 'b1', 'a1', 'g1'],
  );
});

test('work recorded together starts with the ground and ends with the care', () => {
  const clearing = { type: 'planting', changes: [{ facet: 'crop', after: null }] };
  const [planting, mulch, layout, care] = ['planting', 'mulch', 'layout', 'care'].map((type) => ({ type }));
  const dressing = { type: 'care', amendments: [{ id: 'line' }] };
  assert.deepEqual(
    orderWorkDone([care, mulch, planting, dressing, clearing, layout], (row) => row),
    [layout, clearing, dressing, planting, mulch, care],
  );
});

test('an autumn green manure sown from April on is cut the next spring; one sown before April that spring', () => {
  assert.deepEqual(greenManureCutWindow('autumn', '2026-04-01'), { start: '2027-04-01', end: '2027-05-31' });
  assert.deepEqual(greenManureCutWindow('autumn', '2026-03-31'), { start: '2026-04-01', end: '2026-05-31' });
});

test('an autumn green manure whose spring is after the last year has no days to be cut', () => {
  assert.equal(greenManureCutWindow('autumn', '9999-09-15'), undefined);
  assert.deepEqual(greenManureCutWindow('autumn', '9999-03-15'), { start: '9999-04-01', end: '9999-05-31' });
});

test('a spring green manure is cut six to nine weeks after sowing', () => {
  assert.deepEqual(greenManureCutWindow('spring', '2026-04-01'), { start: '2026-05-13', end: '2026-06-03' });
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

test('a draft loaded or saved alone keeps what the draft list knew of its creator', () => {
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
});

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
