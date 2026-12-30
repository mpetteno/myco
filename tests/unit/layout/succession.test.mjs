/*
 * The turns of an area planted a part at a time: equal parts, the first turns taking what is left
 * over, one stretch of the area after the other, and every turn of a mixture with all its crops;
 * of the plants of a drawing, only the area's own.
 * Then the turns of a garden's drafts as they are read, and given to the areas of a document.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/support/modules/patterns.ts', 'succession');
after(cleanupModules);

const turnsOf = (area) => {
  const { points, error } = model.previewPlan(patternPlan(area), area);
  assert.equal(error, null);
  return { points, turns: model.areaTurns(points, area) };
};

const counts = (turns) => turns.map((plants) => plants.length);

test('the parts are equal, and the first turns take one more when they do not divide', () => {
  const area = patternArea('single', { widthCm: 100, lengthCm: 200 });
  assert.deepEqual(counts(turnsOf({ ...area, succession: { turns: 3 } }).turns), [4, 4, 4]);
  assert.deepEqual(counts(turnsOf({ ...area, succession: { turns: 5 } }).turns), [3, 3, 2, 2, 2]);
});

test('an area planted at once has no turns', () => {
  const area = patternArea('single', { widthCm: 100, lengthCm: 200 });
  assert.deepEqual(turnsOf(area).turns, [], 'an area planted at once has no turns');
});

test('there are never more turns than plants', () => {
  const { points, turns } = turnsOf(patternArea('single', { succession: { turns: 20 } }));
  assert.equal(turns.length, points.length);
});

test('every plant of an area in turns is in a turn', () => {
  const { points, turns } = turnsOf(patternArea('single', { succession: { turns: 20 } }));
  assert.deepEqual(
    new Set(turns.flat().map(({ positionId }) => positionId)),
    new Set(points.map((point) => point.positionId)),
  );
});

// Two areas side by side in one drawing: the first in three turns, the second planted at once.
const drawing = () => {
  const one = patternArea('single', { id: 'one', widthCm: 100, lengthCm: 200, succession: { turns: 3 } });
  const two = patternArea('single', { id: 'two', xCm: 100, widthCm: 100, lengthCm: 200 });
  const { points, error } = model.previewPlan(patternPlan(one, two), { widthCm: 200, lengthCm: 200 });
  assert.equal(error, null);
  return { one, two, points };
};

test('of the plants of a drawing only the area’s own are shared out', () => {
  const { one, points } = drawing();
  assert.ok(points.some((point) => point.areaId === 'two'));
  const turns = model.areaTurns(points, one);
  assert.deepEqual(counts(turns), [4, 4, 4]);
  assert.ok(turns.flat().every((point) => point.areaId === 'one'));
});

test('the shares of an area are said from the count of its own plants in a drawing', () => {
  const { one, two, points } = drawing();
  assert.deepEqual(model.turnShares(points, one), { count: 12, turns: 3, parts: '4, 4, 4' });
  assert.deepEqual(model.turnShares(points, two), { count: 0, turns: 0, parts: '' }, 'an area planted at once');
  assert.deepEqual(model.turnShares(points, { ...two, succession: { turns: 5 } }), {
    count: 12,
    turns: 5,
    parts: '3, 3, 2, 2, 2',
  });
});

const extent = (plants, side) => [
  Math.min(...plants.map((point) => point[side])),
  Math.max(...plants.map((point) => point[side])),
];

test('the turns follow each other along the longer side, and along the shorter once turned', () => {
  const tall = { widthCm: 100, lengthCm: 200 };
  const wide = { widthCm: 200, lengthCm: 100 };
  for (const [side, size, turned] of [
    ['yCm', tall],
    ['xCm', wide],
    ['xCm', tall, { turned: true }],
    ['yCm', wide, { turned: true }],
  ]) {
    const { turns } = turnsOf(patternArea('single', { ...size, succession: { turns: 3, ...turned } }));
    const reach = turns.map((plants) => extent(plants, side));
    for (let turn = 1; turn < reach.length; turn += 1)
      assert.ok(reach[turn - 1][1] <= reach[turn][0], `${side}: ${JSON.stringify(reach)}`);
  }
});

test('turning the turns keeps their number and their days, and turning them again brings them back', () => {
  const turns = { turns: 4, intervalDays: 10 };
  const turned = model.withTurnsTurned(turns);
  assert.deepEqual(turned, { ...turns, turned: true });
  assert.deepEqual(model.withTurnsTurned(turned), turns);
});

test('an area may hold turned turns, and none that say they are not turned', () => {
  const turns = { turns: 4, intervalDays: 10 };
  assert.equal(model.validSuccession(model.withTurnsTurned(turns)), true);
  assert.equal(model.validSuccession({ ...turns, turned: false }), false, 'not turned is not said');
});

test('every turn of a mixture has its share of each crop', () => {
  const { points, turns } = turnsOf(patternArea('alternating', { succession: { turns: 3 } }));
  for (const id of ['crop-a', 'crop-b']) {
    const total = points.filter(({ crop }) => crop.id === id).length;
    const shares = turns.map((plants) => plants.filter(({ crop }) => crop.id === id).length);
    assert.equal(
      shares.reduce((sum, share) => sum + share, 0),
      total,
    );
    assert.ok(Math.max(...shares) - Math.min(...shares) <= 1, JSON.stringify(shares));
  }
});

test('turns as they are read have their fields and no other, each within its limits', () => {
  for (const turns of [{ turns: 2 }, { turns: 52, intervalDays: 14 }, { turns: 3, turned: true }])
    assert.equal(model.isSuccession(turns), true, JSON.stringify(turns));
  for (const wrong of [
    undefined,
    null,
    [],
    'three',
    {},
    { turns: 1 },
    { turns: '3' },
    { turns: 3, intervalDays: 0 },
    { turns: 3, intervalDays: '10' },
    { turns: 3, turned: false },
    { turns: 3, every: 10 },
  ])
    assert.equal(model.isSuccession(wrong), false, JSON.stringify(wrong));
});

const bedOf = (id, ...areas) => ({
  id,
  name: id,
  xCm: 0,
  yCm: 0,
  widthCm: 300,
  lengthCm: 200,
  areaPlan: patternPlan(...areas),
});

test('the row areas a garden’s turns name are planted in them, and the others stay as they are', () => {
  const rows = patternArea('single', { id: 'rows', widthCm: 100 });
  const others = patternArea('single', { id: 'others', xCm: 100, widthCm: 100 });
  const cleared = {
    ...patternArea('single', { id: 'cleared', xCm: 200, widthCm: 100 }),
    kind: 'unplanted',
    prepared: true,
  };
  const garden = {
    name: 'Garden',
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [
      bedOf('first', rows, others, cleared),
      bedOf('second', { ...rows, id: 'far' }),
      { ...bedOf('bare'), areaPlan: undefined },
    ],
  };
  const turns = { rows: { turns: 3, intervalDays: 10 }, cleared: { turns: 2 }, gone: { turns: 4 } };
  const drawn = model.withGardenTurns(garden, turns);
  const [first, second, bare] = drawn.beds;
  assert.deepEqual(first.areaPlan.areas[0], { ...rows, succession: { turns: 3, intervalDays: 10 } });
  assert.equal(first.areaPlan.areas[1], others, 'an area the turns do not name is the same object');
  assert.equal(first.areaPlan.areas[2], cleared, 'an area that is not rows has no turns');
  assert.equal(second, garden.beds[1], 'a bed with nothing in turns is the same object');
  assert.equal(bare, garden.beds[2]);
  assert.equal(drawn.name, 'Garden');
  assert.equal(garden.beds[0].areaPlan.areas[0].succession, undefined, 'the document given is not changed');
});

test('a document none of whose areas is in turns comes back as the same object', () => {
  const garden = { beds: [bedOf('first', patternArea('single'))] };
  assert.equal(model.withGardenTurns(garden, {}), garden);
  assert.equal(model.withGardenTurns(garden, { elsewhere: { turns: 3 } }), garden);
  // A name every object has is not an area of the answer.
  assert.equal(
    model.withGardenTurns({ beds: [bedOf('first', patternArea('single', { id: 'constructor' }))] }, {}).beds[0].areaPlan
      .areas[0].succession,
    undefined,
  );
});
