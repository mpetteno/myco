import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { lifecycleStatistics, outcomeLayout, plantAtPointer, combineWork } = await loadModule(
  'tests/support/modules/history.ts',
  'plant-outcomes',
);

after(cleanupModules);

test('the outcome picker uses the occupied positions and original coordinates of saved rows', () => {
  const pattern = patternArea('in-row', { occupiedPlantPositions: ['0:1:1'] });
  const current = outcomeLayout({ ...bed, areaPlan: patternPlan(pattern) }, pattern.id);
  assert.deepEqual(
    current.points.map((point) => [point.positionId, point.crop.id]),
    [['0:1:1', 'crop-b']],
  );
});

test('map hit testing accounts for rotation, scale, area boundaries and touch distance', () => {
  const points = [
    { xCm: 20, yCm: 50, positionId: '0:0:0', areaId: 'area-a' },
    { xCm: 30, yCm: 50, positionId: '0:0:1', areaId: 'area-a' },
    { xCm: 34, yCm: 50, positionId: '0:0:0', areaId: 'area-b' },
  ];
  const view = { xPx: 120, yPx: 15, pixelsPerCm: 2, rotationDeg: 90 };
  assert.equal(plantAtPointer(points, 'area-a', { xPx: 20, yPx: 80 }, view), '0:0:1');
  assert.equal(plantAtPointer(points, 'area-b', { xPx: 20, yPx: 80 }, view), '0:0:0');
  assert.equal(plantAtPointer(points, 'area-a', { xPx: 60, yPx: 80 }, view), undefined);
  assert.equal(plantAtPointer(points, 'area-a', { xPx: 160, yPx: 115 }, { ...view, rotationDeg: 0 }), '0:0:0');
});

test('scoped statistics count recorded destinations, use the occurrence date and count a mixed picking once', () => {
  const date = '2026-07-14';
  const event = (id, fields = {}) => ({ id, date, bedId: 'bed', ...fields });
  const outcome = (kind, count, weightGrams, extra = {}) => ({
    kind,
    areaId: 'area',
    occurredOn: date,
    groups: [{ count, weightGrams, crop: snapshot }],
    ...extra,
  });
  const events = [
    event('transplant'),
    event('old-transplant'),
    event('deleted-transplant', { deleted: true }),
    event('harvest', { plantOutcome: outcome('harvested', 2, 1120) }),
    event('loss', { plantOutcome: outcome('dead', 1, null, { areaId: 'other-area' }) }),
    event('deleted', { deleted: true, plantOutcome: outcome('harvested', 1, 420) }),
    event('picked', {
      date: '2026-07-15',
      plantOutcome: outcome('picked', 2, 20, {
        groups: [
          { crop: snapshot, count: 2, weightGrams: 20 },
          { crop: { ...snapshot, id: 'other' }, count: 1, weightGrams: 30 },
        ],
      }),
    }),
    event('later', { date: '2026-07-15', plantOutcome: outcome('dead', 1, null, { occurredOn: '2026-07-15' }) }),
  ];
  const change = (sown, transplanted, area) => ({ crop: snapshot, sown, transplanted, lost: 0, discarded: 0, area });
  const seedbed = [
    { date, kind: 'seedbed_sowing', changes: [change(10, 0)] },
    { date, kind: 'transplant', taskId: 'mixed', layoutEventId: 'transplant', changes: [change(0, 3)] },
    {
      date,
      kind: 'transplant',
      taskId: 'older',
      layoutEventId: 'old-transplant',
      changes: [change(0, 2, { bedId: 'second', areaId: 'area' })],
    },
    { date, kind: 'transplant', taskId: 'deleted', layoutEventId: 'deleted-transplant', changes: [change(0, 9)] },
  ];
  const tasks = [
    {
      id: 'mixed',
      activityType: 'transplant',
      status: 'completed',
      completionEventId: 'transplant',
      bedId: 'bed',
      areaId: 'area',
      completedTransplantCount: 6,
      seedbedLines: [{ crop: snapshot }],
    },
    {
      id: 'deleted',
      activityType: 'transplant',
      status: 'completed',
      completionEventId: 'deleted-transplant',
      completedTransplantCount: 9,
      seedbedLines: [{ crop: snapshot }],
    },
  ];
  const result = lifecycleStatistics(date, events, seedbed, tasks);
  assert.deepEqual(result.totals, { sown: 10, transplanted: 8, harvested: 2, dead: 1, picked: 1, weightGrams: 1170 });
  assert.deepEqual(result.forScope('bed').totals, {
    sown: 0,
    transplanted: 6,
    harvested: 2,
    dead: 1,
    picked: 1,
    weightGrams: 1170,
  });
  assert.deepEqual(result.forScope('bed', 'area').totals, {
    sown: 0,
    transplanted: 6,
    harvested: 2,
    dead: 0,
    picked: 1,
    weightGrams: 1170,
  });
  assert.equal(result.forScope('second', 'area').totals.transplanted, 2);
  assert.equal(result.forScope('bed', 'area').crops.find((crop) => crop.crop.id === 'other').weightGrams, 30);
  assert.equal(lifecycleStatistics('2026-07-13', events, seedbed, tasks).totals.weightGrams, null);
  const picked = combineWork([], events, date).find((item) => item.id === 'event:picked');
  assert.equal(picked.date, date);
  assert.equal(picked.activityType, 'harvest');
  assert.equal(picked.event.date, '2026-07-15');
});

