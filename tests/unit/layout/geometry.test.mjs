import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/unit/layout/planting-modules.ts', 'planting');
after(cleanupModules);

// A row of one crop; the number of rows is automatic unless given.
const row = (values = {}) => rows({ rowCount: null, ...values });

test('the default row direction follows the longer side of the bed', () => {
  assert.equal(model.defaultRowDirection(bed), 'length');
  assert.equal(model.defaultRowDirection({ widthCm: 200, lengthCm: 100 }), 'width');
});

test('rejects invalid per-area row controls and preserves zero capacity inside the border', () => {
  for (const rowCount of [0, -1, 1.5, 20001, undefined])
    assert.ok(model.validateAreaPlan(areaPlan(row({ rowCount })), bed));
  assert.ok(model.validateAreaPlan(areaPlan(row({ rowDirection: undefined })), bed));
  const small = { widthCm: 25, lengthCm: 25 };
  assert.equal(model.previewPlan(areaPlan(row(small)), small).points.length, 0);
  const smallest = { widthCm: 30, lengthCm: 30 };
  assert.equal(model.previewPlan(areaPlan(row(smallest)), smallest).points.length, 1);
});

test('rounds fractional spacing up to the grid and supports denser plan-specific overrides', () => {
  const custom = areaPlan(row({ plantSpacingCm: 12.5, rowSpacingCm: 15 }));
  const preview = model.previewPlan(custom, bed);
  assert.ok(preview.points.length > model.previewPlan(areaPlan(row()), bed).points.length);
  assert.equal(preview.points[1].yCm - preview.points[0].yCm, 15);
  assert.equal(custom.areas[0].pattern.crop.plantSpacingCm, 30, 'catalogue snapshot is retained');
});

test('free ground is found beside an area and enlarging the bed does not expand saved areas', () => {
  assert.equal(model.newAreaRectangle(bed, [row()]), null);
  assert.ok(model.newAreaRectangle(bed, [row({ lengthCm: 100 })]));
  assert.equal(
    model.previewPlan(areaPlan(rows()), { widthCm: 150, lengthCm: 250 }).points.length,
    model.previewPlan(areaPlan(rows()), bed).points.length,
    'enlarging the bed does not silently expand saved areas',
  );
});

test('companion cautions are advice and never block a plan', () => {
  const first = row({ widthCm: 50 }),
    second = row({ id: 'area-b', xCm: 50, widthCm: 50, crop: { ...snapshot, id: 'type-b', familyId: 'family-b' } });
  const draft = areaPlan(first, second);
  const catalogue = {
    families: [],
    crops: [],
    rules: [
      {
        id: 'rule',
        version: 1,
        first: { kind: 'family', id: 'family-a' },
        second: { kind: 'family', id: 'family-b' },
        relationship: 'caution',
        notes: 'Fixture warning',
      },
    ],
  };
  const [pair] = model.bedCompanions(draft, catalogue).pairs;
  assert.equal(pair.relationship, 'caution');
  assert.deepEqual(
    pair.explained.map((rule) => rule.notes),
    ['Fixture warning'],
  );
  assert.equal(model.validateAreaPlan(draft, bed), null);
  assert.equal(model.previewPlan(draft, bed).error, null);
});

test('a crop is never a pair with itself, however many areas or cultivars of it the bed has', () => {
  const first = row({ widthCm: 30 }),
    second = row({ id: 'area-b', xCm: 30, widthCm: 30 });
  const other = (id, familyId) => ({ id, crop: { ...snapshot, id: `type-${id}`, familyId }, plantSpacingCm: 30 });
  const mixed = row({
    id: 'area-c',
    xCm: 60,
    widthCm: 40,
    pattern: { kind: 'alternating', components: [other('c', 'family-c'), other('d', 'family-d')] },
  });
  const catalogue = {
    families: [],
    crops: [],
    rules: [
      {
        first: { kind: 'family', id: 'family-a' },
        second: { kind: 'family', id: 'family-a' },
        relationship: 'caution',
        notes: 'Not with itself',
      },
    ],
  };
  const none = { pairs: [], unknown: false };
  assert.deepEqual(model.bedCompanions(areaPlan(first, second), catalogue), none);
  const cultivar = { ...snapshot, cultivarId: 'red', cultivarName: 'Red', cultivarVersion: 1 };
  assert.deepEqual(model.bedCompanions(areaPlan(first, { ...second, ...row({ crop: cultivar }) }), catalogue), none);
  // Beside a mixed area only the pairs of different crops are there, which no rule names.
  assert.deepEqual(model.bedCompanions(areaPlan(first, second, mixed), catalogue), { pairs: [], unknown: true });
});

test('each pair of crops of a bed is judged once, whatever its areas and cultivars, and named by the crops', () => {
  const crop = (id, cultivarId) => ({
    ...snapshot,
    id,
    name: id,
    familyId: `family-${id}`,
    ...(cultivarId ? { cultivarId, cultivarName: cultivarId, cultivarVersion: 1 } : {}),
  });
  const planted = [crop('bean'), crop('leek', 'red'), crop('leek', 'blue'), crop('bean'), crop('pea')];
  const plan = areaPlan(...planted.map((item, index) => row({ id: `area-${index}`, yCm: index * 40, crop: item })));
  const rule = (id, second, relationship, notes) => ({
    id,
    version: 1,
    first: { kind: 'crop', id: 'bean' },
    second,
    relationship,
    notes,
  });
  const leek = rule('one', { kind: 'crop', id: 'leek' }, 'companion', 'Leeks');
  const named = ({ pairs }) =>
    pairs.map((pair) => [
      pair.crops.map((item) => [item.name, item.cultivarName].filter(Boolean).join(' · ')).join(' + '),
      pair.relationship,
      pair.explained.map((item) => item.notes).join(),
    ]);
  const general = model.bedCompanions(plan, { rules: [leek] });
  assert.deepEqual(named(general), [['bean + leek', 'companion', '']], 'a single word explains nothing');
  assert.equal(general.unknown, true, 'no rule names the pea');
  const red = rule('two', { kind: 'cultivar', id: 'red' }, 'caution', 'Same soil pests');
  assert.deepEqual(named(model.bedCompanions(plan, { rules: [leek, red] })), [
    ['bean + leek · red', 'caution', 'Same soil pests'],
    ['bean + leek', 'companion', ''],
  ]);
});

test('invalid inputs and oversized plans fail promptly without partial counts or enormous allocations', () => {
  for (const bad of [
    areaPlan(null),
    areaPlan(row({ plantSpacingCm: 0 })),
    areaPlan(row({ xCm: 1 })),
    areaPlan(row(), row({ id: 'area-b' })),
    areaPlan(row({ widthCm: 105 })),
  ])
    assert.ok(model.validateAreaPlan(bad, bed));
  const huge = { widthCm: 100000000, lengthCm: 100000000 };
  const preview = model.previewPlan(areaPlan(row({ ...huge, plantSpacingCm: 5, rowSpacingCm: 5 })), huge);
  assert.deepEqual(preview.error, { key: 'planting.validation.tooManyRows' });
  assert.equal(preview.points.length, 0);
  assert.equal(preview.areas.size, 0);
});

test('plans from before the current format are refused', () => {
  for (const version of [1, 2, 3, 4, 5])
    assert.ok(model.validateAreaPlan({ ...areaPlan(rows()), version }, bed), `version ${version}`);
});
