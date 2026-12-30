import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, broadcast, rows } from '../../support/fixtures/areas.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/support/modules/dressing-plan.ts', 'dressing-plan');
after(cleanupModules);

const category = (kind) => ({ id: kind, name: kind, version: 1, preparation_kind: kind });

const catalogue = {
  categories: ['compost', 'manure', 'pelleted_manure', 'fertilizer'].map(category),
  products: [],
  rates: [],
};

const crop = (id) => ({ ...snapshot, id, name: id });

const care = (crop_id, organic_feed_level, values = {}) => ({
  crop_id,
  cultivar_id: null,
  organic_feed_level,
  ...values,
});

const guidance = [
  care('cucumber', 'abundant'),
  care('celery', 'abundant'),
  care('lettuce', 'medium'),
  care('bean', 'low'),
  care('onion', 'medium', { base_manure_kg: 0, base_pellets_g: 0 }),
  care('stranger', null),
];

// An area a metre wide and as long as its surface asks, below the one before it.
function bedOf(...areas) {
  let yCm = 0;
  const placed = areas.map(({ crops, m2, ...values }, index) => {
    const lengthCm = m2 * 100;
    const [first, ...others] = crops.map(crop);
    const place = { id: `area-${index + 1}`, xCm: 0, yCm, widthCm: 100, lengthCm };
    yCm += lengthCm;
    const area = rows({ ...place, crop: first, ...values });
    if (!others.length) return area;
    const components = [first, ...others].map((each) => ({ id: each.id, crop: each, plantSpacingCm: 30 }));
    return { ...area, pattern: { kind: 'alternating', components, rowSpacingCm: 30 } };
  });
  return { id: 'bed', name: 'Bed', xCm: 100, yCm: 0, widthCm: 100, lengthCm: yCm, areaPlan: areaPlan(...placed) };
}

const scopeOf = (bed) => ({ bed, areas: model.numberedAreas(bed) });

const nothing = { spread: [], organicCover: [] };

const sources = (values = {}) => ({
  materials: model.amendmentMaterials(catalogue).filter(model.suggestsDose),
  rates: [],
  references: { plant_guidance: guidance },
  history: nothing,
  day: '2026-05-10',
  nameOf: ({ category: { name } }) => name,
  ...values,
});

const planOf = (bed, values, edits) => model.dressingPlan(scopeOf(bed), sources(values), edits);

const numbers = (group) => group.areas.map((area) => area.number);

const amounts = (group, key) =>
  group.options.find((option) => option.key === key).parts.map(({ material, grams }) => [material.key, grams]);

// Two demanding crops apart, a modest one and a medium one between them.
const fourAreas = () =>
  bedOf(
    { crops: ['cucumber'], m2: 2 },
    { crops: ['bean'], m2: 1.6 },
    { crops: ['lettuce'], m2: 6.5 },
    { crops: ['celery'], m2: 2 },
  );

test('areas that ask for the same are one group', () => {
  assert.deepEqual(planOf(fourAreas()).groups.map(numbers), [[1, 4], [2], [3]]);
});

test('a group offers the mix and every material alone, each with its amounts', () => {
  const [demanding, modest, medium] = planOf(fourAreas()).groups;
  assert.deepEqual(amounts(demanding, 'mix'), [
    ['compost', 8000],
    ['manure', 8000],
  ]);
  assert.deepEqual(amounts(demanding, 'compost'), [['compost', 16000]]);
  assert.deepEqual(amounts(demanding, 'pelleted_manure'), [['pelleted_manure', 1000]]);
  assert.deepEqual(amounts(medium, 'mix'), [
    ['compost', 8100],
    ['pelleted_manure', 490],
  ]);
  assert.deepEqual(amounts(modest, 'mix'), [['compost', 1600]]);
  assert.equal(modest.options.find((option) => option.key === 'manure').unsuitable, true);
});

test('the advice starts as the mix of every group, a line for each of its materials', () => {
  const { groups, lines, edited } = planOf(fourAreas());
  assert.ok(groups.every((group) => group.choice === 'mix' && group.status === 'advised'));
  assert.equal(edited, false);
  assert.deepEqual(
    lines.map(({ name, grams, areaIds }) => [name, grams, areaIds.length]),
    [
      ['compost', 8000, 2],
      ['manure', 8000, 2],
      ['compost', 1600, 1],
      ['compost', 8100, 1],
      ['pelleted_manure', 490, 1],
    ],
  );
  assert.equal(new Set(lines.map((line) => line.id)).size, lines.length);
});

