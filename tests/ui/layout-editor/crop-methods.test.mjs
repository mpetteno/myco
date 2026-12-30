/*
 * How each crop of a row area goes in, chosen in the bed editor of a draft: a field under each
 * crop switches it between transplanting and sowing in place, in the draft's seedbed, which
 * Plan draft reads too. A crop that stands in the garden as recorded has no such field.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import { pickCrop } from '../../support/ui/dom.mjs';
import {
  act,
  canvasProps,
  choose,
  click,
  emulatePhone,
  fieldNotes,
  latestPlan,
  mixedOptions,
  openBed,
} from '../../support/ui/layout-editor.mjs';

const link = (cropKey) => ({ bedId: 'bed-a', areaId: 'area-a', cropKey, transplantOnly: true });
const transplanted = (...cropKeys) => ({ links: cropKeys.map(link), manual: [] });
const mixed = (values = {}) => ({ ...bed, areaPlan: patternPlan(patternArea('alternating', values)) });
const linked = () => (globalThis.__fixture.saves.at(-1).seedbed?.links ?? []).map(({ cropKey }) => cropKey);
const method = (id) => document.getElementById(id)?.value;

test('each crop of alternating rows is transplanted or sown in place by its own field', async () => {
  await openBed(mixed(), { seedbed: transplanted('crop-a', 'crop-b') });
  assert.deepEqual([method('pattern-method-a'), method('pattern-method-b')], ['transplant', 'transplant']);
  assert.deepEqual(fieldNotes('pattern-method-a'), []);
  await choose('pattern-method-a', 'direct');
  assert.deepEqual(linked(), ['crop-b']);
  assert.deepEqual([method('pattern-method-a'), method('pattern-method-b')], ['direct', 'transplant']);
  assert.match(fieldNotes('pattern-method-a')[0], /Sown along the rows of this crop/);
  const saves = globalThis.__fixture.saves.length;
  await choose('pattern-method-a', 'direct');
  assert.equal(globalThis.__fixture.saves.length, saves, 'the same choice changes nothing');
  await choose('pattern-method-a', 'transplant');
  assert.deepEqual(linked(), ['crop-b', 'crop-a']);
  assert.equal(method('pattern-method-a'), 'transplant');
});

test('an area in turns is planted at once when its last transplanted crop is sown, and Undo brings the turns back', async () => {
  await openBed(mixed({ succession: { turns: 2 } }), { seedbed: transplanted('crop-a', 'crop-b') });
  assert.match(fieldNotes('pattern-method-a')[0], /Turns are for seedlings/);
  await choose('pattern-method-a', 'direct');
  assert.deepEqual(latestPlan().areas[0].succession, { turns: 2 }, 'the other crop is still transplanted');
  await choose('pattern-method-b', 'direct');
  assert.deepEqual(linked(), []);
  assert.equal(latestPlan().areas[0].succession, undefined);
  assert.equal(document.getElementById('planting-in-turns').checked, false);
  await click('Undo');
  assert.deepEqual(latestPlan().areas[0].succession, { turns: 2 });
  assert.deepEqual(linked(), ['crop-a', 'crop-b'], 'in turns its crops are transplanted');
});

test('a crop newly chosen joins as a transplant, whatever the one before it was', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows({ id: 'area-a' })) }, mixedOptions());
  assert.equal(method('planting-method'), 'direct', 'a crop the draft has without a link is sown in place');
  await pickCrop('planting-crop', 'Type B');
  assert.deepEqual(linked(), ['type-b']);
  assert.equal(method('planting-method'), 'transplant');
});

test('a crop that stands in the garden has no method to choose, until a place of its area is planted again', async () => {
  const strip = (values = {}) => rows({ id: 'area-a', rowDirection: 'width', rowCount: 1, ...values });
  const harvested = { ...bed, areaPlan: areaPlan(strip({ occupiedPlantPositions: ['0:0:0'] })) };
  await openBed(harvested, { recordedBeds: [harvested] });
  assert.equal(document.getElementById('planting-crop').value, 'Type A');
  assert.equal(document.getElementById('planting-method'), null);
  await act(async () => canvasProps().selection.onSelect(null));
  await click('Plant empty places again');
  await click('All the empty places');
  await click('Plant 2 places again');
  await act(async () => canvasProps().selection.onSelect('area-a'));
  assert.equal(method('planting-method'), 'transplant', 'a seedling goes in an empty place');
  await choose('planting-method', 'direct');
  assert.deepEqual(linked(), []);
  assert.equal(method('planting-method'), 'direct', 'the field stays to switch it back');
});

test('on a phone the method is among the fields of the area, in Italian', async () => {
  const restore = emulatePhone();
  try {
    await openBed(mixed(), { locale: 'it', seedbed: transplanted('crop-a', 'crop-b') });
    await click('Modifica area');
    assert.ok(document.querySelector('dialog[open]'));
    const label = document.querySelector('label[for="pattern-method-b"]');
    assert.match(label.textContent, /^Come si pianta/);
    assert.deepEqual(
      [...document.getElementById('pattern-method-b').options].map((option) => option.textContent),
      ['Trapianto', 'Semina diretta'],
    );
    await choose('pattern-method-b', 'direct');
    assert.deepEqual(linked(), ['crop-a']);
    assert.match(fieldNotes('pattern-method-b')[0], /Si semina lungo le file di questa coltura/);
  } finally {
    restore();
  }
});
