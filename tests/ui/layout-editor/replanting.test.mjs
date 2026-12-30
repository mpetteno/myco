/*
 * Planting empty places again in the bed editor of a draft: the tool takes the faint rings tapped
 * on the drawing, in one area or several, or all of them, and plans a plant at each in one change
 * that Undo takes back.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import { act, button, canvasProps, click, emulatePhone, latestPlan, openBed } from '../../support/ui/layout-editor.mjs';

// One row of three plants in each strip.
const strip = (index, values = {}) =>
  rows({ id: `area-${index}`, yCm: index * 50, lengthCm: 50, rowDirection: 'width', rowCount: 1, ...values });

const [first, second, third] = ['0:0:0', '0:0:1', '0:0:2'];
const bedOf = (...areas) => ({ ...bed, areaPlan: areaPlan(...areas) });

// The first strip has one plant left, the second two, the third all three.
const harvested = () =>
  bedOf(strip(0, { occupiedPlantPositions: [first] }), strip(1, { occupiedPlantPositions: [first, third] }), strip(2));

const tap = (areaId, positionId) => act(async () => canvasProps().plantSelection.onToggle({ areaId, positionId }));

const picked = () =>
  [...canvasProps().plantSelection.picked].flatMap(([areaId, positions]) =>
    [...positions].map((position) => `${areaId} ${position}`),
  );

const planted = (plan) => plan.areas.map(({ occupiedPlantPositions }) => occupiedPlantPositions);
const linked = () => (globalThis.__fixture.saves.at(-1).seedbed?.links ?? []).map(({ areaId }) => areaId);

// The harvested bed with the tool open, and one empty place tapped in each of the first two strips.
async function tapTwoRings() {
  await openBed(harvested(), { selectArea: false });
  await click('Plant empty places again');
  await tap('area-0', third);
  await tap('area-1', second);
}

test('the tool opens with a ring at every empty place of the bed and none chosen', async () => {
  await openBed(harvested(), { selectArea: false });
  assert.equal(canvasProps().plantSelection, undefined);
  await click('Plant empty places again');
  assert.equal(canvasProps().selection.chosenTitle, 'Plant empty places again');
  assert.deepEqual(
    canvasProps().plantSelection.empty.map(({ areaId, positionId }) => `${areaId} ${positionId}`),
    [`area-0 ${second}`, `area-0 ${third}`, `area-1 ${second}`],
  );
  assert.match(document.body.textContent, /No place chosen · 3 empty places in the bed/);
  assert.equal(button('Plant 0 places again').disabled, true);
});

test('the places chosen by a tap on their ring are counted, less those tapped a second time', async () => {
  await tapTwoRings();
  await tap('area-0', second);
  await tap('area-0', second);
  assert.deepEqual(picked(), [`area-0 ${third}`, `area-1 ${second}`], 'a second tap leaves the place out');
  assert.equal(canvasProps().selection.chosenText, 'Tap the empty places on the drawing · 2 chosen');
  assert.match(document.body.textContent, /2 places chosen in 2 areas/);
});

test('the rings tapped are planted again in one change, as seedlings, with a line that says how many', async () => {
  await tapTwoRings();
  const saves = globalThis.__fixture.saves.length;
  await click('Plant 2 places again');
  assert.deepEqual(planted(latestPlan()), [[first, third], undefined, undefined], 'a full area lists no place');
  assert.equal(globalThis.__fixture.saves.length, saves + 1, 'one change for all of them');
  assert.equal(canvasProps().plantSelection, undefined);
  assert.match(document.body.textContent, /2 places planted again/);
  // A seedling goes in each: the crops of those areas are transplanted from now on.
  assert.deepEqual(linked(), ['area-0', 'area-1']);
});

test('Undo empties the places planted again', async () => {
  await tapTwoRings();
  await click('Plant 2 places again');
  await click('Undo');
  assert.deepEqual(planted(latestPlan()), [[first], [first, third], undefined]);
});

test('all the empty places are those of the areas touched, or of the whole bed while none is', async () => {
  await openBed(harvested(), { selectArea: false });
  await click('Plant empty places again');
  await tap('area-0', second);
  await click('All the empty places of these areas');
  assert.deepEqual(picked(), [`area-0 ${second}`, `area-0 ${third}`]);
  assert.equal(button('All the empty places of these areas').disabled, true);
  await click('None');
  assert.deepEqual(picked(), []);
  await click('All the empty places');
  assert.equal(picked().length, 3);
  await click('Plant 3 places again');
  assert.deepEqual(planted(latestPlan()), [undefined, undefined, undefined]);
  assert.equal(button('Plant empty places again').disabled, true, 'no place is left empty');
});

test('the tool pressed again stops and changes nothing', async () => {
  await openBed(harvested(), { selectArea: false });
  await click('Plant empty places again');
  await tap('area-1', second);
  const saves = globalThis.__fixture.saves.length;
  await click('Plant empty places again');
  assert.equal(canvasProps().plantSelection, undefined);
  assert.equal(globalThis.__fixture.saves.length, saves);
});

test('a bed without empty places does not offer the tool', async () => {
  await openBed(bedOf(strip(0), strip(1)));
  assert.equal(button('Plant empty places again').disabled, true);
});

test('a plant the draft takes out comes back when its place is planted again', async () => {
  await openBed(bedOf(strip(0, { removedPlantPositions: [second, third] })), { selectArea: false });
  await click('Plant empty places again');
  await tap('area-0', second);
  await click('Plant 1 place again');
  assert.deepEqual(latestPlan().areas[0].removedPlantPositions, [third]);
  assert.equal(latestPlan().areas[0].occupiedPlantPositions, undefined);
});

test('on a phone the places are chosen on the drawing, and planted from the button that counts them', async () => {
  const restore = emulatePhone();
  try {
    await openBed(harvested(), { locale: 'it', selectArea: false });
    await click('Ripianta posti vuoti');
    assert.equal(document.querySelector('dialog[open]'), null);
    await tap('area-0', second);
    await tap('area-1', second);
    await click('Ripianta 2 posti');
    assert.ok(document.querySelector('dialog[open]'));
    assert.match(document.body.textContent, /Nel piano nasce il trapianto, o la semina, solo per questi posti/);
    await click('Ripianta 2 posti');
    assert.deepEqual(planted(latestPlan()), [[first, second], undefined, undefined]);
    assert.equal(document.querySelector('dialog[open]'), null);
  } finally {
    restore();
  }
});
