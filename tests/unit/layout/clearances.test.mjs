import assert from 'node:assert/strict';
import { test, after } from 'node:test';

import { rows, broadcast, areaPlan, bed } from '../../support/fixtures/areas.mjs';
import { layoutArea, snapshot } from '../../support/fixtures/planting.mjs';
import { loadModule, cleanupModules } from '../../support/loader.mjs';
const model = await loadModule('tests/unit/layout/planting-modules.ts', 'clearances');
const areas = await loadModule('tests/support/modules/areas.ts', 'clearance-areas');
after(cleanupModules);

// A row of one crop; the number of rows is automatic unless given.
const row = (values = {}) => rows({ rowCount: null, ...values });
const preview = (area) => model.previewPlan(areaPlan(area), { ...bed, widthCm: 300, lengthCm: 400 });

test('absent and default clearances retain existing positions and counts', () => {
  for (const rowDirection of ['length', 'width'])
    for (const rowCount of [null, 1, 2, 4]) {
      const area = row({ rowDirection, rowCount });
      const before = preview(area),
        explicit = preview({ ...area, clearancesCm: { top: 15, right: 15, bottom: 15, left: 15 } });
      assert.deepEqual(before, explicit);
    }
});

test('asymmetric minimums stay on bed axes in both row directions and survive area moves', () => {
  for (const rowDirection of ['length', 'width'])
    for (const rowCount of [null, 1, 2]) {
      const area = row({ rowDirection, rowCount, clearancesCm: { top: 35, right: 20, bottom: 25, left: 45 } });
      const result = preview(area);
      assert.equal(result.error, null);
      assert.ok(result.points.length);
      const min = model.clearancesOrDefault(model.rowClearanceSettings(area)),
        measurements = model.areaMeasurements(area, model.previewPlan(areaPlan(area), bed));
      const actual = model.measuredClearances(measurements, area);
      for (const side of model.clearanceSides)
        assert.ok(actual[side] >= min[side], `${side}: ${actual[side]} >= ${min[side]}`);
      assert.ok(measurements.filter((m) => m.kind === 'border').every((m) => !m.warning && m.recommendedCm >= 15));
      const moved = preview({ ...area, xCm: 50, yCm: 100 });
      assert.equal(moved.error, null);
      assert.deepEqual(
        moved.points.map((p) => ({ ...p, xCm: p.xCm - 50, yCm: p.yCm - 100 })),
        result.points,
      );
    }
});

test('manual rows compress to respect minima, automatic rows recalculate, and impossible layouts fail', () => {
  const clearancesCm = { left: 50, right: 15 };
  const layout = model.balancedAreaLayout(layoutArea({ rowCount: 2, clearancesCm }));
  assert.equal(layout.rowStepCm, 35);
  assert.equal(layout.rows, 2);
  assert.deepEqual([layout.rowPositionCm(0), layout.rowPositionCm(1)], [50, 85]);
  assert.equal(model.balancedAreaLayout(layoutArea({ clearancesCm })).rows, 1);
  for (const value of [
    row({ rowCount: 2, clearancesCm, widthCm: 65 }),
    row({ clearancesCm, widthCm: 60 }),
    row({ clearancesCm, lengthCm: 25 }),
  ])
    assert.ok(preview(value).error);
  const two = areaPlan(row({ clearancesCm, widthCm: 60 }), row({ id: 'other', xCm: 100 }));
  assert.ok(
    model.previewPlan(two, { widthCm: 300, lengthCm: 400 }).error,
    'another populated area cannot hide an empty overridden area',
  );
});

test('clearance validation rejects malformed values, unsafe numbers and negative values', () => {
  const bad = [
    null,
    [],
    15,
    '15',
    { left: null },
    { left: '20' },
    { right: -5 },
    { left: 7 },
    { bottom: 17.5 },
    { top: 16 },
    { left: Infinity },
    { right: Number.MAX_SAFE_INTEGER + 1 },
    { unknown: 20 },
  ];
  for (const clearancesCm of bad) assert.ok(preview(row({ clearancesCm })).error, JSON.stringify(clearancesCm));
  assert.ok(areas.validateAreaPlan(areaPlan(broadcast({ clearancesCm: { left: 20 } })), bed));
});

