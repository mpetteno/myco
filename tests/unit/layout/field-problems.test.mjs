/*
 * The fields of a plan that hold a value that cannot be saved: only values the plan's own check
 * refuses, in the order the editor shows them, and named by their label.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, broadcast, rows } from '../../support/fixtures/areas.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { patternArea } from '../../support/fixtures/patterns.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { planCorpus } from '../../support/plan-corpus/plan-corpus.mjs';

const model = await loadModule('tests/unit/layout/field-problems-modules.ts', 'field-problems');
after(cleanupModules);

const { t } = model.createI18n('en');

const fields = (area) => model.areaFieldProblems(area).map(({ field, part }) => (part ? `${field} ${part}` : field));

const named = (area) => model.messageText(t, model.fieldProblemName(model.firstFieldProblem(areaPlan(area))));

test('a plan that can be saved has no field to correct', () => {
  const saved = planCorpus().filter(({ plan, bed: size }) => {
    try {
      return model.validateAreaPlan(plan, size) === null;
    } catch {
      return false;
    }
  });
  assert.ok(saved.length > 10);
  for (const { plan } of saved) assert.equal(model.firstFieldProblem(plan), null);
});

const layer = { id: 'layer-a', material: straw };
const mixture = patternArea('alternating');
const [first, second] = mixture.pattern.components;
const mixed = (...components) => ({ ...mixture, pattern: { ...mixture.pattern, components } });

for (const [what, area, expected, name] of [
  ['no row', rows({ rowCount: 0 }), 'rowCount', 'Number of rows'],
  ['half a row', rows({ rowCount: 1.5 }), 'rowCount', 'Number of rows'],
  ['automatic rows with no distance', rows({ rowCount: null, rowSpacingCm: 0 }), 'rowSpacing', 'Between rows'],
  ['no plant distance', rows({ plantSpacingCm: 0 }), 'plantSpacing single', 'Between plants in a row'],
  ['a border off the grid', rows({ clearancesCm: { left: 17 } }), 'clearance left', 'Plant clearances, Left'],
  [
    'a crop of a mixture with no plant distance',
    mixed(first, { ...second, plantSpacingCm: 0 }),
    `plantSpacing ${second.id}`,
    'Crop B, Between plants in a row',
  ],
  [
    'a mixture with no row distance',
    { ...mixed(first, second), rowSpacingCm: 0 },
    'rowSpacing',
    'Target distance between rows',
  ],
  ['one turn only', patternArea('single', { succession: { turns: 1 } }), 'successionTurns', 'Turns'],
  [
    'more days between turns than the most',
    patternArea('single', { succession: { turns: 3, intervalDays: 121 } }),
    'successionDays',
    'Between turns',
  ],
  ['no density', broadcast({ density: 0 }), 'density', 'Sowing density'],
  ['more density than the most', broadcast({ density: 1_000_001 }), 'density', 'Sowing density'],
  ['a mulch depth below 0', rows({ mulch: [{ ...layer, depthCm: -1 }] }), 'mulchDepth layer-a', 'Layer 1, Layer depth'],
])
  test(`${what} is a field to correct, and the plan's check refuses it too`, () => {
    assert.deepEqual(fields(area), [expected]);
    assert.equal(named(area), name);
    assert.ok(model.validateAreaPlan(areaPlan(area), bed));
  });

test('each number of the turns says what to enter in the words of its own field', () => {
  const [turns, days] = model.areaFieldProblems(patternArea('single', { succession: { turns: 1, intervalDays: 121 } }));
  assert.deepEqual(turns.error, { key: 'editor.successionTurnsInvalid', values: { minimum: 2, maximum: 52 } });
  assert.deepEqual(days.error, { key: 'editor.successionDaysInvalid', values: { minimum: 1, maximum: 120 } });
  assert.equal(model.messageText(t, days.error), 'Enter a whole number from 1 to 120, or leave the field empty.');
});

test('the first field named is the first one shown', () => {
  const area = { ...rows({ plantSpacingCm: 0, rowCount: 0 }), mulch: [{ ...layer, depthCm: 0 }] };
  assert.deepEqual(fields(area), ['rowCount', 'plantSpacing single', 'mulchDepth layer-a']);
  const plan = areaPlan(rows(), { ...area, id: 'area-b', xCm: 100 });
  assert.equal(model.firstFieldProblem(plan).area.id, 'area-b');
});

test('rows that do not fit belong to no field', () => {
  const plan = areaPlan(rows({ rowCount: 60 }));
  assert.ok(model.validateAreaPlan(plan, bed));
  assert.equal(model.firstFieldProblem(plan), null);
});
