/*
 * The instructions of an activity: the lines written from the plan for each kind of work, and how
 * a draft writes them again without touching what a person changed or removed.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/support/modules/work-instructions.ts', 'work-instructions');
const { greenManureCutWork } = await loadModule('src/domain/activities/greenManurePlan.ts', 'work-green-manure');
after(cleanupModules);

const italian = model.createI18n('it-IT');

const item = (id, text = id) => ({ id, text, done: false });

const hole = (text) => ({ key: 'planting-hole', text });

const written = (...keys) => model.writtenItems(keys.map((key) => ({ key, text: `Now: ${key}` })));

const gardenOf = (...beds) => ({
  id: 'garden',
  name: 'Garden',
  version: 1,
  dimensions: { widthCm: 900, lengthCm: 900 },
  beds,
});

const plantingTexts = (areaPlanOfBed) =>
  model
    .generateActivityWork(
      gardenOf({ ...bed, name: 'Proda 1', areaPlan: areaPlanOfBed }),
      { bedId: '', activity: 'planting' },
      italian,
    )
    .workItems.map(({ text }) => text.replaceAll('\u00a0', ' '));

test('a line the plan wrote follows it: written again in its words, gone once it is no longer written', () => {
  const [bedLine, areaLine] = written('bed', 'area');
  const saved = [{ ...bedLine, text: 'Before', done: true }, areaLine, item('mine')];

  assert.deepEqual(model.currentWork({ workItems: saved }, written('bed')), [written('bed')[0], item('mine')]);
});

test('a line a person changed keeps their words, written again or no longer written', () => {
  const [bedLine, areaLine] = written('bed', 'area');
  const changed = model.changedWork({ workItems: [bedLine, areaLine, item('mine')] }, [
    bedLine,
    { ...areaLine, text: 'My words' },
    item('mine'),
  ]);
  assert.deepEqual(
    changed.workItems.map(({ id, text }) => [model.workItemKey(id), text]),
    [
      ['bed', 'Now: bed'],
      ['area', 'My words'],
      ['mine', 'mine'],
    ],
  );
  const after = model.currentWork(changed, written('bed', 'area'));
  assert.deepEqual(
    after.map(({ text }) => text),
    ['Now: bed', 'My words', 'mine'],
  );
  assert.deepEqual(
    model.currentWork(changed, []).map(({ text }) => text),
    ['My words', 'mine'],
  );
});

test('a ticked line keeps its tick while its words are the same', () => {
  const [line] = written('bed');
  assert.deepEqual(model.currentWork({ workItems: [{ ...line, done: true }] }, [line]), [{ ...line, done: true }]);
  const { workItems, removedWork } = model.changedWork({ workItems: [line] }, [{ ...line, done: true }]);
  assert.deepEqual(workItems, [{ ...line, done: true }]);
  assert.equal(removedWork, undefined);
});

test('a removed line does not come back, even after its words were changed first', () => {
  const [bedLine, areaLine] = written('bed', 'area');
  const edited = model.changedWork({ workItems: [bedLine, areaLine] }, [{ ...bedLine, text: 'Mine' }, areaLine]);
  const removed = model.changedWork(edited, [areaLine]);
  assert.deepEqual(removed.removedWork, ['bed']);
  assert.deepEqual(model.currentWork(removed, written('bed', 'area')), [areaLine]);
  const none = model.changedWork(removed, []);
  assert.deepEqual(none.removedWork, ['bed', 'area']);
  assert.deepEqual(model.currentWork(none, written('bed', 'area')), []);
});

test('a new line stands after the one it follows in the plan', () => {
  const keys = (work) => work.map(({ id }) => model.workItemKey(id));
  const [first, second, third] = written('one', 'two', 'three');
  assert.deepEqual(keys(model.currentWork({ workItems: [first, third, item('mine')] }, [first, second, third])), [
    'one',
    'two',
    'three',
    'mine',
  ]);
  assert.deepEqual(keys(model.currentWork({ workItems: [item('mine'), second] }, [first, second])), [
    'one',
    'mine',
    'two',
  ]);
});

test('the name of a line gives back the step it is of', () => {
  assert.equal(model.lineStep(model.lineKey('planting', 'area-a', 0)), 'planting');
  assert.equal(model.lineStep(model.lineKey('mulch', null)), 'mulch');
  assert.equal(model.lineStep(model.numberedLineKey('composter', 2)), 'composter');
  assert.equal(model.lineStep(model.TURN_STEP), 'turn');
  // The spellings saved rows have.
  assert.equal(model.lineKey('planting', 'area-a', 0), 'planting:area-a:0');
  assert.equal(model.numberedLineKey('composter', 2), 'composter:2');
});

test('the lines of a green manure cut are lines of the plan: written again in other words, kept once a person changed them', () => {
  const now = greenManureCutWork('spring', italian.t).workItems;
  assert.deepEqual(
    now.map(({ id }) => id),
    ['auto:green-manure-cut:0', 'auto:green-manure-cut:1'],
  );
  const [first, second] = now;
  const old = { ...first, text: 'Words of before' };
  assert.deepEqual(model.currentWork({ workItems: [old, second] }, now), now);
  const kept = model.changedWork({ workItems: now }, [{ ...first, text: 'Mine' }, second]);
  assert.deepEqual(
    model.currentWork(kept, now).map(({ text }) => text),
    ['Mine', second.text],
  );
});

test('a list that is all a person’s, with no line known as taken away, is left as it is', () => {
  const saved = [item('0b9a', 'Dig')];
  assert.deepEqual(model.currentWork({ workItems: saved }, written('bed')), saved);
  assert.deepEqual(model.currentWork({ workItems: [] }, written('bed')), written('bed'));
});

test('a planting says its rows, the distances and the edge, as the plan draws them', () => {
  assert.deepEqual(plantingTexts(areaPlan(rows())), [
    'Pianta 12 piante di Type A in Proda 1 · Area 1. In 2 file a 70 cm l’una dall’altra, una pianta ogni 30–35 cm, a 15 cm dal bordo dell’area.',
  ]);
  const oneRow = rows({ widthCm: 40, rowCount: 1, plantSpacingCm: 160 });
  assert.deepEqual(plantingTexts(areaPlan(oneRow)), [
    'Pianta 2 piante di Type A in Proda 1 · Area 1. In una fila, una pianta ogni 170 cm, con le file a 20 cm e le piante a 15 cm dal bordo dell’area.',
  ]);
  const onePlant = rows({ widthCm: 40, lengthCm: 40, rowCount: 1, plantSpacingCm: 60 });
  assert.deepEqual(plantingTexts(areaPlan(onePlant)), [
    'Pianta 1 pianta di Type A in Proda 1 · Area 1. A 20 cm dal bordo dell’area.',
  ]);
  const offCentre = rows({ widthCm: 40, lengthCm: 60, rowCount: 1, plantSpacingCm: 90 });
  assert.deepEqual(plantingTexts(areaPlan(offCentre)), [
    'Pianta 1 pianta di Type A in Proda 1 · Area 1. A 20 cm e 30 cm dai lati più vicini dell’area.',
  ]);
});

test('a crop of a mixed area says its place in the pattern', () => {
  const [first, second] = plantingTexts(patternPlan(patternArea('alternating', { rowCount: 4, rowSpacingCm: 20 })));
  assert.match(first, /In 2 file a 45 cm l’una dall’altra.*File della coltura A nello schema\.$/);
  assert.match(second, /File della coltura B nello schema\.$/);
  const [inRow] = plantingTexts(patternPlan(patternArea('in-row')));
  assert.match(inRow, /Coltura A di ogni fila, ripetuta\.$/);
});

test('a living mulch is grown, not laid', () => {
  const living = { ...straw, id: 'living:crop:basil', name: 'Basil', categoryCode: 'living' };
  const garden = gardenOf({
    ...bed,
    name: 'Proda 1',
    areaPlan: areaPlan(rows({ mulch: [{ id: 'a', material: living }] })),
  });
  const { workItems } = model.generateActivityWork(garden, { bedId: '', activity: 'mulch' }, italian);
  assert.match(workItems[0].text, /^Semina o pianta la pacciamatura viva in Proda 1 · Area 1: Basil, su 2/);
});

const change = (facet, bedId, area, before, after) => ({ facet, bed: bedId, area, before, after });

const third = (id, xCm) => rows({ id, xCm, widthCm: 30 });

const layoutTexts = (changes, garden, base = gardenOf()) =>
  model
    .proposalWork({ type: 'layout', bedId: '', changes }, { garden, base }, italian)
    .map(({ text }) => text.replaceAll('\u00a0', ' '));

test('a new bed is one line with its size and its areas, whatever they are', () => {
  const plan = areaPlan(third('a', 0), third('b', 30), third('c', 60));
  const beds = [
    { ...bed, id: 'one', name: 'Proda 1', areaPlan: plan },
    { ...bed, id: 'two', name: 'Proda 2', areaPlan: areaPlan(rows()) },
  ];
  const changes = beds.flatMap((each) => [
    change('bed', each.id, null, null, {}),
    ...each.areaPlan.areas.map((area) => change('area', each.id, area.id, null, {})),
  ]);
  assert.deepEqual(layoutTexts(changes, gardenOf(...beds)), [
    'Prepara Proda 1 (100 × 200 cm), divisa in 3 aree.',
    'Prepara Proda 2 (100 × 200 cm).',
  ]);
});

test('the changed areas of a bed take one line for each kind of change, removed ones with their old numbers', () => {
  const now = { ...bed, id: 'one', name: 'Proda 1', areaPlan: areaPlan(third('a', 0), third('c', 30), third('d', 60)) };
  const before = { ...now, areaPlan: areaPlan(third('a', 0), third('b', 30), third('c', 60)) };
  const changes = [
    change('area', 'one', 'a', {}, {}),
    change('prepare-area', 'one', 'a', {}, {}),
    change('area', 'one', 'b', {}, null),
    change('area', 'one', 'c', {}, {}),
    change('area', 'one', 'd', null, {}),
  ];
  assert.deepEqual(layoutTexts(changes, gardenOf(now), gardenOf(before)), [
    'Togli l’area 2 di Proda 1, secondo i numeri di prima.',
    'Rimuovi le colture dall’area 1 di Proda 1 e preparane le nuove dimensioni.',
    'Modifica misure o posizione dell’area 2 di Proda 1.',
    'Prepara l’area 3 di Proda 1.',
  ]);
  assert.equal(layoutTexts([], gardenOf(now)).length, 1);
});

test('the planting hole is named for the crops the catalogue feeds there, planted or transplanted', () => {
  const fed = { ...snapshot, id: 'fed', name: 'Fed' };
  const garden = gardenOf({
    ...bed,
    areaPlan: areaPlan(third('a', 0), rows({ id: 'b', xCm: 30, widthCm: 30, crop: fed })),
  });
  const references = {
    plant_guidance: [{ crop_id: 'fed', cultivar_id: null, feed_in_planting_hole: true }],
  };
  const ids = (activity) => model.holeFedCrops(activity, garden, references).map(({ id }) => id);
  assert.deepEqual(ids({ type: 'planting', bedId: bed.id }), ['fed']);
  assert.deepEqual(ids({ type: 'planting', bedId: bed.id, areaId: 'a' }), []);
  assert.deepEqual(ids({ type: 'mulch', bedId: bed.id }), []);
  assert.deepEqual(ids({ type: 'transplant', seedbedLines: [{ crop: fed }, { crop: snapshot }] }), ['fed']);
  assert.deepEqual(model.holeFedCrops({ type: 'planting', bedId: bed.id }, garden, null), []);
});

// The work of a planting with the line on its hole.
const withHole = () => model.withLastLine({ workItems: written('planting:a') }, hole('Feed the hole'));

test('the line on the planting hole comes last, in the words the plan has now', () => {
  const shown = withHole();
  assert.deepEqual(
    shown.map(({ text }) => text),
    ['Now: planting:a', 'Feed the hole'],
  );
  assert.equal(model.withLastLine({ workItems: shown }, hole('Feed it')).at(-1).text, 'Feed it');
});

test('the line on the planting hole stays as a person left it, changed or removed', () => {
  const shown = withHole();
  const edited = model.changedWork({ workItems: shown }, [shown[0], { ...shown[1], text: 'A handful' }]);
  assert.equal(model.withLastLine(edited, hole('Feed it')).at(-1).text, 'A handful');
  const removed = model.changedWork({ workItems: shown }, [shown[0]]);
  assert.deepEqual(model.withLastLine(removed, hole('Feed it')), [shown[0]]);
});