test('a line of the advice is named by the first of its areas and by its material', () => {
  const bed = bedOf({ crops: ['cucumber'], m2: 2 }, { crops: ['bean'], m2: 1.6 }, { crops: ['celery'], m2: 2 });
  assert.deepEqual(
    planOf(bed).lines.map(({ id, areaIds }) => [id, areaIds]),
    [
      ['area-1:compost:category', ['area-1', 'area-3']],
      ['area-1:manure:category', ['area-1', 'area-3']],
      ['area-2:compost:category', ['area-2']],
    ],
  );
});

test('crops that share an area take the average dose', () => {
  const [mixed] = planOf(bedOf({ crops: ['cucumber', 'onion'], m2: 1 })).groups;
  assert.deepEqual(amounts(mixed, 'compost'), [['compost', 3300]]);
});

test('crops that share an area take no material that does not suit one of them', () => {
  const [mixed] = planOf(bedOf({ crops: ['cucumber', 'onion'], m2: 1 })).groups;
  assert.deepEqual(amounts(mixed, 'mix'), [['compost', 3300]]);
  assert.equal(mixed.options.find((option) => option.key === 'manure').unsuitable, true);
});

test('a crop the catalogue says nothing about gets no invented amount', () => {
  const { groups, lines } = planOf(bedOf({ crops: ['stranger'], m2: 1 }));
  assert.equal(groups[0].status, 'unknown');
  assert.deepEqual(
    groups[0].unknownCrops.map((each) => each.id),
    ['stranger'],
  );
  assert.deepEqual(lines, []);
  const [shared] = planOf(bedOf({ crops: ['stranger', 'bean'], m2: 1 })).groups;
  assert.equal(shared.status, 'advised');
  assert.equal(shared.unknownCrops.length, 1);
});

test('a green manure is not fed', () => {
  const area = broadcast({ purpose: 'green_manure' });
  const bed = { ...bedOf({ crops: ['bean'], m2: 1 }), areaPlan: areaPlan(area) };
  assert.deepEqual(planOf(bed).groups, []);
});

const spreadLine = (values = {}) => ({
  id: 'line',
  kind: 'compost',
  name: 'Compost',
  grams: 4000,
  fullDose: 4000,
  areas: [],
  ground: [{ xCm: 100, yCm: 0, widthCm: 100, lengthCm: 200 }],
  ...values,
});

const done = (completedDate, ...completedAmendments) => ({ status: 'completed', completedDate, completedAmendments });

const historyOf = (...activities) => ({ history: model.dressingHistory(activities, [], '2026-05-10') });

test('what was spread in the last twelve months is taken off by the ground it covers', () => {
  const bed = bedOf({ crops: ['cucumber'], m2: 2 }, { crops: ['cucumber'], m2: 2 });
  // Half a full dose on the first area only.
  const { groups } = planOf(bed, historyOf(done('2025-05-11', spreadLine())));
  assert.deepEqual(groups.map(numbers), [[1], [2]]);
  assert.deepEqual(amounts(groups[0], 'compost'), [['compost', 4000]]);
  assert.deepEqual(amounts(groups[0], 'pelleted_manure'), [['pelleted_manure', 250]]);
  assert.deepEqual(amounts(groups[1], 'compost'), [['compost', 8000]]);
  assert.equal(groups[0].past[0].counted, true);
});

test('what was spread a year ago or more is shown and not taken off', () => {
  const [group] = planOf(bedOf({ crops: ['cucumber'], m2: 2 }), historyOf(done('2025-05-10', spreadLine()))).groups;
  assert.deepEqual(amounts(group, 'compost'), [['compost', 8000]]);
  assert.deepEqual([group.past[0].counted, group.past[0].grams], [false, 4000]);
});

test('ground fed enough starts with nothing to spread, and says so', () => {
  const past = historyOf(done('2026-02-01', spreadLine({ grams: 8000 })));
  const { groups, lines } = planOf(bedOf({ crops: ['lettuce'], m2: 2 }), past);
  assert.deepEqual([groups[0].status, groups[0].choice], ['covered', 'none']);
  assert.deepEqual(lines, []);
});

