import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { lifecycleStatistics, outcomeLayout, plantTap, combineWork } = await loadModule(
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

test('map hit testing accounts for rotation, scale, area boundaries and touch distance, in any area', () => {
  const points = [
    { xCm: 20, yCm: 50, positionId: '0:0:0', areaId: 'area-a' },
    { xCm: 30, yCm: 50, positionId: '0:0:1', areaId: 'area-a' },
    { xCm: 34, yCm: 50, positionId: '0:0:0', areaId: 'area-b' },
  ];
  const view = { xPx: 120, yPx: 15, pixelsPerCm: 2, rotationDeg: 90 };
  const areas = [
    { id: 'area-a', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 200 },
    { id: 'area-b', xCm: 0, yCm: 200, widthCm: 100, lengthCm: 100 },
  ];
  const tap = (pointer, camera = view) => plantTap({ points, areas }, pointer, camera);
  assert.deepEqual(tap({ xPx: 20, yPx: 73 }), { plant: { areaId: 'area-a', positionId: '0:0:1' } });
  assert.deepEqual(tap({ xPx: 20, yPx: 85 }), { plant: { areaId: 'area-b', positionId: '0:0:0' } });
  assert.deepEqual(tap({ xPx: 60, yPx: 80 }), { areaId: 'area-a' }, 'away from the plants, the area');
  assert.deepEqual(tap({ xPx: -300, yPx: 80 }), { areaId: 'area-b' });
  assert.deepEqual(tap({ xPx: 300, yPx: 300 }), { areaId: undefined });
  assert.deepEqual(tap({ xPx: 160, yPx: 115 }, { ...view, rotationDeg: 0 }), {
    plant: { areaId: 'area-a', positionId: '0:0:0' },
  });
});

test('scoped statistics count recorded destinations, use the occurrence date and count a mixed picking once', () => {
  const date = '2026-07-14';
  const record = (id, fields = {}) => ({ id, date, title: id, bedId: 'bed', ...fields });
  const outcome = (kind, count, weightGrams, extra = {}) => ({
    kind,
    occurredOn: date,
    groups: [{ count, weightGrams, crop: snapshot, areas: [{ areaId: 'area', count }] }],
    ...extra,
  });
  const inOtherArea = {
    groups: [{ count: 1, weightGrams: null, crop: snapshot, areas: [{ areaId: 'other-area', count: 1 }] }],
  };
  const records = [
    record('transplant'),
    record('old-transplant'),
    record('deleted-transplant', { deleted: true }),
    record('harvest', { plantOutcome: outcome('harvested', 2, 1120) }),
    record('loss', { plantOutcome: outcome('dead', 1, null, inOtherArea) }),
    record('finished', { plantOutcome: outcome('finished', 3, null, inOtherArea) }),
    record('deleted', { deleted: true, plantOutcome: outcome('harvested', 1, 420) }),
    record('picked', {
      date: '2026-07-15',
      plantOutcome: outcome('picked', 2, 20, {
        groups: [
          { crop: snapshot, count: 2, weightGrams: 20, areas: [{ areaId: 'area', count: 2 }] },
          { crop: { ...snapshot, id: 'other' }, count: 1, weightGrams: 30, areas: [{ areaId: 'area', count: 1 }] },
        ],
      }),
    }),
    record('later', { date: '2026-07-15', plantOutcome: outcome('dead', 1, null, { occurredOn: '2026-07-15' }) }),
  ];
  const change = (sown, transplanted, area) => ({ crop: snapshot, sown, transplanted, lost: 0, discarded: 0, area });
  const seedbed = [
    { date, kind: 'seedbed_sowing', changes: [change(10, 0)] },
    { date, kind: 'transplant', activityId: 'mixed', layoutRecordId: 'transplant', changes: [change(0, 3)] },
    {
      date,
      kind: 'transplant',
      activityId: 'older',
      layoutRecordId: 'old-transplant',
      changes: [change(0, 2, { bedId: 'second', areaId: 'area' })],
    },
    { date, kind: 'transplant', activityId: 'deleted', layoutRecordId: 'deleted-transplant', changes: [change(0, 9)] },
  ];
  const activities = [
    {
      id: 'mixed',
      activityType: 'transplant',
      status: 'completed',
      completionRecordId: 'transplant',
      bedId: 'bed',
      areaId: 'area',
      completedTransplantCount: 6,
      seedbedLines: [{ crop: snapshot }],
    },
    {
      id: 'deleted',
      activityType: 'transplant',
      status: 'completed',
      completionRecordId: 'deleted-transplant',
      completedTransplantCount: 9,
      seedbedLines: [{ crop: snapshot }],
    },
  ];
  const result = lifecycleStatistics(date, records, seedbed, activities);
  assert.deepEqual(result.totals, {
    sown: 10,
    transplanted: 8,
    harvested: 2,
    dead: 1,
    finished: 1,
    picked: 1,
    weightGrams: 1170,
    sharedWeightGrams: null,
  });
  assert.deepEqual(result.forScope('bed').totals, {
    sown: 0,
    transplanted: 6,
    harvested: 2,
    dead: 1,
    finished: 1,
    picked: 1,
    weightGrams: 1170,
    sharedWeightGrams: null,
  });
  assert.deepEqual(result.forScope('bed', 'area').totals, {
    sown: 0,
    transplanted: 6,
    harvested: 2,
    dead: 0,
    finished: 0,
    picked: 1,
    weightGrams: 1170,
    sharedWeightGrams: null,
  });
  assert.equal(result.forScope('second', 'area').totals.transplanted, 2);
  assert.equal(result.forScope('bed', 'area').crops.find((crop) => crop.crop.id === 'other').weightGrams, 30);
  assert.equal(lifecycleStatistics('2026-07-13', records, seedbed, activities).totals.weightGrams, null);
  const picked = combineWork([], records, date).find((item) => item.id === 'record:picked');
  assert.equal(picked.date, date);
  assert.equal(picked.activityType, 'harvest');
  assert.equal(picked.record.date, '2026-07-15');
  const finished = combineWork([], records, date).find((item) => item.id === 'record:finished');
  assert.equal(finished.activityType, 'other', 'plants at the end of their cycle are no harvest');
});

// What a bed counts on the day a harvest and a picking each took plants of its two areas, near and far.
function acrossAreas() {
  const both = {
    kind: 'harvested',
    occurredOn: '2026-07-14',
    groups: [
      {
        crop: snapshot,
        count: 5,
        weightGrams: 900,
        areas: [
          { areaId: 'near', count: 2 },
          { areaId: 'far', count: 3 },
        ],
      },
      { crop: { ...snapshot, id: 'other' }, count: 1, weightGrams: 100, areas: [{ areaId: 'far', count: 1 }] },
    ],
  };
  const outcomes = [
    { id: 'harvest', date: '2026-07-14', bedId: 'bed', plantOutcome: both },
    { id: 'picking', date: '2026-07-14', bedId: 'bed', plantOutcome: { ...both, kind: 'picked' } },
  ];
  const { totals, forScope } = lifecycleStatistics('2026-07-14', outcomes, [], []);
  const counts = ({ harvested, picked, weightGrams, sharedWeightGrams }) => [
    harvested,
    picked,
    weightGrams,
    sharedWeightGrams,
  ];
  return { totals, forScope, counts };
}

test('an outcome of several areas counts once for the bed', () => {
  const { totals, forScope, counts } = acrossAreas();
  assert.deepEqual(counts(totals), [6, 1, 2000, null]);
  assert.deepEqual(counts(forScope('bed').totals), [6, 1, 2000, null]);
});

test('an outcome of several areas counts in each area its own plants', () => {
  const { forScope, counts } = acrossAreas();
  assert.deepEqual(counts(forScope('bed', 'near').totals), [2, 1, null, 1800], 'the weight is of both areas');
  assert.deepEqual(counts(forScope('bed', 'far').totals), [4, 1, 200, 1800]);
});

const day = '2026-07-14';
const record = (id, fields = {}) => ({ id, date: day, bedId: 'bed', ...fields });
const otherCrop = { ...snapshot, id: 'other' };

const transplantActivity = (values = {}) => ({
  id: 'activity',
  activityType: 'transplant',
  status: 'completed',
  completionRecordId: 'transplant',
  bedId: 'bed',
  areaId: 'area',
  completedTransplantCount: 4,
  seedbedLines: [{ crop: snapshot }],
  ...values,
});

test('a picking counts once in the totals and once for each crop', () => {
  const groups = [
    { crop: snapshot, count: 2, weightGrams: null, areas: [{ areaId: 'area', count: 2 }] },
    { crop: otherCrop, count: 5, weightGrams: null, areas: [{ areaId: 'area', count: 5 }] },
  ];
  const records = [record('picked', { plantOutcome: { kind: 'picked', occurredOn: day, groups } })];
  const result = lifecycleStatistics(day, records, [], []);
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
  const records = [record('transplant', { date: '2026-07-15' })];
  assert.equal(lifecycleStatistics(day, records, [], [transplantActivity()]).totals.transplanted, 0);
  assert.equal(lifecycleStatistics('2026-07-15', records, [], [transplantActivity()]).totals.transplanted, 4);
});

test('on a day before a sowing, nothing is sown', () => {
  const sowing = { crop: snapshot, sown: 10, transplanted: 0, lost: 0, discarded: 0 };
  const seedbed = [{ date: '2026-07-15', kind: 'seedbed_sowing', changes: [sowing] }];
  assert.equal(lifecycleStatistics(day, [], seedbed, []).totals.sown, 0);
  assert.equal(lifecycleStatistics('2026-07-15', [], seedbed, []).totals.sown, 10);
});

test("a seedbed line with two destinations counts only in the activity's own bed and area", () => {
  const sources = [
    { bedId: 'bed', areaId: 'area' },
    { bedId: 'second', areaId: 'area' },
  ];
  const activity = transplantActivity({ seedbedLines: [{ crop: snapshot, sources }] });
  const result = lifecycleStatistics(day, [record('transplant')], [], [activity]);
  assert.equal(result.forScope('bed', 'area').totals.transplanted, 4);
  assert.equal(result.forScope('second', 'area').totals.transplanted, 0);
});
