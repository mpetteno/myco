import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { bed, layoutArea } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/unit/layout/planting-modules.ts', 'balanced-rows');
after(cleanupModules);

// A row of one crop; the number of rows is automatic unless given.
const row = (values = {}) => rows({ rowCount: null, ...values });

test('two rows keep the requested spacing and maximise balanced border gaps until reaching 15 cm', () => {
  for (const [widthCm, expected] of [
    [140, [50, 90]],
    [100, [30, 70]],
    [70, [15, 55]],
    [60, [15, 45]],
  ]) {
    const area = row({ widthCm, rowCount: 2 });
    const draft = areaPlan(area);
    const size = { ...bed, widthCm };
    const layout = model.balancedAreaLayout(layoutArea({ widthCm, rowCount: 2 }));
    assert.deepEqual([layout.rowPositionCm(0), layout.rowPositionCm(1)], expected);
    assert.equal(layout.error, null);
    const preview = model.previewPlan(draft, size);
    assert.equal(preview.areas.get(area.id).rows, 2);
    assert.equal(preview.rowGuides[0].warning, widthCm < 70);
    assert.ok(
      model
        .areaMeasurements(area, model.previewPlan(draft, size))
        .filter((item) => item.kind === 'border')
        .every((item) => item.distanceCm >= 15),
    );
  }
});

test('resizing keeps spacing as a target and restores it when the area grows again', () => {
  const area = layoutArea({ rowCount: 3 });
  const narrow = { ...area, widthCm: 80 };
  const compressed = model.balancedAreaLayout(narrow);
  assert.deepEqual([0, 1, 2].map(compressed.rowPositionCm), [15, 40, 65]);
  assert.equal(compressed.rowStepCm, 25);
  const wider = model.balancedAreaLayout({ ...area, widthCm: 140 });
  assert.deepEqual([0, 1, 2].map(wider.rowPositionCm), [30, 70, 110]);
  assert.equal(area.rowSpacingCm, 40);
});

test('both orientations and shifted areas stay on the grid with centred row-distance guides', () => {
  for (const rowDirection of ['length', 'width']) {
    const area = row({ xCm: 10, yCm: 20, widthCm: 95, lengthCm: 185, rowDirection, rowCount: 4 });
    const draft = areaPlan(area),
      size = { widthCm: 300, lengthCm: 300 };
    const preview = model.previewPlan(draft, size);
    assert.equal(preview.error, null);
    assert.ok(preview.points.every((point) => point.xCm % 5 === 0 && point.yCm % 5 === 0));
    const all = model.areaMeasurements(area, model.previewPlan(draft, size));
    const coordinate = rowDirection === 'length' ? 'yCm' : 'xCm';
    const centre = rowDirection === 'length' ? area.yCm + area.lengthCm / 2 : area.xCm + area.widthCm / 2;
    for (const gap of all.filter((item) => item.kind === 'row-gap')) {
      assert.equal(gap.start[coordinate], centre);
      assert.equal(gap.end[coordinate], centre);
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
    const layout = model.balancedAreaLayout(layoutArea(values));
    assert.deepEqual(
      Array.from({ length: layout.rows }, (_, index) => layout.rowPositionCm(index)),
      expected,
    );
  }
});

test('tight rows produce warning measurements and guides while the plan remains applicable', () => {
  const area = row({ rowCount: 4 });
  const draft = areaPlan(area);
  const preview = model.previewPlan(draft, bed);
  const measurements = model.areaMeasurements(area, model.previewPlan(draft, bed));
  assert.equal(preview.error, null);
  assert.equal(preview.areas.get(area.id).rows, 4);
  assert.ok(measurements.filter((item) => item.kind === 'row-gap').every((item) => item.warning));
  assert.deepEqual(
    preview.rowGuides.slice(0, 3).map((row) => row.warning),
    [true, true, true],
  );
  assert.ok(measurements.filter((item) => item.kind === 'border').every((item) => !item.warning));
  const safe = row({ rowCount: 2 });
  assert.ok(model.areaMeasurements(safe, model.previewPlan(areaPlan(safe), bed)).every((item) => !item.warning));
});

test('a tight gap flags both of its rows', () => {
  const tightPair = row({ widthCm: 60, rowCount: 2 });
  assert.deepEqual(
    model.previewPlan(areaPlan(tightPair), { ...bed, widthCm: 60 }).rowGuides.map((guide) => guide.warning),
    [true, true],
  );
  const tightFour = row({ rowCount: 4 });
  assert.deepEqual(
    model.previewPlan(areaPlan(tightFour), bed).rowGuides.map((guide) => guide.warning),
    [true, true, true, true],
  );
});

test('measurements remain bounded and malformed spacing does not produce invalid drawing coordinates', () => {
  const area = row({ widthCm: 100, lengthCm: 200, rowCount: 13 });
  assert.ok(
    model.visibleAreaMeasurements(model.areaMeasurements(area, model.previewPlan(areaPlan(area), bed))).length <= 8,
  );
  for (const malformed of [row({ rowCount: 13, plantSpacingCm: 0 }), row({ rowCount: 0 })])
    assert.deepEqual(model.areaMeasurements(malformed, model.previewPlan(areaPlan(malformed), bed)), []);
});

test('three rows whose gaps cannot be equal report the smallest gap as their step', () => {
  const rows = model.balancedAreaLayout(layoutArea({ widthCm: 65, rowCount: 3 }));
  assert.deepEqual(
    [rows.rowPositionCm(1) - rows.rowPositionCm(0), rows.rowPositionCm(2) - rows.rowPositionCm(1)],
    [20, 15],
  );
  assert.equal(rows.rowStepCm, 15);
});
