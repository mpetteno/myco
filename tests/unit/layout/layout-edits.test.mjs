import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { component, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const edits = await loadModule('tests/unit/layout/layout-edits-modules.ts', 'layout-edits');

after(cleanupModules);

const areaOf = (plan) => plan.areas[0];

test('a single crop changed to alternating rows keeps the crop and adds a blank second entry', () => {
  const single = patternArea('single');
  const { pattern } = areaOf(edits.changeRowPattern(patternPlan(single), single.id, 'alternating'));
  assert.equal(pattern.kind, 'alternating');
  assert.deepEqual(
    pattern.components.map((entry) => entry.crop.id),
    [single.pattern.crop.id, ''],
  );
});

test('a blank entry does not take the format of the first crop', () => {
  const single = patternArea('single');
  const planted = { ...single, pattern: { ...single.pattern, crop: { ...single.pattern.crop, format: 'F1' } } };
  const { pattern } = areaOf(edits.changeRowPattern(patternPlan(planted), planted.id, 'alternating'));
  assert.deepEqual(
    pattern.components.map((entry) => entry.crop.format),
    ['F1', undefined],
  );
});

test('a single crop changed to mixed rows asks for a new row spacing', () => {
  const single = patternArea('single');
  assert.equal(areaOf(edits.changeRowPattern(patternPlan(single), single.id, 'alternating')).rowSpacingCm, 0);
});

test('mixed rows changed to a single crop keep the entry chosen', () => {
  const mixed = patternArea('alternating');
  const { pattern } = areaOf(edits.changeRowPattern(patternPlan(mixed), mixed.id, 'single', 'b'));
  assert.deepEqual(pattern, { kind: 'single', crop: component('b').crop, plantSpacingCm: 30 });
});

test('mixed rows changed to a single crop without a choice keep the first entry', () => {
  const mixed = patternArea('alternating');
  assert.equal(areaOf(edits.changeRowPattern(patternPlan(mixed), mixed.id, 'single')).pattern.crop.id, 'crop-a');
});

test('rows changed to plants mixed within each row repeat their sequence', () => {
  const mixed = patternArea('alternating');
  assert.equal(areaOf(edits.changeRowPattern(patternPlan(mixed), mixed.id, 'in-row')).pattern.sequence, 'repeat');
});

test('changing rows to the kind they already are changes nothing', () => {
  const plan = patternPlan(patternArea('alternating'));
  assert.equal(edits.changeRowPattern(plan, 'area-a', 'alternating'), plan);
});

test('moving an entry down swaps it with the next one', () => {
  const { pattern } = patternArea('alternating');
  assert.deepEqual(
    edits.reorderRowComponent(pattern, 0, 1).components.map((entry) => entry.id),
    ['b', 'a'],
  );
});

test('moving the last entry further down changes nothing', () => {
  const { pattern } = patternArea('alternating');
  assert.equal(edits.reorderRowComponent(pattern, 1, 1), pattern);
});

const composter = { id: 'bin', xCm: 0, yCm: 0, widthCm: 50, lengthCm: 50 };

test('a moved composter lands on the 5 cm grid', () => {
  assert.deepEqual(edits.composterMovePosition(composter, { xCm: 112, yCm: 13 }, [composter]), { xCm: 110, yCm: 15 });
});

test('a composter cannot be moved over a bed', () => {
  const bed = { id: 'bed', xCm: 100, yCm: 0, widthCm: 100, lengthCm: 100 };
  assert.equal(edits.composterMovePosition(composter, { xCm: 120, yCm: 20 }, [composter, bed]), null);
});

test('a new composter goes to a free place inside the garden', () => {
  const bed = { id: 'bed', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 };
  const position = edits.findComposterPosition(50, { widthCm: 300, lengthCm: 300 }, [bed]);
  const inside = position.xCm + 50 <= 300 && position.yCm + 50 <= 300;
  const clear = position.xCm >= 100 || position.yCm >= 100;
  assert.equal(inside && clear, true);
});

test('in a full garden a new composter goes beside the top edge, right of what is there', () => {
  const bed = { id: 'bed', xCm: 0, yCm: 0, widthCm: 300, lengthCm: 300 };
  const outside = { id: 'old-bin', xCm: 300, yCm: 0, widthCm: 50, lengthCm: 50 };
  assert.deepEqual(edits.findComposterPosition(50, { widthCm: 300, lengthCm: 300 }, [bed, outside]), {
    xCm: 350,
    yCm: 0,
  });
});
