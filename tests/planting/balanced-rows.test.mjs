import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../auth/helpers.mjs';
import { areaV2, bed, planV5 } from './fixtures.mjs';

const model = await loadModule('tests/planting/modules.ts', 'balanced-rows');
after(cleanupModules);

test('two rows keep the requested spacing and maximise balanced border gaps until reaching 15 cm', () => {
  for (const [widthCm, expected] of [
    [140, [50, 90]],
    [100, [30, 70]],
    [70, [15, 55]],
    [60, [15, 45]],
  ]) {
    const area = areaV2({ widthCm, rowCount: 2 });
    const draft = planV5({ areas: [area] });
    const size = { ...bed, widthCm };
    const layout = model.balancedAreaLayout(area);
    assert.deepEqual([layout.rowPosition(0), layout.rowPosition(1)], expected);
    assert.equal(layout.error, null);
    const preview = model.previewPlanting(draft, size);
    assert.equal(preview.counts[0].rows, 2);
    assert.ok(preview.rowGuides.every((row) => row.warning === widthCm < 70));
    assert.ok(
      model
        .getAreaMeasurements(draft, area, size)
        .filter((item) => item.kind === 'border')
        .every((item) => item.distanceCm >= 15),
    );
  }
});

test('resizing keeps spacing as a target and restores it when the area grows again', () => {
  const area = areaV2({ rowCount: 3 });
  const narrow = { ...area, widthCm: 80 };
  const compressed = model.balancedAreaLayout(narrow);
  assert.deepEqual([0, 1, 2].map(compressed.rowPosition), [15, 40, 65]);
  assert.equal(compressed.rowStep, 25);
  const wider = model.balancedAreaLayout({ ...area, widthCm: 140 });
  assert.deepEqual([0, 1, 2].map(wider.rowPosition), [30, 70, 110]);
  assert.equal(area.rowSpacingCm, 40);
});

test('both orientations and shifted areas stay on the grid with centred row-distance guides', () => {
  for (const rowDirection of ['length', 'width']) {
    const area = areaV2({ xCm: 10, yCm: 20, widthCm: 95, lengthCm: 185, rowDirection, rowCount: 4 });
    const draft = planV5({ areas: [area] });
    const preview = model.previewPlanting(draft, { widthCm: 300, lengthCm: 300 });
    assert.equal(preview.error, null);
    assert.ok(preview.points.every((point) => point.xCm % 5 === 0 && point.yCm % 5 === 0));
    const all = model.getAreaMeasurements(draft, area, bed);
    const coordinate = rowDirection === 'length' ? 'yCm' : 'xCm';
    const centre = rowDirection === 'length' ? area.yCm + area.lengthCm / 2 : area.xCm + area.widthCm / 2;
    const borderGuide = all.find((item) => item.id === 'row-start');
    for (const gap of all.filter((item) => item.kind === 'row-gap')) {
      assert.equal(gap.start[coordinate], centre);
      assert.equal(gap.end[coordinate], centre);
      assert.notEqual(gap.start[coordinate], borderGuide.start[coordinate]);
    }
    const borders = all.filter((item) => item.id === 'row-start' || item.id === 'row-end');
    assert.ok(borders.every((item) => item.distanceCm >= 15));
    assert.ok(Math.abs(borders[0].distanceCm - borders[1].distanceCm) <= 5);
  }
});

test('automatic counts, single rows, fractional spacing and explicit overrides retain balanced placement', () => {
  for (const [values, expected] of [
    [{ rowCount: null }, [30, 70]],
    [{ rowCount: 1 }, [50]],
    [{ rowCount: 2, rowSpacingCm: 42.5 }, [30, 75]],
    [{ rowCount: 2, rowSpacingCm: 20 }, [40, 60]],
    [{ rowCount: 4 }, [15, 40, 60, 85]],
  ]) {
    const area = areaV2(values);
    const layout = model.balancedAreaLayout(area);
    assert.deepEqual(
      Array.from({ length: layout.rows }, (_, index) => layout.rowPosition(index)),
      expected,
    );
  }
});

test('tight rows produce warning measurements and guides while the plan remains applicable', () => {
  const area = areaV2({ rowCount: 4 });
  const draft = planV5({ areas: [area] });
  const preview = model.previewPlanting(draft, bed);
  const measurements = model.getAreaMeasurements(draft, area, bed);
  assert.equal(preview.error, null);
  assert.equal(preview.counts[0].rows, 4);
  assert.ok(measurements.filter((item) => item.kind === 'row-gap').every((item) => item.warning));
  assert.ok(preview.rowGuides.every((row) => row.warning));
  assert.ok(measurements.filter((item) => item.kind === 'border').every((item) => !item.warning));
  const safe = areaV2({ rowCount: 2 });
  assert.ok(model.getAreaMeasurements(planV5({ areas: [safe] }), safe, bed).every((item) => !item.warning));
});

test('measurements remain bounded and malformed spacing does not produce invalid drawing coordinates', () => {
  const area = areaV2({ widthCm: 100, lengthCm: 200, rowCount: 13 });
  const draft = planV5({ areas: [area] });
  assert.ok(model.visibleAreaMeasurements(model.getAreaMeasurements(draft, area, bed)).length <= 8);
  assert.deepEqual(model.getAreaMeasurements(draft, { ...area, plantSpacingCm: 0 }, bed), []);
  assert.deepEqual(model.getAreaMeasurements(draft, { ...area, rowCount: 0 }, bed), []);
});