test('a clearance may go below the border distance of the crop, down to the edge itself', () => {
  const crop = { ...snapshot, borderDistanceCm: 25 };
  for (const cm of [0, 5, 20]) {
    const area = row({ rowCount: 2, crop, clearancesCm: { top: cm, right: cm, bottom: cm, left: cm } });
    const { error, points } = preview(area);
    assert.equal(error, null);
    const [xs, ys] = [points.map((point) => point.xCm), points.map((point) => point.yCm)];
    assert.deepEqual(
      [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
      [cm, area.widthCm - cm, cm, area.lengthCm - cm],
    );
  }
  const [first] = preview(row({ rowCount: 2, crop, clearancesCm: { left: 0 } })).points;
  assert.deepEqual([first.xCm, first.yCm], [0, 25], 'a side without a distance keeps the one of the crop');
});

test('area and bed resizing preserve clearances in cm and stop before any affected area no longer fits', () => {
  const first = rows({ clearancesCm: { left: 50 } }),
    source = { ...bed, areaPlan: areaPlan(first) };
  const resized = areas.resizeBedContents(source, { ...bed, widthCm: 70 });
  assert.equal(resized.error, null);
  assert.deepEqual(resized.bed.areaPlan.areas[0].clearancesCm, { left: 50 });
  assert.ok(areas.resizeBedContents(source, { ...bed, widthCm: 65 }).error);
  const other = rows({ id: 'other', xCm: 100, clearancesCm: { right: 50 } }),
    size = { widthCm: 200, lengthCm: 200 };
  const plan = areaPlan(first, other);
  assert.ok(areas.resizePlanAreas(plan, { ...first, widthCm: 130 }, size));
  assert.equal(areas.resizePlanAreas(plan, { ...first, widthCm: 135 }, size), null);
});

test('copy, paste and reload preserve independent overrides and summary quantities', () => {
  const first = rows({ clearancesCm: { left: 50, top: 30 } }),
    plan = areaPlan(first);
  const copy = areas.copyAreaPlan(plan);
  copy.areas[0].clearancesCm.left = 60;
  assert.equal(first.clearancesCm.left, 50);
  const size = { ...bed, widthCm: 300 };
  const pasted = areas.pastedArea(first, size, plan);
  assert.ok(pasted);
  assert.notEqual(pasted.id, first.id);
  assert.deepEqual(pasted.clearancesCm, first.clearancesCm);
  const loaded = areas.areaPlanFromBed(JSON.parse(JSON.stringify({ ...size, areaPlan: areaPlan(first, pasted) })));
  assert.deepEqual(
    loaded.areas.map((a) => a.clearancesCm),
    [first.clearancesCm, first.clearancesCm],
  );
  const count = model.previewPlan(loaded, size).points.length;
  assert.equal(areas.gardenTotals([{ ...size, areaPlan: loaded }]).totalPlants, count);
});

test('a row gap in an alternating pattern with a crop not planted is judged by the crops of the rows on each side', () => {
  const entry = (id, rowSpacingCm) => ({
    id,
    crop: { ...snapshot, id: `type-${id}`, rowSpacingCm },
    plantSpacingCm: 30,
  });
  // Rows A, B, A, 20 cm apart; only the A rows are planted, so the gap drawn is A to A, 40 cm.
  const planned = rows({
    rowCount: 3,
    rowSpacingCm: 20,
    pattern: { kind: 'alternating', components: [entry('a', 30), entry('b', 60)] },
  });
  const planted = model
    .previewPlan(areaPlan(planned), bed)
    .points.filter((point) => point.componentId === 'a')
    .map((point) => point.positionId);
  const area = { ...planned, occupiedPlantPositions: planted };
  const gaps = model
    .areaMeasurements(area, model.previewPlan(areaPlan(area), bed))
    .filter((item) => item.kind === 'row-gap');
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].recommendedCm, 30);
  assert.equal(gaps[0].warning, false);
});

test('the clearances shown for a row are its planned layout, whatever is planted, for one crop or several', () => {
  const shown = (plan, area, size = bed) =>
    model.areaClearances(area, model.previewPlan(plan, size, { planned: true }));
  const single = row({ rowCount: 2 });
  const planned = shown(areaPlan(single), single);
  assert.ok(Object.values(planned).every((value) => typeof value === 'number'));
  // The first row is cleared: what is shown stays the planned layout.
  const secondRow = model
    .previewPlan(areaPlan(single), bed)
    .points.filter((point) => point.rowIndex === 1)
    .map((point) => point.positionId);
  const cleared = { ...single, occupiedPlantPositions: secondRow };
  assert.deepEqual(shown(areaPlan(cleared), cleared), planned);
  // Another row area that cannot be laid out leaves every row without values, one crop or several.
  const entry = (id) => ({ id, crop: { ...snapshot, id: `type-${id}` }, plantSpacingCm: 30 });
  const mixed = row({ rowCount: 2, pattern: { kind: 'alternating', components: [entry('a'), entry('b')] } });
  const broken = row({ id: 'broken', xCm: 100, rowCount: 40 });
  const wide = { ...bed, widthCm: 200 };
  for (const area of [single, mixed])
    assert.ok(Object.values(shown(areaPlan(area, broken), area, wide)).every((value) => value === undefined));
});