const day = '2026-07-14';
const record = (id, fields = {}) => ({ id, date: day, bedId: 'bed', ...fields });
const otherCrop = { ...snapshot, id: 'other' };

const harvest = (count) => ({
  kind: 'harvested',
  areaId: 'area',
  occurredOn: day,
  groups: [{ crop: snapshot, count, weightGrams: null }],
});

const transplantTask = (values = {}) => ({
  id: 'task',
  activityType: 'transplant',
  status: 'completed',
  completionEventId: 'transplant',
  bedId: 'bed',
  areaId: 'area',
  completedTransplantCount: 4,
  seedbedLines: [{ crop: snapshot }],
  ...values,
});

test('a planned record is not counted', () => {
  const events = [record('planned', { status: 'planned', plantOutcome: harvest(3) })];
  assert.equal(lifecycleStatistics(day, events, [], []).totals.harvested, 0);
});

test('a picking counts once in the totals and once for each crop', () => {
  const groups = [
    { crop: snapshot, count: 2, weightGrams: null },
    { crop: otherCrop, count: 5, weightGrams: null },
  ];
  const events = [record('picked', { plantOutcome: { kind: 'picked', areaId: 'area', occurredOn: day, groups } })];
  const result = lifecycleStatistics(day, events, [], []);
  assert.equal(result.totals.picked, 1);
  assert.deepEqual(
    result.crops.map((crop) => [crop.crop.id, crop.picked]),
    [
      [snapshot.id, 1],
      ['other', 1],
    ],
  );
});

test('on a day before a transplant was completed, nothing is transplanted', () => {
  const events = [record('transplant', { date: '2026-07-15' })];
  assert.equal(lifecycleStatistics(day, events, [], [transplantTask()]).totals.transplanted, 0);
  assert.equal(lifecycleStatistics('2026-07-15', events, [], [transplantTask()]).totals.transplanted, 4);
});

test('on a day before a sowing, nothing is sown', () => {
  const sowing = { crop: snapshot, sown: 10, transplanted: 0, lost: 0, discarded: 0 };
  const seedbed = [{ date: '2026-07-15', kind: 'seedbed_sowing', changes: [sowing] }];
  assert.equal(lifecycleStatistics(day, [], seedbed, []).totals.sown, 0);
  assert.equal(lifecycleStatistics('2026-07-15', [], seedbed, []).totals.sown, 10);
});

test("a seedbed line with two destinations counts only in the task's own bed and area", () => {
  const sources = [
    { bedId: 'bed', areaId: 'area' },
    { bedId: 'second', areaId: 'area' },
  ];
  const task = transplantTask({ seedbedLines: [{ crop: snapshot, sources }] });
  const result = lifecycleStatistics(day, [record('transplant')], [], [task]);
  assert.equal(result.forScope('bed', 'area').totals.transplanted, 4);
  assert.equal(result.forScope('second', 'area').totals.transplanted, 0);
});
