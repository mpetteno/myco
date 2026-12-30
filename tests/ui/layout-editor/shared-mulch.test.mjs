import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { chips, straw } from '../../support/fixtures/mulch.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import {
  act,
  areaBoxes,
  button,
  canvasProps,
  choose,
  click,
  emulatePhone,
  latestPlan,
  openBed,
  selectArea,
  type,
} from '../../support/ui/layout-editor.mjs';

const strip = (index, ...mulch) => rows({ id: `area-${index}`, yCm: index * 50, lengthCm: 50, mulch });
const bedOf = (...areas) => ({ ...bed, areaPlan: areaPlan(...areas) });
const threeStrips = () => bedOf(strip(0), strip(1), strip(2));

const bulk = { ...straw, estimateMode: 'bulk', defaultDepthCm: 5 };
const catalogue = { mulchCatalogue: { types: [bulk, chips] } };

const tap = (id) => act(async () => canvasProps().selection.onSelect(id, { openDetails: true }));
const tapAlso = (id) => act(async () => canvasProps().selection.onSelectAlso(id));
const chosen = () => canvasProps().selection.chosenIds;
const everyArea = () => document.getElementById('chosen-areas-all');

const layers = () => [...document.querySelectorAll('[data-list-item]')];
const layerId = (index = 0) => layers()[index].dataset.listItem;
const chooseMaterial = (material, index) => choose(`mulch-layer-${layerId(index)}`, material.id);
const depthId = (index) => `mulch-depth-${layerId(index)}`;

const mulchOf = (plan) =>
  plan.areas.map(({ mulch }) => mulch.map(({ material, depthCm }) => [material.name, depthCm].filter(Boolean)));

// Three bare strips with Mulch several areas open, the first and the third chosen and a layer of 8 cm of straw entered.
async function strawOnTwoOfThree() {
  await openBed(threeStrips(), { ...catalogue, selectArea: false });
  await click('Mulch several areas');
  await tap('area-0');
  await tap('area-2');
  await chooseMaterial(straw);
  await type(depthId(), '8');
}

test('Mulch several areas opens with no area chosen and nothing to apply', async () => {
  await openBed(threeStrips(), { ...catalogue, selectArea: false });
  assert.equal(chosen(), undefined);
  await click('Mulch several areas');
  assert.deepEqual(chosen(), []);
  assert.equal(button('Apply to 0 areas').disabled, true);
});

test('an area is chosen, or left out again, by a tap on the drawing or by its box in the list, which agree', async () => {
  await openBed(threeStrips(), { ...catalogue, selectArea: false });
  await click('Mulch several areas');
  await tap('area-0');
  await tap('area-1');
  await tap('area-1');
  assert.deepEqual(chosen(), ['area-0'], 'a second tap leaves the area out');
  assert.deepEqual(
    areaBoxes().map((box) => box.checked),
    [false, true, false, false],
  );
  await act(async () => areaBoxes()[3].click());
  assert.deepEqual(chosen(), ['area-0', 'area-2']);
});

test('the areas chosen take one layer of mulch in one change, each a layer of its own, with a line that says how many', async () => {
  await strawOnTwoOfThree();
  const saves = globalThis.__fixture.saves.length;
  await click('Apply to 2 areas');
  assert.deepEqual(mulchOf(latestPlan()), [[['Straw', 8]], [], [['Straw', 8]]]);
  assert.equal(globalThis.__fixture.saves.length, saves + 1, 'one change for all of them');
  const [first, , third] = latestPlan().areas;
  assert.notEqual(first.mulch[0].id, third.mulch[0].id);
  assert.equal(chosen(), undefined, 'the drawing selects one area again');
  assert.match(document.body.textContent, /Mulch applied to 2 areas/);
});

test('one Undo takes the mulch of several areas back', async () => {
  await strawOnTwoOfThree();
  await click('Apply to 2 areas');
  await click('Undo');
  assert.deepEqual(mulchOf(latestPlan()), [[], [], []]);
});

// An area with three layers, bottom to top, beside one with none.
const layeredBed = () =>
  bedOf(
    strip(0, { id: 'under', material: bulk }, { id: 'over', material: chips }, { id: 'top', material: bulk }),
    strip(1),
  );

test('the list says the mulch an area has already as a list of its materials', async () => {
  await openBed(layeredBed(), { ...catalogue, selectArea: false });
  await click('Mulch several areas');
  assert.equal(areaBoxes()[1].labels[0].textContent, 'Area 1 · Type AMulch: Straw, Wood chips, and Straw');
});

