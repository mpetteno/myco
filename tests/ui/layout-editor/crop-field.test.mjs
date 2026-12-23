/*
 * The crop field: one field for a crop and its cultivar, found by the name of either or of the
 * family. On a computer the list opens under the field; on a phone it fills the screen.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { cropOptions, readAgain } from '../../support/ui/dom.mjs';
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
  cultivars: [cultivar('marzano', 'San Marzano', 'type-a'), cultivar('emerald', 'Émeraude', 'pepper')],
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

const planted = () => canvasProps().plan.areas[0].pattern.crop;

test('pressing the crop field lists every crop with its family, and typing finds crops, cultivars and families', async () => {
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
    ['tom', ['Tomato', 'San Marzano · Tomato']],
    ['MARZANO', ['San Marzano · Tomato']],
    ['emeraude', ['Émeraude · Pepper']],
    ['tomato san', ['San Marzano · Tomato']],
    ['solan', ['Pepper', 'Émeraude · Pepper', 'Tomato', 'San Marzano · Tomato']],
    ['xyz', []],
    ['', ['Carrot', 'Pepper', 'Tomato']],
  ]) {
    await type('planting-crop', typed);
    assert.deepEqual(
      offered().map(([label]) => label),
      found,
      typed,
    );
    assert.equal(/No matching entries\./.test(document.body.textContent), typed === 'xyz');
  }
  assert.equal(globalThis.__fixture.saves.length, saves, 'looking plants nothing');
});

test('a cultivar chosen from the list is planted with its crop, and the crop alone takes it away', async () => {
  await openCrop();
  await type('planting-crop', 'marz');
  await act(async () => cropOptions()[0].click());
  assert.deepEqual([planted().id, planted().cultivarId], ['type-a', 'marzano']);
  assert.equal(input().value, 'San Marzano · Tomato');
  assert.deepEqual(offered(), [], 'the list closes');
  await press();
  await act(async () => cropOptions().at(-1).click());
  assert.deepEqual([planted().id, planted().cultivarId], ['type-a', undefined]);
  assert.equal(input().value, 'Tomato');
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
  await type('planting-crop', 'marz');
  await act(async () => cropOptions()[0].click());
  const data = globalThis.__fixture.catalogue;
  data.cultivars = [];
  await readAgain();
  assert.equal(input().value, 'San Marzano · Tomato (saved reference)');
  data.crops = [];
  await readAgain();
  assert.equal(input().value, 'San Marzano · Tomato (saved reference)');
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
  assert.equal(page().querySelector('h2').textContent, 'Crop or cultivar');
  assert.equal(page().dataset.phoneOverlay, 'full');
  assert.deepEqual(rows(), ['CarrotApiaceae', 'PepperSolanaceae', 'TomatoSolanaceae']);
  assert.equal(page().querySelector('[aria-current="true"]').textContent, 'TomatoSolanaceae');
  await type('planting-crop-search', 'emer');
  assert.deepEqual(rows(), ['Émeraude · PepperSolanaceae']);
  await act(async () => page().querySelector('ul button').click());
  assert.equal(planted().cultivarId, 'emerald');
  assert.equal(input().value, 'Émeraude · Pepper');
  assert.ok(button('Edit area') || document.getElementById('area-kind'), 'the area’s fields are back');
});
