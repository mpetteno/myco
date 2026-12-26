/*
 * The crop field, which finds a crop by its name or its family's, and the cultivar field beside it.
 * On a computer the list of crops opens under the field; on a phone it fills the screen.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { cropOptions, pickCrop, pickCultivar, readAgain, shownAsPage } from '../../support/ui/dom.mjs';
import {
  act,
  button,
  canvasProps,
  click,
  emulatePhone,
  openBed,
  selectArea,
  type,
} from '../../support/ui/layout-editor.mjs';

const crop = (id, name, familyId) => ({ ...snapshot, version: 1, notes: '', id, name, familyId });

const cultivar = (id, name, cropId) => ({
  id,
  name,
  cropId,
  version: 1,
  notes: '',
  plantSpacingCm: 20,
  rowSpacingCm: null,
  borderDistanceCm: null,
  livingMulchEnabled: null,
});

const catalogue = () => ({
  rules: [],
  families: [
    { id: 'solanaceae', name: 'Solanaceae' },
    { id: 'apiaceae', name: 'Apiaceae' },
  ],
  crops: [
    crop('type-a', 'Tomato', 'solanaceae'),
    crop('pepper', 'Pepper', 'solanaceae'),
    crop('carrot', 'Carrot', 'apiaceae'),
  ],
  cultivars: [
    cultivar('marzano', 'San Marzano', 'type-a'),
    cultivar('heart', 'Cuore di bue', 'type-a'),
    cultivar('emerald', 'Émeraude', 'pepper'),
  ],
});

// A bed whose area grows Tomato, the crop of the fixture's pattern.
const openCrop = () => openBed({ ...bed, areaPlan: patternPlan(patternArea('single')) }, { catalogue: catalogue() });

const input = () => document.getElementById('planting-crop');

const press = () => act(async () => input().click());

async function key(name) {
  const event = new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
  await act(async () => input().dispatchEvent(event));
  return event;
}

const offered = () => cropOptions().map((option) => [...option.children].map((part) => part.textContent));

const cultivars = () => document.getElementById('planting-cultivar');

const offeredCultivars = () => [...cultivars().options].map((option) => option.textContent);

const planted = () => canvasProps().plan.areas[0].pattern.crop;

test('pressing the crop field lists every crop with its family, and typing finds crops and families', async () => {
  await openCrop();
  const saves = globalThis.__fixture.saves.length;
  assert.equal(input().value, 'Tomato');
  assert.equal(input().getAttribute('aria-expanded'), 'false');
  assert.deepEqual(offered(), []);
  await press();
  assert.equal(input().getAttribute('aria-expanded'), 'true');
  assert.deepEqual(offered(), [
    ['Carrot', 'Apiaceae'],
    ['Pepper', 'Solanaceae'],
    ['Tomato', 'Solanaceae'],
  ]);
  assert.equal(document.getElementById(input().getAttribute('aria-activedescendant')).firstChild.textContent, 'Tomato');
  for (const [typed, found] of [
    ['TOM', ['Tomato']],
    ['solanacéae pep', ['Pepper']],
    ['solan', ['Pepper', 'Tomato']],
    ['marzano', []],
    ['', ['Carrot', 'Pepper', 'Tomato']],
  ]) {
    await type('planting-crop', typed);
    assert.deepEqual(
      offered().map(([label]) => label),
      found,
      typed,
    );
    assert.equal(/No matching entries\./.test(document.body.textContent), typed === 'marzano');
  }
  assert.equal(globalThis.__fixture.saves.length, saves, 'looking plants nothing');
});

test('the cultivar field offers the cultivars of the crop, and may stay unspecified', async () => {
  await openCrop();
  assert.deepEqual(offeredCultivars(), ['Unspecified cultivar', 'Cuore di bue', 'San Marzano']);
  assert.equal(cultivars().value, '');
  await pickCultivar('planting-cultivar', 'San Marzano');
  assert.deepEqual([planted().id, planted().cultivarId], ['type-a', 'marzano']);
  assert.equal(input().value, 'Tomato', 'the crop field names the crop alone');
  assert.equal(cultivars().value, 'marzano');
  await pickCultivar('planting-cultivar', 'Unspecified cultivar');
  assert.deepEqual([planted().id, planted().cultivarId], ['type-a', undefined]);
});

test('another crop starts without a cultivar, and the same crop chosen again keeps its own', async () => {
  await openCrop();
  await pickCultivar('planting-cultivar', 'San Marzano');
  await pickCrop('planting-crop', 'Tomato');
  assert.deepEqual([planted().id, planted().cultivarId], ['type-a', 'marzano']);
  await pickCrop('planting-crop', 'Pepper');
  assert.deepEqual([planted().id, planted().cultivarId], ['pepper', undefined]);
  assert.deepEqual(offeredCultivars(), ['Unspecified cultivar', 'Émeraude']);
});

test('the cultivar field of a crop with no cultivars is disabled and says why', async () => {
  await openCrop();
  assert.equal(cultivars().disabled, false);
  await pickCrop('planting-crop', 'Carrot');
  assert.equal(cultivars().disabled, true);
  assert.deepEqual(offeredCultivars(), ['No cultivars in the catalogue']);
});

test('the crop field works with the keyboard alone', async () => {
  await openCrop();
  await act(async () => input().focus());
  assert.equal((await key('Enter')).defaultPrevented, false, 'closed, Enter is the form’s');
  await key('ArrowDown');
  assert.equal(offered().length, 3);
  await key('ArrowUp');
  await key('Enter');
  assert.equal(planted().id, 'pepper');
  await type('planting-crop', 'carr');
  assert.equal((await key('Enter')).defaultPrevented, true);
  assert.equal(planted().id, 'carrot', 'Enter takes the first match');
  await type('planting-crop', 'xyz');
  await key('Enter');
  assert.equal(planted().id, 'carrot');
  assert.equal((await key('Escape')).defaultPrevented, true, 'the panel stays open');
  assert.equal(input().value, 'Carrot');
  assert.equal(offered().length, 0);
});

test('leaving the crop field closes the list after the press, and brings back what is planted', async () => {
  await openCrop();
  await act(async () => input().focus());
  await type('planting-crop', 'carr');
  await act(async () => {
    window.dispatchEvent(new window.Event('pointerdown'));
    input().blur();
  });
  assert.equal(offered().length, 1, 'nothing moves under the pointer');
  await act(async () => {
    window.dispatchEvent(new window.Event('pointerup'));
    await new Promise((done) => setTimeout(done));
  });
  assert.equal(offered().length, 0);
  assert.equal(input().value, 'Tomato');
  assert.equal(planted().id, 'type-a');
});

test('a crop or cultivar that left the catalogue is shown as a saved reference', async () => {
  await openCrop();
  await pickCultivar('planting-cultivar', 'San Marzano');
  const data = globalThis.__fixture.catalogue;
  data.cultivars = [];
  await readAgain();
  assert.equal(input().value, 'Tomato');
  assert.equal(cultivars().selectedOptions[0].textContent, 'San Marzano (saved reference)');
  data.crops = [];
  await readAgain();
  assert.equal(input().value, 'Tomato (saved reference)');
  assert.equal(cultivars().value, 'marzano');
  assert.equal(planted().cultivarId, 'marzano');
  assert.match(document.body.textContent, /No crops are available in the catalogue\./);
});

test('on a phone the crops fill the screen, and choosing one goes back to the area', async (t) => {
  t.after(emulatePhone());
  await openCrop();
  await selectArea();
  await click('Edit area');
  assert.equal(input().readOnly, true, 'no keyboard before the search is asked for');
  await press();
  const page = () => [...document.querySelectorAll('dialog[open]')].at(-1);
  const rows = () => [...page().querySelectorAll('ul button')].map((row) => row.textContent);
  assert.equal(page().querySelector('h2').textContent, 'Crop');
  assert.ok(shownAsPage(page()));
  assert.deepEqual(rows(), ['CarrotApiaceae', 'PepperSolanaceae', 'TomatoSolanaceae']);
  assert.equal(page().querySelector('[aria-current="true"]').textContent, 'TomatoSolanaceae');
  await type('planting-crop-search', 'pep');
  assert.deepEqual(rows(), ['PepperSolanaceae']);
  await act(async () => page().querySelector('ul button').click());
  assert.equal(planted().id, 'pepper');
  assert.equal(input().value, 'Pepper');
  assert.ok(button('Edit area') || document.getElementById('area-kind'), 'the area’s fields are back');
  await pickCultivar('planting-cultivar', 'Émeraude');
  assert.equal(planted().cultivarId, 'emerald');
});