test('in Italian the list ends the materials of an area as Italian does', async () => {
  await openBed(layeredBed(), { ...catalogue, selectArea: false, locale: 'it' });
  await click('Pacciama più aree');
  assert.equal(areaBoxes()[1].labels[0].textContent, 'Area 1 · Type APacciamatura: Straw, Wood chips e Straw');
});

test('the areas with no room for one more layer are listed by their numbers, in words', async () => {
  const full = (index) =>
    strip(index, ...Array.from({ length: 8 }, (_, layer) => ({ id: `layer-${index}-${layer}`, material: chips })));
  await openBed(bedOf(strip(0, { id: 'own', material: bulk }), full(1), full(2)), { ...catalogue, selectArea: false });
  await click('Mulch several areas');
  await tap('area-0');
  await type(depthId(), '7');
  await tap('area-2');
  await tap('area-1');
  assert.match(document.body.textContent, /Too many layers in: 2 and 3\. An area takes up to 8\./);
});

test('Shift and a click on another area choose it with the selected one', async () => {
  await openBed(threeStrips(), { selectArea: false });
  await selectArea('area-1');
  await tapAlso('area-2');
  assert.deepEqual(chosen(), ['area-1', 'area-2']);
  assert.equal(canvasProps().selection.selectedId, null);
  await tapAlso('area-0');
  assert.deepEqual(chosen(), ['area-1', 'area-2', 'area-0']);
  await act(async () => canvasProps().selection.onSelect(null));
  assert.equal(chosen(), undefined, 'Escape ends it');
  assert.equal(button('Apply to 3 areas'), undefined);
});

test('Mulch several areas starts from the selected area and ends when pressed again', async () => {
  await openBed(threeStrips());
  await click('Mulch several areas');
  assert.deepEqual(chosen(), ['area-0']);
  await click('Mulch several areas');
  assert.equal(chosen(), undefined, 'the button ends it too');
});

test('All areas chooses every one or none and stands in between while only some are chosen', async () => {
  await openBed(threeStrips());
  await click('Mulch several areas');
  assert.equal(everyArea().indeterminate, true);
  await act(async () => everyArea().click());
  assert.deepEqual(chosen(), ['area-0', 'area-1', 'area-2']);
  assert.equal(everyArea().indeterminate, false);
  await act(async () => everyArea().click());
  assert.deepEqual(chosen(), []);
});

test('the mulch the areas have stays under the new layer, or is replaced', async () => {
  const layer = { id: 'old', material: chips };
  await openBed(bedOf(strip(0, layer), strip(1)), { ...catalogue, selectArea: false });
  await click('Mulch several areas');
  await tap('area-1');
  assert.equal(document.getElementById('shared-mulch-present'), null, 'nothing to ask of an area without mulch');
  assert.equal(document.getElementById(`mulch-layer-${layerId()}`).value, chips.id, 'starts from the mulch in the bed');
  await tap('area-0');
  assert.ok(button('Apply to 2 areas'));
  await chooseMaterial(straw);
  await click('Apply to 2 areas');
  assert.deepEqual(mulchOf(latestPlan()), [[['Wood chips'], ['Straw']], [['Straw']]]);

  await click('Undo');
  await click('Mulch several areas');
  await act(async () => everyArea().click());
  await chooseMaterial(straw);
  await choose('shared-mulch-present', 'replace');
  await click('Apply to 2 areas');
  assert.deepEqual(mulchOf(latestPlan()), [[['Straw']], [['Straw']]]);
});

test('nothing is applied with a wrong depth, with no room for a layer, or when the areas have that mulch already', async () => {
  const stack = (material, count) =>
    Array.from({ length: count }, (_, index) => ({ id: `${count}-${index}`, material }));
  await openBed(bedOf(strip(0, ...stack(bulk, 1)), strip(1, ...stack(chips, 8))), {
    ...catalogue,
    selectArea: false,
  });
  await click('Mulch several areas');
  await tap('area-0');
  assert.equal(button('Apply to 1 area').disabled, true);
  assert.match(document.body.textContent, /already have this mulch/);
  await type(depthId(), '-1');
  assert.equal(document.getElementById(depthId()).getAttribute('aria-invalid'), 'true');
  assert.equal(button('Apply to 1 area').disabled, true);
  await type(depthId(), '7');
  assert.equal(button('Apply to 1 area').disabled, false);
  await tap('area-1');
  assert.match(document.body.textContent, /Too many layers in: 2\. An area takes up to 8\./);
  assert.equal(button('Apply to 2 areas').disabled, true);
  await choose('shared-mulch-present', 'replace');
  assert.equal(button('Apply to 2 areas').disabled, false);
});

