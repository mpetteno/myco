import assert from 'node:assert/strict';
import { test, after } from 'node:test';

import { rows, broadcast, areaPlan, bed } from '../../support/fixtures/areas.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { loadModule, cleanupModules } from '../../support/loader.mjs';
const model = await loadModule('tests/support/modules/areas.ts', 'bed-resize');
after(cleanupModules);

test('bed resizing scales shared edges, gaps and attached mulch without changing planting choices', () => {
  const source = {
    ...bed,
    widthCm: 200,
    areaPlan: areaPlan(
      rows({ widthCm: 100, mulch: [{ id: 'layer', material: straw }] }),
      broadcast({ id: 'cover', xCm: 100, widthCm: 100 }),
    ),
  };
  const saved = structuredClone(source);
  for (const [widthCm, lengthCm] of [
    [150, 150],
    [300, 250],
  ]) {
    const result = model.resizeBedContents(source, { ...source, xCm: 20, yCm: 30, widthCm, lengthCm });
    assert.equal(result.error, null);
    const [first, second] = result.bed.areaPlan.areas;
    assert.equal(first.xCm + first.widthCm, second.xCm);
    assert.equal(second.xCm + second.widthCm, widthCm);
    assert.equal(first.lengthCm, lengthCm);
    assert.equal(second.lengthCm, lengthCm);
    assert.equal(first.rowCount, 2);
    assert.equal(first.pattern.plantSpacingCm, 30);
    assert.deepEqual(first.mulch, saved.areaPlan.areas[0].mulch);
    assert.deepEqual(second.sowing, saved.areaPlan.areas[1].sowing);
    assert.equal(second.density, saved.areaPlan.areas[1].density);
    assert.equal(model.validateAreaPlan(result.bed.areaPlan, result.bed), null);
  }
  assert.deepEqual(source, saved);
});

test('minimum row clearances and chosen rows stop shrinking atomically; broadcast areas can shrink to one cell', () => {
  const source = { ...bed, areaPlan: areaPlan(rows({ plant: { ...rows().pattern.plant, borderDistanceCm: 15 } })) };
  assert.equal(model.resizeBedContents(source, { ...source, widthCm: 35, lengthCm: 30 }).error, null);
  for (const dimensions of [
    { widthCm: 30, lengthCm: 30 },
    { widthCm: 35, lengthCm: 25 },
  ]) {
    assert.match(model.resizeBedContents(source, { ...source, ...dimensions }).error, /more space/);
    assert.equal(
      model.getResizedBed(
        source,
        'bottom-right',
        { xCm: dimensions.widthCm, yCm: dimensions.lengthCm },
        { garden: { widthCm: 500, lengthCm: 500 }, beds: [source] },
      ),
      null,
    );
  }
  const cover = { ...bed, areaPlan: areaPlan(broadcast()) };
  assert.equal(model.resizeBedContents(cover, { ...cover, widthCm: 5, lengthCm: 5 }).error, null);
});

test('every bed handle adjusts areas while keeping the opposite edge and enforcing garden collisions', () => {
  const source = { ...bed, xCm: 100, yCm: 100, areaPlan: areaPlan(rows()) };
  const garden = { widthCm: 500, lengthCm: 500 };
  for (const [handle, xCm, yCm] of [
    ['top-left', 110, 110],
    ['top-middle', 150, 110],
    ['top-right', 190, 110],
    ['middle-left', 110, 200],
    ['middle-right', 190, 200],
    ['bottom-left', 110, 290],
    ['bottom-middle', 150, 290],
    ['bottom-right', 190, 290],
  ]) {
    const next = model.getResizedBed(source, handle, { xCm, yCm }, { garden, beds: [source] });
    assert.ok(next, handle);
    assert.equal(next.areaPlan.areas[0].widthCm, next.widthCm);
    assert.equal(next.areaPlan.areas[0].lengthCm, next.lengthCm);
    assert.equal(model.validateAreaPlan(next.areaPlan, next), null);
  }
  const neighbour = { ...bed, id: 'other', xCm: 200, yCm: 100 };
  assert.equal(
    model.getResizedBed(source, 'middle-right', { xCm: 210, yCm: 200 }, { garden, beds: [source, neighbour] }),
    null,
  );
});

test(
  'a row area whose layout holds no plants does not block a bed resize',
  { todo: 'red: a row area with no plants blocks resizing the bed (Stage 2)' },
  () => {
    const source = { ...bed, areaPlan: areaPlan(rows({ widthCm: 20, lengthCm: 20, rowCount: null })) };
    const result = model.resizeBedContents(source, { ...source, lengthCm: 105 }, (key) => key);
    assert.equal(result.error, null);
  },
);

test(
  'a partly planted or fully harvested row area is refused a new size with the message the database gives',
  { todo: 'red: a row area with no plants blocks resizing the bed (Stage 2)' },
  () => {
    for (const occupiedPlantPositions of [['0:0:0'], []]) {
      const source = { ...bed, areaPlan: areaPlan(rows({ occupiedPlantPositions })) };
      const result = model.resizeBedContents(source, { ...source, widthCm: 200 }, (key) => key);
      assert.equal(result.error, 'planting.validation.resizePlanted', JSON.stringify(occupiedPlantPositions));
    }
  },
);

test('a refused bed resize reports its reason as a message in the language it is given', () => {
  const source = { ...bed, xCm: 100, yCm: 100, areaPlan: areaPlan(rows()) };
  const neighbour = { ...bed, id: 'other', xCm: 200, yCm: 100 };
  const garden = { widthCm: 500, lengthCm: 500 };
  const reported = [];
  const blocked = { t: (key) => key, onBlocked: (message) => reported.push(message) };

  const refused = model.getResizedBed(
    source,
    'middle-right',
    { xCm: 210, yCm: 200 },
    { garden, beds: [source, neighbour], blocked },
  );
  const accepted = model.getResizedBed(
    source,
    'middle-right',
    { xCm: 190, yCm: 200 },
    { garden, beds: [source, neighbour], blocked },
  );

  assert.equal(refused, null);
  assert.ok(accepted);
  assert.deepEqual(reported, ['editor.bedOverlap', null]);
});
