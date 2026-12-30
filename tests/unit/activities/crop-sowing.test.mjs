/*
 * An area with several crops in the plan of a draft, each planted by its own method: the work
 * proposed for each crop, how it is named, written and dated, and what leaves the draft with it.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, component, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { draftProposals } = await loadModule('src/domain/activities/draftProposals.ts', 'crop-proposals');

const { activityKey, matchesActivityScope, validActivityChanges } = await loadModule(
  'src/domain/activities/activityProposals.ts',
  'crop-activities',
);

const { activityCrops } = await loadModule('src/domain/activities/draftActivityTiming.ts', 'crop-timing');

const { generateActivityWork } = await loadModule('src/domain/activities/activityWork.ts', 'crop-work');

const { removeSownCrops } = await loadModule('src/domain/activities/removeDraftPlanting.ts', 'crop-removal');

after(cleanupModules);

const area = patternArea('alternating', { lengthCm: 100 });
const link = (cropKey) => ({ bedId: bed.id, areaId: area.id, cropKey, transplantOnly: true });

const garden = (transplanted = [], areas = [area]) => ({
  id: 'garden',
  version: 4,
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [{ ...bed, areaPlan: patternPlan(...areas) }],
  seedbed: { links: transplanted.map(link), manual: [] },
});

const planting = {
  type: 'planting',
  bedId: bed.id,
  areaId: area.id,
  changes: [{ facet: 'crop', bed: bed.id, area: area.id, before: null, after: { pattern: area.pattern } }],
};

const review = (values = {}) => ({
  base: garden([], []),
  baseId: 'record',
  baseVersion: 1,
  proposals: [planting],
  related: [],
  transplantReservations: [],
  ...values,
});

const summary = (proposals) =>
  proposals.map(({ type, transplantCropKey, changes: [{ facet, cropKey }] }) => [
    type,
    facet,
    transplantCropKey ?? cropKey,
  ]);

// The work that plants, without the dressing of the bed.
const plantings = (document, reviewed) => draftProposals(document, reviewed).filter(({ type }) => type !== 'care');

const planned = (proposal) => ({ ...proposal, id: 'planned', title: 'Sowing', date: '2026-04-01', status: 'planned' });

const reserving = (proposal) =>
  review({
    related: [planned(proposal)],
    transplantReservations: [{ id: 'planned', bedId: bed.id, areaId: area.id, changes: proposal.changes }],
  });

test('each crop is planted by its own work, transplanted or sown', () => {
  const sowing = (cropKey) => ['planting', 'crop-sowing', cropKey];
  const transplant = (cropKey) => ['transplant', 'transplant-positions', cropKey];
  assert.deepEqual(summary(plantings(garden(), review())), [sowing('crop-a'), sowing('crop-b')]);
  assert.deepEqual(summary(plantings(garden(['crop-a']), review())), [transplant('crop-a'), sowing('crop-b')]);
  assert.deepEqual(summary(plantings(garden(['crop-b']), review())), [sowing('crop-a'), transplant('crop-b')]);
  assert.deepEqual(summary(plantings(garden(['crop-a', 'crop-b']), review())), [
    transplant('crop-a'),
    transplant('crop-b'),
  ]);
});

test('an area of one crop is still planted whole', () => {
  const single = patternArea('single', { lengthCm: 100 });
  const proposal = { ...planting, changes: [{ ...planting.changes[0], after: { pattern: single.pattern } }] };
  assert.deepEqual(plantings(garden([], [single]), review({ proposals: [proposal] })), [proposal]);
});

test('a crop on the calendar is not proposed again', () => {
  const [first, second] = plantings(garden(), review());
  assert.deepEqual(plantings(garden(), reserving(first)), [second]);
});

test('a planting of the whole area on the calendar leaves no crop to propose', () => {
  assert.deepEqual(plantings(garden(), review({ related: [planned(planting)] })), []);
});

test('a crop already partly in the ground is sown only where it is missing', () => {
  const standing = { ...area, occupiedPlantPositions: ['0:0:0', '1:1:0'] };
  const [first, second] = plantings(garden(), review({ base: garden([], [standing]) }));
  for (const { changes } of [first, second]) {
    assert.ok(changes[0].positions.length);
    assert.ok(!changes[0].positions.some((position) => standing.occupiedPlantPositions.includes(position)));
  }
});

test('the sowings of two crops are two activities, each found again by its crop', () => {
  const [first, second] = plantings(garden(), review());
  assert.notEqual(activityKey(first), activityKey(second));
  assert.ok(matchesActivityScope(first, planned(first)));
  assert.ok(!matchesActivityScope(first, planned(second)));
  assert.ok(!matchesActivityScope(first, planned(planting)));
  assert.ok(validActivityChanges(first.changes));
  assert.ok(!validActivityChanges([{ ...first.changes[0], positions: [1] }]));
});

test('a sowing is written and dated for its crop alone', () => {
  const [, second] = plantings(garden(), review());
  assert.deepEqual(
    activityCrops(garden(), second).map(({ id }) => id),
    ['crop-b'],
  );
  const target = { bedId: bed.id, areaId: area.id, activity: 'planting', cropKey: 'crop-b' };
  const { workItems } = generateActivityWork(garden(), target);
  assert.equal(workItems.length, 1);
  assert.match(workItems[0].text, /Crop b/);
});

test('removing the sowing of a crop leaves the others', () => {
  const [first] = plantings(garden(), review());
  const left = removeSownCrops(garden(), first.changes);
  assert.deepEqual(left.beds[0].areaPlan.areas[0].pattern, {
    kind: 'single',
    crop: component('b').crop,
    plantSpacingCm: 30,
  });
});

test('the area goes with the sowing of its last crop', () => {
  const [first, second] = plantings(garden(), review());
  assert.deepEqual(removeSownCrops(garden(), [...first.changes, ...second.changes]).beds[0].areaPlan.areas, []);
});

test('removing a planting of the whole area leaves the sown crops as they are', () => {
  const untouched = garden();
  assert.equal(removeSownCrops(untouched, planting.changes), untouched);
});