test('on a phone the areas are chosen on the drawing, and the form opens after', async () => {
  const restore = emulatePhone();
  try {
    await openBed(threeStrips(), { ...catalogue, locale: 'it', selectArea: false });
    await click('Pacciama più aree');
    assert.equal(document.querySelector('dialog[open]'), null, 'the drawing is in view');
    await tap('area-0');
    await click('Pacciama 1 area');
    assert.ok(document.querySelector('dialog[open]'));
    await chooseMaterial(straw);
    await click('Torna alla proda');
    assert.equal(document.querySelector('dialog[open]'), null);
    await tap('area-2');
    await click('Pacciama 2 aree');
    assert.equal(document.getElementById(`mulch-layer-${layerId()}`).value, straw.id, 'what was entered is kept');
    await click('Applica a 2 aree');
    assert.deepEqual(mulchOf(latestPlan()), [[['Straw']], [], [['Straw']]]);
    assert.equal(document.querySelector('dialog[open]'), null);
  } finally {
    restore();
  }
});

test('a bed without areas has nothing to mulch', async () => {
  await openBed(bedOf());
  assert.equal(button('Mulch several areas').disabled, true);
});

// A bed whose first area has two layers, wood chips under straw, beside two bare ones, with Mulch several areas open.
async function mulchFromStack() {
  const [low, high] = [
    { id: 'low', material: chips },
    { id: 'high', material: bulk },
  ];
  await openBed(bedOf(strip(0, low, high), strip(1), strip(2)), { ...catalogue, selectArea: false });
  await click('Mulch several areas');
}

test('the layers to lay start from the stack the bed has and go on every area chosen, their own area staying as it is', async () => {
  await mulchFromStack();
  await act(async () => everyArea().click());
  assert.equal(layers().length, 2);
  await click('Apply to 3 areas');
  assert.deepEqual(mulchOf(latestPlan()), [
    [['Wood chips'], ['Straw']],
    [['Wood chips'], ['Straw']],
    [['Wood chips'], ['Straw']],
  ]);
  assert.deepEqual(
    latestPlan().areas[0].mulch.map(({ id }) => id),
    ['low', 'high'],
    'the area they come from stays as it is',
  );
});

test('with every layer removed nothing can be applied, and the form asks for one', async () => {
  await mulchFromStack();
  await tap('area-1');
  await click('Remove layer 2');
  await click('Remove layer 1');
  assert.match(document.body.textContent, /Add at least one layer/);
  assert.equal(button('Apply to 1 area').disabled, true);
});

test('several layers are added, put in order and laid together', async () => {
  await mulchFromStack();
  await tap('area-1');
  await click('Remove layer 2');
  await click('Remove layer 1');
  await click('Add mulch layer');
  await click('Add mulch layer');
  await chooseMaterial(straw, 0);
  await type(depthId(0), '4');
  await chooseMaterial(chips, 1);
  await click('Lower: layer 2');
  await click('Apply to 1 area');
  assert.deepEqual(mulchOf(latestPlan())[1], [['Wood chips'], ['Straw', 4]]);
});

test('in the list, Shift and a click take every area from the last one pressed', async () => {
  await openBed(bedOf(strip(0), strip(1), strip(2), strip(3)), { selectArea: false });
  await click('Mulch several areas');
  const press = (index, shiftKey = false) =>
    act(async () => areaBoxes()[index + 1].dispatchEvent(new window.MouseEvent('click', { bubbles: true, shiftKey })));
  await tap('area-3');
  await press(1, true);
  assert.deepEqual([...chosen()].sort(), ['area-1', 'area-2', 'area-3'], 'from the area chosen on the drawing');
  await press(3, true);
  assert.deepEqual(chosen(), [], 'a box cleared clears them all');
  await press(0);
  await press(2, true);
  assert.deepEqual(chosen(), ['area-0', 'area-1', 'area-2']);
  await press(1);
  assert.deepEqual(chosen(), ['area-0', 'area-2'], 'without Shift, that one alone');
});