// The advice for a square metre of lettuce recorded under a layer of the given material.
function underMulch(material, edits) {
  const bed = bedOf({ crops: ['lettuce'], m2: 1 });
  const mulch = [{ id: 'layer', material: { ...straw, ...material } }];
  const scene = { beds: [{ ...bed, areaPlan: areaPlan({ ...bed.areaPlan.areas[0], mulch }) }] };
  const record = { id: 'record', date: '2026-04-01', order: 1, scene };
  return planOf(bed, { history: model.dressingHistory([], [record], '2026-05-10') }, edits);
}

test('ground under a mulch that feeds it starts with nothing to spread', () => {
  assert.equal(underMulch({ name: 'Humus maturo', role: 'compost' }).groups[0].status, 'mulched');
  assert.equal(underMulch({ name: 'Sfalcio', role: 'green_manure_cuttings' }).groups[0].choice, 'none');
  assert.equal(underMulch({ name: 'Compost' }).groups[0].status, 'advised', 'known by its role, not its name');
});

test('a material chosen for ground under a mulch that feeds it still has its amounts', () => {
  assert.equal(underMulch({ role: 'compost' }, { choices: { 'area-1': 'compost' } }).lines[0].grams, 2500);
});

test('a choice stays with its areas, and one that no longer suits them gives way to the mix', () => {
  const bed = bedOf({ crops: ['cucumber'], m2: 1 }, { crops: ['bean'], m2: 1 });
  const edits = { choices: { 'area-1': 'manure', 'area-2': 'manure' } };
  const { groups, lines } = planOf(bed, {}, edits);
  assert.deepEqual(
    groups.map((group) => group.choice),
    ['manure', 'mix'],
  );
  assert.deepEqual(
    lines.map((line) => line.name),
    ['manure', 'compost'],
  );
  assert.deepEqual(planOf(bed, {}, { choices: { 'area-1': 'none' } }).lines.length, 1);
});

const byHand = { id: 'mine', kind: 'soil_amendment', name: 'Biochar', grams: 500, areaIds: [] };

// The advice for a demanding and a modest crop, and the same with a gram more on every line and a line added by hand.
function changedByHand() {
  const bed = bedOf({ crops: ['cucumber'], m2: 1 }, { crops: ['bean'], m2: 1 });
  const first = planOf(bed);
  const changed = first.lines.map((line) => ({ ...line, grams: line.grams + 1 }));
  return { bed, first, changed, plan: planOf(bed, {}, { lines: [...changed, byHand] }) };
}

test('lines changed by hand stay', () => {
  const { changed, plan } = changedByHand();
  assert.equal(plan.edited, true);
  assert.deepEqual(plan.lines, [...changed, byHand]);
});

test('a new choice replaces the lines of its group alone', () => {
  const { plan } = changedByHand();
  const chosen = model.chooseDressing(plan, plan.groups[0], 'pelleted_manure', sources().nameOf);
  assert.deepEqual(
    chosen.lines.map(({ name, grams }) => [name, grams]),
    [
      ['compost', 1001],
      ['Biochar', 500],
      ['pelleted_manure', 250],
    ],
  );
});

test('the lines of an area the bed has lost go', () => {
  const { bed, first } = changedByHand();
  const lost = planOf(bed, {}, { lines: [{ ...byHand, areaIds: ['gone'] }] });
  assert.deepEqual([lost.edited, lost.lines], [false, first.lines]);
});

test('the material a crop’s care names is the whole suggestion', () => {
  const plant_guidance = [care('cucumber', 'abundant', { preparation_category_id: 'manure' })];
  const [group] = planOf(bedOf({ crops: ['cucumber'], m2: 1 }), { references: { plant_guidance } }).groups;
  assert.deepEqual(amounts(group, 'mix'), [['manure', 4000]]);
});

test('a preparation covers the areas it makes or changes, with the numbers of their bed', () => {
  const bed = bedOf({ crops: ['bean'], m2: 1 }, { crops: ['cucumber'], m2: 1 });
  const change = { bed: 'bed', area: 'area-2', facet: 'prepare-area', before: null, after: {} };
  const scope = (activity) => model.preparationAmendmentScope({ beds: [bed] }, { bedId: 'bed', ...activity });
  assert.deepEqual(
    scope({ type: 'layout', changes: [change] }).areas.map(({ number }) => number),
    [2],
  );
  assert.equal(scope({ type: 'planting', changes: [change] }), undefined);
  assert.equal(scope({ type: 'layout', changes: [{ ...change, facet: 'mulch' }] }), undefined);
  const whole = { type: 'layout', changes: [{ bed: 'bed', area: null, facet: 'bed', before: null, after: {} }] };
  assert.equal(scope(whole).areas.length, 2);
});
