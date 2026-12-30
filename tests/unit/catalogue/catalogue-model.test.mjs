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
const crop = (id) => ({ kind: 'crop', id });

test('inherits each missing spacing independently', () => {
  const spacing = (crop) => {
    const family = families.find((item) => item.id === crop.familyId);
    const { plantSpacingCm, rowSpacingCm } = model.effectiveCrop(crop, undefined, family);
    return { plantSpacingCm, rowSpacingCm };
  };
  assert.deepEqual(spacing(a), { plantSpacingCm: 30, rowSpacingCm: 50 });
  assert.deepEqual(spacing(b), { plantSpacingCm: 35, rowSpacingCm: 60 });
  assert.equal(spacing({ ...a, familyId: 'missing' }).plantSpacingCm, null);
});

test('companion advice is symmetric, specific type rules override family rules and unknown remains unknown', () => {
  const rules = [rule(family('a'), family('b'), 'caution'), rule(crop(a.id), family('b'), 'companion')];
  assert.equal(model.companionAdvice(a, b, rules).relationship, 'companion');
  assert.equal(model.companionAdvice(b, a, rules).relationship, 'companion');
  rules.push(rule(crop(a.id), crop(b.id), 'caution'));
  assert.equal(model.companionAdvice(a, b, rules).relationship, 'caution');
  assert.equal(model.companionAdvice(a, b, []).relationship, 'unknown');
});

test('conflicting guidance at equal specificity produces a warning without prohibiting a plan', () => {
  const rules = [rule(crop(a.id), family('b'), 'companion'), rule(family('a'), crop(b.id), 'caution')];
  const advice = model.companionAdvice(a, b, rules);
  assert.equal(advice.relationship, 'caution');
  assert.equal(advice.rules.length, 2);
  assert.deepEqual(model.orderedTargets(family('a'), crop(b.id)), [crop(b.id), family('a')]);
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
    rule(crop(a.id), crop(b.id), 'caution'),
    rule({ kind: 'cultivar', id: 'variety' }, family('b'), 'companion'),
  ];
  assert.equal(model.companionAdvice({ ...a, cultivarId: 'variety' }, b, rules).relationship, 'companion');
  assert.equal(model.companionAdvice(b, { ...a, cultivarId: 'variety' }, rules).relationship, 'companion');
  assert.equal(model.companionAdvice({ ...a, cultivarId: 'other' }, b, rules).relationship, 'caution');
  assert.equal(model.companionAdvice(a, b, rules).relationship, 'caution');
});

test('an area is named after its crop, with the cultivar after it', () => {
  const display = catalogueText(emptyTranslations, 'en');
  const crop = { ...rows().pattern.crop, cultivarId: 'v', cultivarName: 'San Marzano', cultivarVersion: 1 };
  assert.equal(display.area(rows({ crop })), 'Type A · San Marzano');
  assert.equal(display.area(broadcast({ sowing: { kind: 'crop', crop } })), 'Type A · San Marzano');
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

test('parseCompanionTargetKey reads back what companionTargetKey writes, and refuses an unknown kind', () => {
  for (const kind of ['family', 'crop', 'cultivar']) {
    const target = { kind, id: 'some-id' };
    assert.deepEqual(model.parseCompanionTargetKey(model.companionTargetKey(target)), target);
  }
  assert.equal(model.parseCompanionTargetKey('weed:leek'), null);
  assert.equal(model.parseCompanionTargetKey('crop'), null);
  assert.equal(model.parseCompanionTargetKey('crop:'), null);
  assert.equal(model.parseCompanionTargetKey(':leek'), null);
  assert.equal(model.parseCompanionTargetKey(''), null);
});

test('a crop is keyed as the database keys it, so the sides of a rule are sent in its order', () => {
  // companion_rules.first_key and second_key are written with these words, and the table
  // refuses a pair whose first key sorts after its second. Another word for a kind could sort
  // elsewhere and turn pairs around.
  assert.equal(model.companionTargetKey({ kind: 'crop', id: 'leek' }), 'crop:leek');
  assert.equal(model.companionTargetKey({ kind: 'family', id: 'alliums' }), 'family:alliums');
  assert.equal(model.companionTargetKey({ kind: 'cultivar', id: 'early' }), 'cultivar:early');
  assert.deepEqual(model.orderedTargets(crop('leek'), family('alliums')), [crop('leek'), family('alliums')]);
  assert.deepEqual(model.orderedTargets({ kind: 'cultivar', id: 'early' }, crop('leek')), [
    crop('leek'),
    { kind: 'cultivar', id: 'early' },
  ]);
});
