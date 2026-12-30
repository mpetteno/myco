import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { area, bed, codes, crop, cropSnapshot, input, plan } from '../../support/fixtures/advice.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { suggest } = await loadModule('tests/unit/advice/suggestion-modules.ts', 'suggestions');
const { bedRelatives, distanceCm } = await loadModule('tests/unit/layout/planting-modules.ts', 'planting');
after(cleanupModules);

const longBed = bed({ widthCm: 1000 });
const at = (xCm, planted, values = {}) => area({ id: `at-${xCm}`, xCm, crop: planted, ...values });
const pepper = cropSnapshot('pepper', 'nightshades');
const eggplant = cropSnapshot('eggplant', 'nightshades');
const bean = cropSnapshot('bean', 'legumes');

const pairRule = (first, second, relationship) => ({
  id: 'rule',
  version: 1,
  first: { kind: 'crop', id: first },
  second: { kind: 'crop', id: second },
  relationship,
  notes: '',
});

const named = (areas, rules = []) =>
  bedRelatives(plan(...areas), longBed, { rules }).map(({ family, crops }) => [
    family.familyId,
    crops.map((item) => item.id),
  ]);

test('the distance between two rectangles is the shortest way from edge to edge', () => {
  const square = { xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 };
  assert.equal(distanceCm(square, { ...square, xCm: 50 }), 0, 'overlapping');
  assert.equal(distanceCm(square, { ...square, xCm: 100 }), 0, 'touching');
  assert.equal(distanceCm(square, { ...square, yCm: 130 }), 30);
  assert.equal(distanceCm({ ...square, xCm: 130, yCm: 140 }, square), 50, 'across the corner');
});

test('different crops of one family within two metres are named by family; farther apart they are not', () => {
  assert.deepEqual(named([at(0, pepper), at(300, eggplant)]), [['nightshades', ['pepper', 'eggplant']]]);
  assert.deepEqual(named([at(0, pepper), at(305, eggplant)]), []);
  assert.deepEqual(named([at(0, pepper), at(100, bean)]), []);
  // Only the crops with a relative near are named.
  const potato = cropSnapshot('potato', 'nightshades');
  assert.deepEqual(named([at(0, pepper), at(100, eggplant), at(800, potato)]), [
    ['nightshades', ['pepper', 'eggplant']],
  ]);
});

test('two areas of one crop are no relatives, whatever their cultivars, nor are crops of no family', () => {
  const cultivar = (id) => ({ ...pepper, cultivarId: id, cultivarName: id, cultivarVersion: 1 });
  assert.deepEqual(named([at(0, cultivar('red')), at(100, cultivar('sweet'))]), []);
  assert.deepEqual(named([at(0, cultivar('red')), at(100, eggplant), at(200, cultivar('sweet'))]), [
    ['nightshades', ['pepper', 'eggplant']],
  ]);
  assert.deepEqual(named([at(0, cropSnapshot('one', '')), at(100, cropSnapshot('two', ''))]), []);
});

test('relatives the catalogue calls good companions are left out; a caution keeps them', () => {
  const areas = [at(0, pepper), at(100, eggplant)];
  assert.deepEqual(named(areas, [pairRule('eggplant', 'pepper', 'companion')]), []);
  assert.deepEqual(named(areas, [pairRule('eggplant', 'pepper', 'caution')]), [
    ['nightshades', ['pepper', 'eggplant']],
  ]);
});

test('crops mixed in one area are measured from their own ground', () => {
  const entry = (planted) => ({ id: planted.id, crop: planted, plantSpacingCm: 20 });
  const mixed = area({
    id: 'mixed',
    pattern: { kind: 'alternating', components: [entry(pepper), entry(eggplant)] },
  });
  assert.deepEqual(named([mixed]), [['nightshades', ['pepper', 'eggplant']]]);
});

test('a neighbour sown broadcast counts as a relative', () => {
  const sown = at(200, eggplant, {
    kind: 'broadcast',
    density: 10,
    densityUnit: 'g_m2',
    sowing: { kind: 'crop', crop: eggplant },
  });
  assert.deepEqual(named([at(0, pepper), sown]), [['nightshades', ['pepper', 'eggplant']]]);
});

test("the crops of a green manure are nobody's relatives, among themselves or to a crop beside it", () => {
  const sown = (xCm, planted) =>
    at(xCm, planted, {
      purpose: 'green_manure',
      kind: 'broadcast',
      density: 10,
      densityUnit: 'g_m2',
      sowing: { kind: 'crop', crop: planted },
    });
  assert.deepEqual(named([sown(0, pepper), sown(100, eggplant)]), []);
  assert.deepEqual(named([at(0, pepper), sown(100, eggplant)]), []);
});

// What is suggested for an area of beans, an eggplant and a squash, with a pepper in the draft
// that starts `xCm` along the bed: at 300 it is within two metres of the area.
function suggestedBeside(xCm) {
  const catalogue = {
    ...input().catalogue,
    families: ['nightshades', 'gourds'].map((id) => crop(id)),
    crops: [crop('eggplant', 'nightshades'), crop('squash', 'gourds')],
  };
  // The bed stands away from the garden's corner, where distances would differ if the axes were mixed.
  const placed = { ...longBed, xCm: 700, yCm: 300 };
  return suggest(input({ bed: placed, plan: plan(area({ crop: bean }), at(xCm, pepper)), catalogue, references: null }))
    .candidates;
}

test('a suggested crop is cautioned about relatives in the draft around the area', () => {
  const eggplant = suggestedBeside(300).find(({ id }) => id === 'eggplant');
  const [reason] = eggplant.reasons.filter(({ code }) => code === 'suggestions.familyNear');
  assert.equal(reason.caution, true);
  assert.deepEqual(
    reason.crops.map((item) => item.id),
    ['pepper'],
  );
  const far = suggestedBeside(305);
  assert.ok(far.every((candidate) => !codes(candidate).includes('suggestions.familyNear')));
});

test('a suggested crop cautioned about relatives drops below the others', () => {
  assert.deepEqual(
    suggestedBeside(300).map((candidate) => candidate.id),
    ['squash', 'eggplant'],
  );
});

test('a caution about relatives leaves the crop to be chosen', () => {
  const eggplant = suggestedBeside(300).find(({ id }) => id === 'eggplant');
  assert.ok(eggplant.action, 'a caution never takes the choice away');
});
