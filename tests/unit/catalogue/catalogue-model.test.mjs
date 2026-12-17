import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { broadcast, rows, unplanted } from '../../support/fixtures/areas.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/support/modules/catalogue.ts', 'catalogue-model');

const { catalogueText, emptyTranslations } = await loadModule(
  'src/domain/catalogue/catalogueTranslation.ts',
  'catalogue-translation',
);

after(cleanupModules);

const families = [
  { id: 'a', plantSpacingCm: 30, rowSpacingCm: 40 },
  { id: 'b', plantSpacingCm: 20, rowSpacingCm: 60 },
];

const a = { id: 'type-a', familyId: 'a', plantSpacingCm: null, rowSpacingCm: 50 };
const b = { id: 'type-b', familyId: 'b', plantSpacingCm: 35, rowSpacingCm: null };
const rule = (first, second, relationship) => ({ first, second, relationship });
const family = (id) => ({ kind: 'family', id });
const plant = (id) => ({ kind: 'plant', id });

test('inherits each missing spacing independently', () => {
  const first = model.effectiveSpacing(a, families),
    second = model.effectiveSpacing(b, families);
  assert.deepEqual(first, { plantSpacingCm: 30, rowSpacingCm: 50 });
  assert.deepEqual(second, { plantSpacingCm: 35, rowSpacingCm: 60 });
  assert.equal(model.effectiveSpacing({ ...a, familyId: 'missing' }, families).plantSpacingCm, null);
});

test('companion advice is symmetric, specific type rules override family rules and unknown remains unknown', () => {
  const rules = [rule(family('a'), family('b'), 'caution'), rule(plant(a.id), family('b'), 'companion')];
  assert.equal(model.companionAdvice(a, b, rules).relationship, 'companion');
  assert.equal(model.companionAdvice(b, a, rules).relationship, 'companion');
  rules.push(rule(plant(a.id), plant(b.id), 'caution'));
  assert.equal(model.companionAdvice(a, b, rules).relationship, 'caution');
  assert.equal(model.companionAdvice(a, b, []).relationship, 'unknown');
});

test('conflicting guidance at equal specificity produces a warning without prohibiting a plan', () => {
  const rules = [rule(plant(a.id), family('b'), 'companion'), rule(family('a'), plant(b.id), 'caution')];
  const advice = model.companionAdvice(a, b, rules);
  assert.equal(advice.relationship, 'caution');
  assert.equal(advice.rules.length, 2);
  assert.deepEqual(model.orderedTargets(plant(b.id), family('a')), [family('a'), plant(b.id)]);
});

test('catalogue distances are positive centimetre recommendations; blank means inherit and decimals are preserved', () => {
  assert.equal(model.parseSpacingCm(''), null);
  assert.equal(model.parseSpacingCm(' 12.5 '), 12.5);
  assert.equal(model.validateSpacing({ plantSpacingCm: 12.5, rowSpacingCm: null }), null);
  for (const value of [0, -5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
    assert.ok(model.validateSpacing({ plantSpacingCm: value, rowSpacingCm: 10 }));
});

test('cultivar companion overrides are symmetric and isolated to that cultivar', () => {
  const rules = [
    rule(plant(a.id), plant(b.id), 'caution'),
    rule({ kind: 'cultivar', id: 'variety' }, family('b'), 'companion'),
  ];
  assert.equal(model.companionAdvice({ ...a, cultivarId: 'variety' }, b, rules).relationship, 'companion');
  assert.equal(model.companionAdvice(b, { ...a, cultivarId: 'variety' }, rules).relationship, 'companion');
  assert.equal(model.companionAdvice({ ...a, cultivarId: 'other' }, b, rules).relationship, 'caution');
  assert.equal(model.companionAdvice(a, b, rules).relationship, 'caution');
});

test('an unplanted area with a name is called by its name', () => {
  const display = catalogueText(emptyTranslations, 'en');
  assert.equal(display.area(unplanted({ name: 'Path to the shed' })), 'Path to the shed');
  assert.equal(display.area(unplanted()), 'Unplanted');
  // What grows in an area names it, whatever name the area was saved with.
  assert.equal(display.area(rows({ name: 'Old custom name' })), 'Type A');
  assert.equal(display.area(broadcast({ name: 'Old custom name' })), 'Green manure mix');
  // Rows whose plants were all removed are not an unplanted area: they keep the word.
  assert.equal(display.area(rows({ name: 'Old custom name', occupiedPlantPositions: [] })), 'Unplanted');
});

test(
  'parseTargetKey reads back what targetKey writes, and refuses an unknown kind',
  { todo: 'red: the key is cut and cast where it is read, and a crop is called a plant (Stage 6)' },
  () => {
    for (const kind of ['family', 'crop', 'cultivar']) {
      const target = { kind, id: 'some-id' };
      assert.deepEqual(model.parseTargetKey(model.targetKey(target)), target);
    }
    assert.equal(model.targetKey({ kind: 'crop', id: 'leek' }), 'crop:leek');
    assert.equal(model.parseTargetKey('plant:leek'), null, 'the old word for a crop is no kind');
    assert.equal(model.parseTargetKey('weed:leek'), null);
    assert.equal(model.parseTargetKey('crop'), null);
    assert.equal(model.parseTargetKey('crop:'), null);
    assert.equal(model.parseTargetKey(''), null);
  },
);
