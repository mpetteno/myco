/*
 * The crop field, which finds a crop by its name or its family's, and the cultivar and format fields
 * beside it. On a computer the list of crops opens under the field; on a phone it fills the screen.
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

const crop = (id, name, familyId, formats = []) => ({
  ...snapshot,
  version: 1,
  notes: '',
  id,
  name,
  familyId,
  formats,
});

const cultivar = (id, name, cropId, formats = []) => ({
  id,
  name,
  cropId,
  version: 1,
  notes: '',
  plantSpacingCm: 20,
  rowSpacingCm: null,
  borderDistanceCm: null,
  livingMulchEnabled: null,
  formats,
});

const catalogue = () => ({
  rules: [],
  families: [
    { id: 'solanaceae', name: 'Solanaceae' },
    { id: 'apiaceae', name: 'Apiaceae' },
  ],
  crops: [
    crop('type-a', 'Tomato', 'solanaceae', ['F1', 'Standard']),
    crop('pepper', 'Pepper', 'solanaceae', ['Standard']),
    crop('carrot', 'Carrot', 'apiaceae'),
  ],
  cultivars: [
    cultivar('marzano', 'San Marzano', 'type-a'),
    cultivar('heart', 'Cuore di bue', 'type-a', ['Grafted', 'Standard']),
    cultivar('emerald', 'Émeraude', 'pepper'),
  ],
});

// A bed whose area grows Tomato, the crop of the fixture's pattern.
const openCrop = (values, options) =>
  openBed({ ...bed, areaPlan: patternPlan(patternArea('single', values)) }, { catalogue: catalogue(), ...options });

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

const formats = () => document.getElementById('planting-format');

const offeredFormats = () => [...formats().options].map((option) => option.textContent);

// The format field is a list as the cultivar field is.
const pickFormat = (label) => pickCultivar('planting-format', label);

const planted = () => canvasProps().plan.areas[0].pattern.crop;

test('pressing the crop field lists every crop with its family, on the one that is planted', async () => {
  await openCrop();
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
});

test('typing in the crop field finds crops by their name or their family’s, and plants nothing', async () => {
  await openCrop();
  const saves = globalThis.__fixture.saves.length;
  await press();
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

test('the format field is optional and offers the formats of the crop, with none chosen', async () => {
  await openCrop();
  assert.match(document.querySelector('label[for="planting-format"]').textContent, /^Format \(optional\)/);
  assert.deepEqual(offeredFormats(), ['Unspecified format', 'F1', 'Standard']);
  assert.equal(formats().value, '');
  assert.equal('format' in planted(), false);
});

test('a format chosen is planted with the crop, and Unspecified format takes it off', async () => {
  await openCrop();
  await pickFormat('F1');
  assert.equal(planted().format, 'F1');
  assert.equal(formats().value, 'F1');
  await pickFormat('Unspecified format');
  assert.equal('format' in planted(), false, 'no format is no field, not an empty one');
});

test('the format field offers the cultivar’s own formats, or the crop’s for a cultivar with no list', async () => {
  await openCrop();
  await pickCultivar('planting-cultivar', 'San Marzano');
  assert.deepEqual(
    offeredFormats(),
    ['Unspecified format', 'F1', 'Standard'],
    'a cultivar with no list has its crop’s',
  );
  await pickCultivar('planting-cultivar', 'Cuore di bue');
  assert.deepEqual(offeredFormats(), ['Unspecified format', 'Grafted', 'Standard']);
});

test('choosing a format leaves the distances set by hand', async () => {
  const pattern = { kind: 'single', crop: { ...snapshot }, plantSpacingCm: 17 };
  await openCrop({ rowSpacingCm: 55, pattern });
  const distances = () => {
    const [area] = canvasProps().plan.areas;
    return [area.pattern.plantSpacingCm, area.rowSpacingCm];
  };
  await pickFormat('Standard');
  assert.equal(planted().format, 'Standard');
  assert.deepEqual(distances(), [17, 55]);
  await pickFormat('Unspecified format');
  assert.deepEqual(distances(), [17, 55]);
});

test('another crop or cultivar keeps the format while it offers it, and drops it otherwise', async () => {
  await openCrop();
  await pickFormat('Standard');
  await pickCultivar('planting-cultivar', 'Cuore di bue');
  assert.deepEqual([planted().cultivarId, planted().format], ['heart', 'Standard']);
  await pickFormat('Grafted');
  await pickCultivar('planting-cultivar', 'San Marzano');
  assert.deepEqual([planted().cultivarId, 'format' in planted()], ['marzano', false], 'Tomato has no grafted plants');
  await pickFormat('Standard');
  await pickCrop('planting-crop', 'Pepper');
  assert.deepEqual([planted().id, planted().format], ['pepper', 'Standard']);
  assert.deepEqual(offeredFormats(), ['Unspecified format', 'Standard']);
  await pickCrop('planting-crop', 'Carrot');
  assert.deepEqual([planted().id, 'format' in planted()], ['carrot', false]);
});

test('the format field of a crop with no formats is disabled and says why', async () => {
  await openCrop();
  assert.equal(formats().disabled, false);
  await pickCrop('planting-crop', 'Carrot');
  assert.equal(formats().disabled, true);
  assert.deepEqual(offeredFormats(), ['No formats in the catalogue']);
});

test('a format the catalogue no longer lists stays on the area as a saved reference', async () => {
  await openCrop();
  await pickFormat('F1');
  globalThis.__fixture.catalogue.crops.find((item) => item.id === 'type-a').formats = ['Standard'];
  await readAgain();
  assert.equal(planted().format, 'F1');
  assert.deepEqual(offeredFormats(), ['Unspecified format', 'F1 (saved reference)', 'Standard']);
  assert.equal(formats().value, 'F1');
  await pickFormat('Standard');
  assert.deepEqual(offeredFormats(), ['Unspecified format', 'Standard']);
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

test('in Italian, a crop, a cultivar and a format that left the catalogue are named as saved references', async () => {
  await openCrop(undefined, { locale: 'it' });
  await pickCultivar('planting-cultivar', 'San Marzano');
  await pickFormat('F1');
  const data = globalThis.__fixture.catalogue;
  data.cultivars = [];
  data.crops.find((item) => item.id === 'type-a').formats = ['Standard'];
  await readAgain();
  assert.equal(cultivars().selectedOptions[0].textContent, 'San Marzano (riferimento salvato)');
  assert.deepEqual(offeredFormats(), ['Tipologia non specificata', 'F1 (riferimento salvato)', 'Standard']);
  data.crops = [];
  await readAgain();
  assert.equal(input().value, 'Tomato (riferimento salvato)');
  assert.match(document.body.textContent, /Nessuna coltura disponibile nel catalogo\./);
});

// On a phone, the fields of the area that grows Tomato, and the page of crops its crop field opens.
async function openCropsOnPhone() {
  await openCrop();
  await selectArea();
  await click('Edit area');
}

const cropsPage = () => [...document.querySelectorAll('dialog[open]')].at(-1);
const cropRows = () => [...cropsPage().querySelectorAll('ul button')].map((row) => row.textContent);

test('on a phone the crops fill the screen under a search, with the one planted marked', async (t) => {
  t.after(emulatePhone());
  await openCropsOnPhone();
  assert.equal(input().readOnly, true, 'no keyboard before the search is asked for');
  await press();
  assert.equal(cropsPage().querySelector('h2').textContent, 'Crop');
  assert.ok(shownAsPage(cropsPage()));
  assert.deepEqual(cropRows(), ['CarrotApiaceae', 'PepperSolanaceae', 'TomatoSolanaceae']);
  assert.equal(cropsPage().querySelector('[aria-current="true"]').textContent, 'TomatoSolanaceae');
  await type('planting-crop-search', 'pep');
  assert.deepEqual(cropRows(), ['PepperSolanaceae']);
});

test('on a phone choosing a crop goes back to the fields of the area, where its cultivar is chosen', async (t) => {
  t.after(emulatePhone());
  await openCropsOnPhone();
  await press();
  await type('planting-crop-search', 'pep');
  await act(async () => cropsPage().querySelector('ul button').click());
  assert.equal(planted().id, 'pepper');
  assert.equal(input().value, 'Pepper');
  assert.ok(button('Edit area') || document.getElementById('area-kind'), 'the area’s fields are back');
  await pickCultivar('planting-cultivar', 'Émeraude');
  assert.equal(planted().cultivarId, 'emerald');
});
