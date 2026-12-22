/*
 * One preview of a plan for every screen and summary: each row area's plants by its id, the
 * rows alone so that nothing else hides them, kept for the plan object it was made from. The
 * measurements read an area of a preview; the totals count plants and areas by crop.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, bed, broadcast, rows, unplanted } from '../../support/fixtures/areas.mjs';
import { component, patternArea } from '../../support/fixtures/patterns.mjs';
import { snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/unit/layout/plan-preview-modules.ts', 'plan-preview');

after(cleanupModules);

const first = rows({ id: 'area-a', lengthCm: 100 });
const second = patternArea('alternating', { id: 'area-b', yCm: 100, lengthCm: 100 });
const plan = areaPlan(first, second);

const plantsOf = (preview) => [...preview.areas.values()].map((area) => area.plants);

test('each row area of a preview holds its own plants, guides and counts, under its id', () => {
  const preview = model.previewPlan(plan, bed);
  assert.equal(preview.error, null);
  assert.deepEqual([...preview.areas.keys()], ['area-a', 'area-b']);
  const a = preview.areas.get('area-a'),
    b = preview.areas.get('area-b');
  assert.deepEqual([a.plants, a.rows, b.plants, b.rows], [6, 2, 7, 2]);
  assert.deepEqual(
    b.components.map((entry) => [entry.componentId, entry.crop.id, entry.plants]),
    [
      ['a', 'crop-a', 4],
      ['b', 'crop-b', 3],
    ],
  );
  for (const [id, area] of preview.areas) {
    const items = [...area.points, ...area.rowGuides, ...area.regions, ...area.warnings];
    assert.ok(items.every((item) => item.areaId === id));
    assert.equal(area.points.length, area.plants);
  }
  assert.deepEqual(preview.points, [...a.points, ...b.points]);
  assert.deepEqual(preview.rowGuides, [...a.rowGuides, ...b.rowGuides]);
  assert.deepEqual(
    preview.rowGuides.map((guide) => [guide.areaId, guide.crop.id, guide.warning]),
    [
      ['area-a', 'type-a', false],
      ['area-a', 'type-a', false],
      ['area-b', 'crop-a', true],
      ['area-b', 'crop-b', false],
    ],
  );
});

test('a problem outside the rows hides no plant; one in the rows hides them all, with its message', () => {
  const overlapping = areaPlan(first, broadcast({ id: 'area-c', widthCm: 10, lengthCm: 10 }));
  assert.deepEqual(model.validateAreaPlan(overlapping, bed), { key: 'planting.validation.areaOverlap' });
  const shown = model.previewPlan(overlapping, bed);
  assert.equal(shown.error, null);
  assert.deepEqual(plantsOf(shown), [6]);
  const crowded = model.previewPlan(areaPlan(rows({ rowCount: 50 })), bed);
  assert.equal(crowded.error.key, 'planting.validation.fit');
  assert.deepEqual([crowded.areas.size, crowded.points.length, crowded.rowGuides.length], [0, 0, 0]);
});

test('the same plan object and bed size give the same preview back; a copy or another size a new one', () => {
  const preview = model.previewPlan(plan, bed);
  assert.equal(model.previewPlan(plan, { ...bed }), preview);
  const copy = structuredClone(plan);
  assert.notEqual(model.previewPlan(copy, bed), preview);
  assert.deepEqual(model.previewPlan(copy, bed), preview);
  const wider = model.previewPlan(plan, { ...bed, widthCm: 120 });
  assert.notEqual(wider, preview);
  assert.equal(model.previewPlan(plan, { widthCm: 120, lengthCm: bed.lengthCm }), wider);
});

test('a planned preview shows every position of the layout, a shown one what is in the ground', () => {
  const position = model.previewPlan(plan, bed).areas.get('area-a').points[0].positionId;
  const partly = areaPlan({ ...first, occupiedPlantPositions: [position] }, second);
  assert.deepEqual(plantsOf(model.previewPlan(partly, bed)), [1, 7]);
  assert.deepEqual(plantsOf(model.previewPlan(partly, bed, { planned: true })), [6, 7]);
  assert.deepEqual(plantsOf(model.previewPlan(partly, bed)), [1, 7]);
});

test('no plan, or a plan without rows, previews as no plants and no error', () => {
  for (const value of [null, undefined, areaPlan(), areaPlan(unplanted())]) {
    const preview = model.previewPlan(value, bed);
    assert.deepEqual(
      [preview.error, preview.areas.size, preview.points.length, preview.rowGuides.length],
      [null, 0, 0, 0],
    );
  }
});

test('the measurements of a row area read it from a preview', () => {
  const preview = model.previewPlan(plan, bed);
  const shown = (measurements) =>
    measurements.map(({ id, distanceCm, recommendedCm }) => [id, distanceCm, recommendedCm]);
  assert.deepEqual(shown(model.getAreaMeasurements(first, preview)), [
    ['row-start', 30, 15],
    ['row-end', 30, 15],
    ['plant-start', 20, 15],
    ['plant-end', 20, 15],
    ['row-gap-1', 40, 40],
  ]);
  assert.deepEqual(shown(model.getEditorAreaMeasurements(first, preview, plan.areas)), [
    ['row-start', 30, 15],
    ['row-end', 30, 15],
    ['plant-start', 20, 15],
    ['area-gap:bottom:area-b:0', 40, null],
    ['row-gap-1', 40, 40],
  ]);
  assert.deepEqual(model.areaClearances(first, model.previewPlan(plan, bed, { planned: true })), {
    left: 30,
    right: 30,
    top: 20,
    bottom: 20,
  });
});

test("plant totals count the plants and the areas of each crop, in the plan's order", () => {
  const left = rows({ id: 'area-a', widthCm: 50, lengthCm: 100 }),
    right = rows({ id: 'area-c', xCm: 50, widthCm: 50, lengthCm: 100 });
  const preview = model.previewPlan(areaPlan(left, second, right), bed);
  const key = (crop) => model.plantSelectionKey(crop);
  assert.deepEqual(
    model.plantTotalsByType(preview, (crop) => crop.name.toUpperCase()),
    [
      { id: key(snapshot), name: 'TYPE A', plants: 12, areas: 2 },
      { id: key(component('a').crop), name: 'CROP A', plants: 4, areas: 1 },
      { id: key(component('b').crop), name: 'CROP B', plants: 3, areas: 1 },
    ],
  );
  // Rows of A, B and A again: A's plants are added up, and its area counted once.
  const twice = patternArea('alternating', {
    id: 'area-b',
    yCm: 100,
    lengthCm: 100,
    rowCount: 3,
    pattern: {
      kind: 'alternating',
      components: [component('a'), component('b'), component('c', { crop: component('a').crop })],
    },
  });
  assert.deepEqual(
    model.plantTotalsByType(model.previewPlan(areaPlan(twice), bed), (crop) => crop.name),
    [
      { id: key(component('a').crop), name: 'Crop a', plants: 7, areas: 1 },
      { id: key(component('b').crop), name: 'Crop b', plants: 3, areas: 1 },
    ],
  );
});
