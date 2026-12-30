import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/support/modules/patterns.ts', 'locked-plants');
after(cleanupModules);

const bed = { widthCm: 600, lengthCm: 600 };

const centred = (kind, values = {}) =>
  patternArea(kind, { xCm: 200, yCm: 200, widthCm: 200, lengthCm: 200, ...values });

const locked = new Set(['area-a']);

const places = (areas, id = 'area-a') =>
  model
    .previewPlan({ ...patternPlan(), areas }, bed)
    .areas.get(id)
    .points.map(({ xCm, yCm, positionId }) => [xCm, yCm, positionId]);

const resized = (area, bounds, ids = locked) =>
  model.resizePlanAreas(patternPlan(area), { ...area, ...bounds }, bed, ids);

test('an area grown or shrunk on any side keeps its locked plants where they stand', () => {
  const sizes = [
    { widthCm: 390 },
    { widthCm: 190 },
    { xCm: 100, widthCm: 300 },
    { xCm: 210, widthCm: 190 },
    { yCm: 60, lengthCm: 500 },
    { yCm: 215, lengthCm: 170 },
    { xCm: 0, yCm: 0, widthCm: 600, lengthCm: 600 },
  ];
  let checked = 0;
  for (const kind of ['single', 'alternating', 'in-row'])
    for (const rowDirection of ['width', 'length'])
      for (const settings of [
        { rowCount: null },
        { rowCount: 3 },
        { rowCount: 3, maxPlants: 8 },
        { clearancesCm: { left: 45, top: 25 } },
      ])
        for (const size of sizes) {
          const area = centred(kind, { rowDirection, ...settings });
          const areas = resized(area, size);
          assert.ok(areas, JSON.stringify({ kind, rowDirection, settings, size }));
          assert.deepEqual(places(areas), places([area]), JSON.stringify({ kind, rowDirection, settings, size }));
          checked++;
        }
  assert.equal(checked, 168);
  const area = centred('single');
  assert.notDeepEqual(places(resized(area, { widthCm: 390 }, new Set())), places([area]), 'unlocked plants spread');
});

test('an edge stops at the outer plants, and going back leaves the clearances as they were', () => {
  const area = centred('single');
  const right = Math.max(...places([area]).map(([xCm]) => xCm));
  const atPlants = resized(area, { widthCm: right - 200 });
  assert.deepEqual(places(atPlants), places([area]));
  assert.equal(atPlants[0].clearancesCm.right, 0);
  assert.equal(resized(area, { widthCm: right - 205 }), null);
  const back = model.resizePlanAreas(patternPlan(atPlants[0]), { ...atPlants[0], widthCm: 200 }, bed, locked);
  assert.deepEqual(back, [area]);
});

test('an edge comes up to a lone plant, which stands in the middle of its clearances', () => {
  const area = centred('single', { rowCount: 1, maxPlants: 1 });
  const [[xCm, yCm]] = places([area]);
  const close = resized(area, { widthCm: xCm - 200, lengthCm: yCm - 200 });
  assert.deepEqual(places(close), places([area]));
  assert.equal(resized(area, { widthCm: xCm - 205 }), null);
});

test('a neighbour takes ground from a locked area only up to its plants; a move takes the plants along', () => {
  const first = patternArea('single', { widthCm: 200, lengthCm: 200 });
  const second = { ...first, id: 'area-b', xCm: 200 };
  const plan = patternPlan(first, second);
  const grow = (widthCm) => model.resizePlanAreas(plan, { ...first, widthCm }, bed, new Set(['area-b']));
  const near = Math.min(...places([first, second], 'area-b').map(([xCm]) => xCm));
  assert.deepEqual(places(grow(near), 'area-b'), places([first, second], 'area-b'));
  assert.equal(grow(near + 5), null);
  const moved = resized(first, { xCm: 100, yCm: 50 });
  assert.deepEqual(
    places(moved),
    places([first]).map(([xCm, yCm, id]) => [xCm + 100, yCm + 50, id]),
  );
  assert.equal(moved[0].clearancesCm, undefined);
});
