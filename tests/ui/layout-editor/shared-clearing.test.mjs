import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, broadcast, clearedGround, rows } from '../../support/fixtures/areas.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import {
  act,
  areaBoxes,
  button,
  canvasProps,
  click,
  emulatePhone,
  latestPlan,
  openBed,
} from '../../support/ui/layout-editor.mjs';

const straw = { id: 'straw', name: 'Straw', notes: '', version: 1 };
const layer = (index) => ({ id: `layer-${index}`, material: straw });

const strip = (index, values = {}) => rows({ id: `area-${index}`, yCm: index * 50, lengthCm: 50, ...values });
const mulched = (index) => strip(index, { name: `Strip ${index}`, mulch: [layer(index)] });
const bedOf = (...areas) => ({ ...bed, areaPlan: areaPlan(...areas) });

const tap = (id) => act(async () => canvasProps().selection.onSelect(id, { openDetails: true }));
const chosen = () => canvasProps().selection.chosenIds;
const kinds = (plan) => plan.areas.map(({ kind }) => kind);
const layers = (plan) => plan.areas.map(({ mulch }) => mulch.length);

test('the plants of several areas are removed together: each area stays, bare, under its name and its mulch', async () => {
  await openBed(bedOf(mulched(0), mulched(1), mulched(2)), { selectArea: false });
  await click('Remove the plants');
  assert.equal(canvasProps().selection.chosenTitle, 'Remove the plants');
  assert.equal(button('Remove the plants from 0 areas').disabled, true);
  assert.match(document.body.textContent, /In the plan it is preparation work/);
  await tap('area-0');
  await tap('area-2');
  const saves = globalThis.__fixture.saves.length;
  await click('Remove the plants from 2 areas');
  assert.deepEqual(kinds(latestPlan()), ['unplanted', 'rows', 'unplanted']);
  assert.deepEqual(latestPlan().areas[0], clearedGround(mulched(0)));
  assert.equal(globalThis.__fixture.saves.length, saves + 1, 'one change for all of them');
  assert.equal(chosen(), undefined);
  assert.match(document.body.textContent, /Plants removed from 2 areas/);
  await click('Undo');
  assert.deepEqual(kinds(latestPlan()), ['rows', 'rows', 'rows']);
});

test('the mulch of several areas is taken off together, and their plants stay', async () => {
  await openBed(bedOf(mulched(0), mulched(1), strip(2)), { selectArea: false });
  await click('Take off the mulch');
  await act(async () => areaBoxes()[0].click());
  assert.deepEqual(chosen(), ['area-0', 'area-1'], 'all the areas that have a mulch');
  assert.deepEqual(
    areaBoxes().map((box) => box.disabled),
    [false, false, false, true],
  );
  assert.match(document.body.textContent, /No mulch/);
  await click('Take the mulch off 2 areas');
  assert.deepEqual(layers(latestPlan()), [0, 0, 0]);
  assert.deepEqual(kinds(latestPlan()), ['rows', 'rows', 'rows']);
  assert.match(document.body.textContent, /Mulch taken off 2 areas/);
  await click('Undo');
  assert.deepEqual(layers(latestPlan()), [1, 1, 0]);
});

// A mulched strip of rows, a sown area without mulch and a strip of bare mulched ground, with
// Remove the plants open.
async function removePlantsOfThreeKinds() {
  const sown = broadcast({ id: 'area-1', yCm: 50, lengthCm: 50 });
  await openBed(bedOf(mulched(0), sown, clearedGround(mulched(2))), { selectArea: false });
  await click('Remove the plants');
}

test('only what is there can be taken away: an area of bare ground cannot be chosen for its plants and says it has none', async () => {
  await removePlantsOfThreeKinds();
  await tap('area-2');
  assert.deepEqual(chosen(), [], 'bare ground has no plants');
  assert.match(document.body.textContent, /No plants/);
});

test('the areas stay chosen from one tool to the other, each tool with those it has something to take from', async () => {
  await removePlantsOfThreeKinds();
  await tap('area-0');
  await tap('area-1');
  await click('Take off the mulch');
  assert.deepEqual(chosen(), ['area-0'], 'the sown area has no mulch');
  await click('Remove the plants');
  assert.deepEqual(chosen(), ['area-0', 'area-1']);
});

test('the tool pressed again stops and changes nothing', async () => {
  await removePlantsOfThreeKinds();
  await tap('area-0');
  await tap('area-1');
  const saves = globalThis.__fixture.saves.length;
  await click('Remove the plants');
  assert.equal(chosen(), undefined);
  assert.equal(globalThis.__fixture.saves.length, saves, 'nothing changed');
});

test('a bed with nothing to take away offers neither tool', async () => {
  await openBed(bedOf(clearedGround(strip(0))));
  assert.equal(button('Remove the plants').disabled, true);
  assert.equal(button('Take off the mulch').disabled, true);
});

test('on a phone the areas are chosen on the drawing, and cleared from the button that counts them', async () => {
  const restore = emulatePhone();
  try {
    await openBed(bedOf(mulched(0), mulched(1)), { locale: 'it', selectArea: false });
    await click('Togli la pacciamatura');
    assert.equal(document.querySelector('dialog[open]'), null);
    await tap('area-0');
    await tap('area-1');
    await click('Togli la pacciamatura da 2 aree');
    assert.ok(document.querySelector('dialog[open]'));
    assert.match(document.body.textContent, /Nel piano diventa un lavoro di preparazione/);
    await click('Togli la pacciamatura da 2 aree');
    assert.deepEqual(layers(latestPlan()), [0, 0]);
    assert.equal(document.querySelector('dialog[open]'), null);
  } finally {
    restore();
  }
});
