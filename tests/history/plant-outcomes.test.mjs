import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanupModules, loadModule } from '../auth/helpers.mjs';
import { bed, planV4, snapshot } from '../planting/fixtures.mjs';
import { patternArea, patternPlan } from '../planting/pattern-fixtures.mjs';

const { lifecycleStatistics, outcomeLayout, plantOutcomeFromRecord, plantAtPointer, combineWork } = await loadModule('tests/history/modules.ts', 'plant-outcomes');
after(cleanupModules);

test('the outcome picker uses the occupied positions and original coordinates of saved rows', () => {
  const pattern = patternArea('in-row', { occupiedPlantPositions: ['0:1:1'] });
  const current = outcomeLayout({ ...bed, areaPlan: patternPlan(pattern) }, pattern.id);
  assert.deepEqual(current.points.map(point => [point.positionId, point.plant.id]), [['0:1:1', 'crop-b']]);

  const legacy = planV4();
  const before = outcomeLayout({ ...bed, plantingPlan: legacy }, legacy.areas[0].id);
  legacy.areas[0].occupiedPlantPositions = ['0:0:1', '1:0:1'];
  const after = outcomeLayout({ ...bed, plantingPlan: legacy }, legacy.areas[0].id);
  assert.deepEqual(after.points, before.points.filter(point => legacy.areas[0].occupiedPlantPositions.includes(point.positionId)));
});

test('map hit testing accounts for rotation, scale, area boundaries and touch distance', () => {
  const points = [
    { xCm: 20, yCm: 50, positionId: '0:0:0', areaIndex: 0 },
    { xCm: 30, yCm: 50, positionId: '0:0:1', areaIndex: 0 },
    { xCm: 34, yCm: 50, positionId: '0:0:0', areaIndex: 1 },
  ];
  const view = { xPx: 120, yPx: 15, pixelsPerCm: 2, rotationDeg: 90 };
  assert.equal(plantAtPointer(points, 0, { x: 20, y: 80 }, view), '0:0:1');
  assert.equal(plantAtPointer(points, 1, { x: 20, y: 80 }, view), '0:0:0');
  assert.equal(plantAtPointer(points, 0, { x: 60, y: 80 }, view), undefined);
  assert.equal(plantAtPointer(points, 0, { x: 160, y: 115 }, { ...view, rotationDeg: 0 }), '0:0:0');
});

test('scoped statistics count recorded destinations, use the occurrence date and count a mixed picking once', () => {
  const date = '2026-07-14';
  const event = (id, fields = {}) => ({ id, date, bedId: 'bed', ...fields });
  const outcome = (kind, count, weightGrams, extra = {}) => ({ kind, areaId: 'area', occurredOn: date,
    groups: [{ count, weightGrams, plant: snapshot }], ...extra });
  const events = [
    event('transplant'), event('old-transplant'), event('deleted-transplant', { deleted: true }),
    event('harvest', { plantOutcome: plantOutcomeFromRecord({ kind: 'harvested', areaId: 'area', count: 2, weightGrams: 1120, plant: snapshot }, date) }),
    event('loss', { plantOutcome: outcome('dead', 1, null, { areaId: 'other-area' }) }),
    event('deleted', { deleted: true, plantOutcome: outcome('harvested', 1, 420) }),
    event('picked', { date: '2026-07-15', plantOutcome: outcome('picked', 2, 20, { groups: [
      { plant: snapshot, count: 2, weightGrams: 20 }, { plant: { ...snapshot, id: 'other' }, count: 1, weightGrams: 30 },
    ] }) }),
    event('later', { date: '2026-07-15', plantOutcome: outcome('dead', 1, null, { occurredOn: '2026-07-15' }) }),
  ];
  const change = (sown, transplanted, area) => ({ plant: snapshot, sown, transplanted, lost: 0, discarded: 0, area });
  const seedbed = [
    { date, kind: 'seedbed_sowing', changes: [change(10, 0)] },
    { date, kind: 'transplant', taskId: 'mixed', layoutEventId: 'transplant', changes: [change(0, 3)] },
    { date, kind: 'transplant', taskId: 'older', layoutEventId: 'old-transplant', changes: [change(0, 2, { bedId: 'second', areaId: 'area' })] },
    { date, kind: 'transplant', taskId: 'deleted', layoutEventId: 'deleted-transplant', changes: [change(0, 9)] },
  ];
  const tasks = [
    { id: 'mixed', activityType: 'transplant', status: 'completed', completionEventId: 'transplant',
      bedId: 'bed', areaId: 'area', completedTransplantCount: 6, seedbedPlan: [{ plant: snapshot }] },
    { id: 'deleted', activityType: 'transplant', status: 'completed', completionEventId: 'deleted-transplant',
      completedTransplantCount: 9, seedbedPlan: [{ plant: snapshot }] },
  ];
  const result = lifecycleStatistics(date, events, seedbed, tasks);
  assert.deepEqual(result.totals, { sown: 10, transplanted: 8, harvested: 2, dead: 1, picked: 1, weightGrams: 1170 });
  assert.deepEqual(result.forScope('bed').totals, { sown: 0, transplanted: 6, harvested: 2, dead: 1, picked: 1, weightGrams: 1170 });
  assert.deepEqual(result.forScope('bed', 'area').totals, { sown: 0, transplanted: 6, harvested: 2, dead: 0, picked: 1, weightGrams: 1170 });
  assert.equal(result.forScope('second', 'area').totals.transplanted, 2);
  assert.equal(result.forScope('bed', 'area').crops.find(crop => crop.plant.id === 'other').weightGrams, 30);
  assert.equal(lifecycleStatistics('2026-07-13', events, seedbed, tasks).totals.weightGrams, null);
  const picked = combineWork([], events).find(item => item.id === 'event:picked');
  assert.equal(picked.date, date);
  assert.equal(picked.activityType, 'harvest');
  assert.equal(picked.event.date, '2026-07-15');
});
