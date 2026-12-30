/*
 * A completed planting divided into turns: which plantings can be divided, the plants of each
 * turn, the first turn as the plan proposes it, the draft whose area is then planted in turns,
 * and the work the planting keeps.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/unit/activities/split-planting-modules.ts', 'split-planting');
after(cleanupModules);

const lettuce = { ...snapshot, id: 'lettuce', name: 'Lettuce' };
const scope = { bedId: bed.id, areaId: 'area-a' };

// Twelve lettuces in two rows of six along a bed of 100 by 200 cm.
const area = (values = {}) =>
  patternArea('single', { pattern: { kind: 'single', crop: lettuce, plantSpacingCm: 30 }, ...values });

const garden = (...areas) => ({
  id: 'garden',
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [{ ...bed, areaPlan: patternPlan(...areas) }],
});

const draft = garden(area());
const recorded = garden(area());

// A planting of the area that is done, as the review of a draft has it.
const planting = (values = {}) => ({
  id: 'activity-a',
  title: 'Planting',
  date: '2027-03-06',
  status: 'completed',
  sourceVersion: 4,
  type: 'planting',
  ...scope,
  ...values,
});

const positions = model.wholePlanting(planting(), draft, recorded).points.map(({ positionId }) => positionId);

const change = (values) => ({ bed: bed.id, area: 'area-a', before: null, after: null, ...values });

// How many plants the area of the planting has in a garden: none when it cannot be laid out.
const plants = (document) => model.transplantArea(document, scope)?.points.length ?? 0;

test('a planting done of an area of one crop, all in the ground, can be divided', () => {
  const whole = model.wholePlanting(planting(), draft, recorded);
  assert.equal(whole.area.id, 'area-a');
  assert.equal(whole.points.length, 12);
});

test('a transplant done of every plant, with bought seedlings, can be divided', () => {
  const transplant = planting({ type: 'transplant', completedTransplantPositions: positions });
  assert.equal(model.wholePlanting(transplant, draft, recorded).points.length, 12);
  assert.ok(model.wholePlanting({ ...transplant, completedTransplantSeedbedCount: 0 }, draft, recorded));
});

for (const status of ['planned', 'cancelled'])
  test(`a ${status} planting cannot be divided`, () => {
    assert.equal(model.wholePlanting(planting({ status }), draft, recorded), undefined);
  });

for (const type of ['mulch', 'care', 'harvest', 'layout', 'seedbed_sowing', 'other'])
  test(`work of the ${type} type cannot be divided`, () => {
    assert.equal(model.wholePlanting(planting({ type }), draft, recorded), undefined);
  });

test('a planting that clears its area cannot be divided', () => {
  const clearing = planting({ changes: [change({ facet: 'crop', before: {} })] });
  assert.equal(model.wholePlanting(clearing, draft, recorded), undefined);
});

test('a planting that takes plants out cannot be divided', () => {
  const removal = planting({ changes: [change({ facet: 'plant-removal', positions: positions.slice(0, 2) })] });
  assert.equal(model.wholePlanting(removal, draft, recorded), undefined);
});

test('a transplant with seedlings from the seedbed cannot be divided', () => {
  const sown = planting({
    type: 'transplant',
    completedTransplantPositions: positions,
    completedTransplantSeedbedCount: 1,
  });
  assert.equal(model.wholePlanting(sown, draft, recorded), undefined);
});

test('a transplant of a part of the plants cannot be divided', () => {
  const part = planting({ type: 'transplant', completedTransplantPositions: positions.slice(0, 11) });
  assert.equal(model.wholePlanting(part, draft, recorded), undefined);
});

for (const kind of ['alternating', 'in-row'])
  test(`an area of several crops, ${kind}, cannot be divided`, () => {
    const mixed = garden(patternArea(kind));
    assert.ok(plants(mixed) > 1);
    assert.equal(model.wholePlanting(planting(), mixed, mixed), undefined);
  });

test('a planting of a whole bed, or of an area the draft does not have, cannot be divided', () => {
  assert.equal(model.wholePlanting(planting({ areaId: undefined }), draft, recorded), undefined);
  assert.equal(model.wholePlanting(planting({ areaId: 'area-b' }), draft, recorded), undefined);
  assert.equal(model.wholePlanting(planting({ bedId: 'bed-b' }), draft, recorded), undefined);
});

for (const [what, values] of [
  ['shorter', { lengthCm: 170 }],
  ['with one row fewer', { rowCount: 1 }],
  ['with its plants further apart', { pattern: { kind: 'single', crop: lettuce, plantSpacingCm: 35 } }],
])
  test(`an area the draft lays out ${what} than it stands in the garden cannot be divided`, () => {
    const changed = garden(area(values));
    assert.ok(plants(changed) > 1);
    assert.equal(model.wholePlanting(planting(), changed, recorded), undefined);
  });

test('an area of another crop in the garden cannot be divided', () => {
  const basil = { kind: 'single', crop: { ...snapshot, id: 'basil', name: 'Basil' }, plantSpacingCm: 30 };
  assert.equal(model.wholePlanting(planting(), draft, garden(area({ pattern: basil }))), undefined);
});

test('an area the garden does not have cannot be divided', () => {
  assert.equal(model.wholePlanting(planting(), draft, garden()), undefined);
});

test('an area with a plant missing in the garden cannot be divided', () => {
  const missing = garden(area({ occupiedPlantPositions: positions.slice(1) }));
  assert.equal(model.wholePlanting(planting(), draft, missing), undefined);
});

test('an area that moved in its bed can still be divided', () => {
  const moved = garden(area({ xCm: 0, yCm: 0 }));
  const wider = { ...moved, beds: [{ ...bed, widthCm: 200, areaPlan: patternPlan(area({ xCm: 100 })) }] };
  assert.equal(model.wholePlanting(planting(), wider, moved).points.length, 12);
});

test('an area of two plants can be divided, one of a single plant cannot', () => {
  const two = garden(area({ lengthCm: 60, rowCount: 1 }));
  assert.equal(model.wholePlanting(planting(), two, two).points.length, 2);
  const one = garden(area({ lengthCm: 40, rowCount: 1 }));
  assert.equal(plants(one), 1);
  assert.equal(model.wholePlanting(planting(), one, one), undefined);
});

test('a sown area cannot be divided', () => {
  const sown = garden({
    ...area(),
    kind: 'broadcast',
    sowing: { kind: 'crop', crop: lettuce },
    density: { amount: 2, unit: 'g_per_m2' },
  });
  assert.equal(model.wholePlanting(planting(), sown, sown), undefined);
});

const whole = model.wholePlanting(planting(), draft, recorded);
const yOf = new Map(whole.points.map(({ positionId, yCm }) => [positionId, yCm]));
const xOf = new Map(whole.points.map(({ positionId, xCm }) => [positionId, xCm]));

test('the plants are divided into equal turns', () => {
  const turns = model.dividedTurns(whole, { turns: 3 });
  assert.deepEqual(
    turns.map((turn) => turn.length),
    [4, 4, 4],
  );
});

test('every plant is in one turn alone', () => {
  const turns = model.dividedTurns(whole, { turns: 5 });
  assert.deepEqual(turns.flat().toSorted(), positions.toSorted());
});

test('the first turns take one more plant when the plants do not divide', () => {
  const turns = model.dividedTurns(whole, { turns: 5 });
  assert.deepEqual(
    turns.map((turn) => turn.length),
    [3, 3, 2, 2, 2],
  );
});

test('there are never more turns than plants', () => {
  const two = garden(area({ lengthCm: 60, rowCount: 1 }));
  const turns = model.dividedTurns(model.wholePlanting(planting(), two, two), { turns: 3 });
  assert.deepEqual(
    turns.map((turn) => turn.length),
    [1, 1],
  );
});

test('the turns follow each other along the longer side of the area', () => {
  const ends = model.dividedTurns(whole, { turns: 3 }).map((turn) => {
    const along = turn.map((position) => yOf.get(position));
    return [Math.min(...along), Math.max(...along)];
  });
  assert.ok(ends[0][1] < ends[1][0] && ends[1][1] < ends[2][0], JSON.stringify(ends));
});

test('turned, the turns follow each other along the shorter side', () => {
  const turns = model.dividedTurns(whole, { turns: 2, turned: true });
  const across = turns.map((turn) => new Set(turn.map((position) => xOf.get(position))));
  assert.deepEqual(
    across.map((row) => row.size),
    [1, 1],
  );
  assert.ok(Math.max(...across[0]) < Math.min(...across[1]));
});

test('the turns are those asked for, whatever the area had', () => {
  const inTwo = { ...whole, area: { ...whole.area, succession: { turns: 2, turned: true } } };
  assert.deepEqual(model.dividedTurns(inTwo, { turns: 3 }), model.dividedTurns(whole, { turns: 3 }));
});

test('the first turn is proposed as a transplant of the crop into its area, the first of those asked', () => {
  const line = { crop: lettuce, planned: 12, sources: [{ ...scope, count: 12 }] };
  assert.deepEqual(model.firstTurnProposal(scope, line, 3), {
    type: 'transplant',
    ...scope,
    transplantCropKey: 'lettuce',
    seedbedLines: [line],
    turn: { number: 1, of: 3 },
  });
});

test('the first turn of a cultivar names the crop with its cultivar', () => {
  const romaine = { ...lettuce, cultivarId: 'romaine', cultivarName: 'Romaine' };
  const line = { crop: romaine, planned: 12, sources: [] };
  assert.equal(model.firstTurnProposal(scope, line, 2).transplantCropKey, 'lettuce:romaine');
});

const other = patternArea('single', { id: 'area-b', xCm: 100 });
const wide = { ...bed, widthCm: 200 };
const second = { ...wide, id: 'bed-b', name: 'Second bed', xCm: 300 };

const document = {
  ...garden(),
  beds: [
    { ...wide, areaPlan: patternPlan(area(), other) },
    { ...second, areaPlan: patternPlan(area()) },
  ],
  seedbed: { links: [], manual: [] },
};

const areaOf = ({ beds }, bedId, areaId) =>
  beds.find(({ id }) => id === bedId).areaPlan.areas.find(({ id }) => id === areaId);

test('the area of the planting is planted in the turns asked for', () => {
  const inTurns = model.withAreaTurns(document, scope, { turns: 3, intervalDays: 14 });
  assert.deepEqual(areaOf(inTurns, bed.id, 'area-a').succession, { turns: 3, intervalDays: 14 });
});

test('the other areas, and the area of the same id in another bed, stay as they are', () => {
  const inTurns = model.withAreaTurns(document, scope, { turns: 3 });
  assert.equal(areaOf(inTurns, bed.id, 'area-b'), areaOf(document, bed.id, 'area-b'));
  assert.equal(inTurns.beds[1], document.beds[1]);
});

test('the crop of the area is transplanted', () => {
  const inTurns = model.withAreaTurns(document, scope, { turns: 3 });
  assert.deepEqual(inTurns.seedbed.links, [{ ...scope, cropKey: 'lettuce', transplantOnly: true }]);
});

test('a crop that was transplanted already is not linked a second time', () => {
  const links = [{ ...scope, cropKey: 'lettuce', transplantOnly: true, sowingManagedInPlanner: true }];
  const linked = { ...document, seedbed: { links, manual: [] } };
  assert.deepEqual(model.withAreaTurns(linked, scope, { turns: 3 }).seedbed.links, links);
});

test('turns asked again replace those the area had', () => {
  const once = model.withAreaTurns(document, scope, { turns: 3, turned: true });
  const again = model.withAreaTurns(once, scope, { turns: 2 });
  assert.deepEqual(areaOf(again, bed.id, 'area-a').succession, { turns: 2 });
  assert.equal(again.seedbed.links.length, 1);
});

test('the document asked about is not changed', () => {
  const before = structuredClone(document);
  model.withAreaTurns(document, scope, { turns: 3 });
  assert.deepEqual(document, before);
});

const written = (key, values = {}) => ({ id: `auto:${key}`, text: key, done: false, ...values });
const turnLine = { key: 'turn', text: 'Turn 1 of 3: plant 4 plants of Lettuce' };
const firstTurn = { id: 'auto:turn', text: turnLine.text, done: false };

test('the line of the first turn stands in place of the lines that planted the whole area', () => {
  const items = [written('planting:area-a:0'), written('planting:area-a:1')];
  assert.deepEqual(model.firstTurnWork(items, turnLine), [firstTurn]);
});

test('the line of a transplant done whole, and of a turn, gives way too', () => {
  assert.deepEqual(model.firstTurnWork([written('transplant')], turnLine), [firstTurn]);
  assert.deepEqual(model.firstTurnWork([written('turn', { text: 'Turn 1 of 2', done: true })], turnLine), [firstTurn]);
});

test('a planting line a person reworded gives way too', () => {
  const reworded = { id: 'edited:planting:area-a:0', text: 'Plant them all', done: true };
  assert.deepEqual(model.firstTurnWork([reworded], turnLine), [firstTurn]);
});

test('the other lines stay after it as they are: of a person, of the planting hole, of other work', () => {
  const mine = { id: '0b9a4c1e-5d1c-4f0e-9a43-6a1d3c2b7e10', text: 'Water well', done: true };
  const hole = written('planting-hole', { done: true });
  const mulch = written('mulch:area-a');
  const items = [written('planting:area-a:0'), mine, hole, mulch];
  assert.deepEqual(model.firstTurnWork(items, turnLine), [firstTurn, mine, hole, mulch]);
});

test('a planting with no work has the line of its first turn alone', () => {
  assert.deepEqual(model.firstTurnWork([], turnLine), [firstTurn]);
});
