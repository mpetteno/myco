/*
 * Spent plants in a draft: the bed editor shows the marks the recorded garden has, and its tool
 * that removes plants takes out all the plants of the areas chosen or only those that stand dead
 * or at the end of their cycle, in one change that Undo takes back.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  act,
  addDays,
  button,
  canvasProps,
  change,
  click,
  day,
  draft,
  editDraft,
  emulatePhone,
  f,
  garden,
  open,
  openDialogs,
  record,
} from '../../support/ui/workspace.mjs';

// Two rows of three plants side by side. In the first, one plant died and one came to the end of its cycle.
const row = (id, xCm, values = {}) =>
  patternArea('single', { id, xCm, widthCm: 50, lengthCm: 100, rowCount: 1, ...values });

const [first, second, third] = ['0:0:0', '0:0:1', '0:0:2'];
const marks = { [first]: 'dead', [second]: 'finished' };
const gardenOf = (...areas) => ({ ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(...areas) }] });

// A garden recorded yesterday with the marks of `spent` in its first area, and a draft of it that has none.
function recordedWith(spent, locale) {
  const recorded = gardenOf(row('a', 0, { spentPlantPositions: spent }), row('b', 50));
  return {
    garden: recorded,
    drafts: [draft('draft-a', 'Autumn', gardenOf(row('a', 0), row('b', 50)))],
    records: [record('current', addDays(day(), -1), recorded)],
    locale,
  };
}

// The bed of the draft open in its editor; `words` are what leads there in the language of `locale`.
async function openBed(spent = marks, { locale, words = ['Go to draft', 'Back to garden', 'Edit bed'] } = {}) {
  const [goTo, back, edit] = words;
  await open(recordedWith(spent, locale));
  await editDraft('draft-a', goTo);
  if (button(back)) await click(back);
  await click('Select fixture bed');
  await click(edit);
}

const tap = (id) => act(async () => canvasProps().selection.onSelect(id, { openDetails: true }));
const chosen = () => canvasProps().selection.chosenIds;
const saved = () => f().drafts[0].document.beds[0].areaPlan.areas;
const drawn = (id) => canvasProps().plan.areas.find((area) => area.id === id);
const which = () => document.getElementById('shared-clearing-plants');

test('the draft shows the marks of the recorded garden without keeping any itself', async () => {
  await openBed();
  assert.deepEqual(drawn('a').spentPlantPositions, marks, 'the draft shows the marks of the recorded garden');
  assert.equal(saved()[0].spentPlantPositions, undefined, 'and keeps none itself');
});

test('the tool asks which plants to take out once an area chosen has spent plants', async () => {
  await openBed();
  await click('Remove the plants');
  await tap('b');
  assert.equal(which(), null, 'nothing to ask while no area chosen has spent plants');
  await tap('a');
  assert.equal(which().value, 'all');
});

// Both areas chosen in the tool that removes plants, and only the spent ones asked for.
async function chooseSpent() {
  await openBed();
  await click('Remove the plants');
  await tap('b');
  await tap('a');
  await change(which(), 'spent');
}

test('asked for the spent plants alone, the tool leaves out an area that has none and counts them', async () => {
  await chooseSpent();
  assert.deepEqual(chosen(), ['a'], 'an area without spent plants is left out');
  assert.match(document.body.textContent, /No plant dead or at the end of its cycle/);
  assert.match(document.body.textContent, /Takes out 2 plants · 1 dead · 1 at end of cycle/);
});

test('only the plants that stand dead or at the end of their cycle are taken out', async () => {
  await chooseSpent();
  await click('Remove 2 plants');
  assert.deepEqual(saved()[0].removedPlantPositions, [first, second]);
  assert.deepEqual([saved()[0].kind, saved()[1].removedPlantPositions], ['rows', undefined]);
  assert.equal(drawn('a').spentPlantPositions, undefined, 'their places are empty on the drawing');
  assert.equal(chosen(), undefined);
});

test('Undo puts back the spent plants that were taken out', async () => {
  await chooseSpent();
  await click('Remove 2 plants');
  await click('Undo');
  assert.equal(saved()[0].removedPlantPositions, undefined);
  assert.deepEqual(drawn('a').spentPlantPositions, marks);
});

// Both areas chosen in the tool, where every plant of the first is spent.
async function chooseAllSpent() {
  await openBed({ ...marks, [third]: 'dead' });
  await click('Remove the plants');
  await tap('a');
  await tap('b');
}

test('all the plants of the areas chosen can still go', async () => {
  await chooseAllSpent();
  assert.equal(button('Remove the plants from 2 areas').disabled, false);
});

test('an area whose plants are all spent is cleared whole', async () => {
  await chooseAllSpent();
  await change(which(), 'spent');
  await click('Remove 3 plants');
  assert.deepEqual(
    saved().map(({ kind }) => kind),
    ['unplanted', 'rows'],
  );
});

test('on a phone, the tool opens as a sheet with its areas listed, where the spent plants are taken out', async (t) => {
  t.after(emulatePhone());
  await open(recordedWith(marks));
  await click('Drafts');
  await click('Go to draft');
  await click('Select fixture bed');
  await click('Edit bed');
  await click('Remove the plants');
  await tap('a');
  await tap('b');
  await click('Remove the plants from 2 areas');
  assert.deepEqual(openDialogs(), ['Remove the plants']);
  const areas = [...document.querySelectorAll('dialog[open] details')].find((list) =>
    list.querySelector('summary').textContent.startsWith('Areas'),
  );
  assert.equal(areas.open, true, 'a phone has the drawing under the sheet');
  await change(which(), 'spent');
  await click('Remove 2 plants');
  assert.deepEqual(saved()[0].removedPlantPositions, [first, second]);
  assert.deepEqual(openDialogs(), []);
});

test('in Italian, the tool counts the plants it takes out and how they stand', async () => {
  await openBed(marks, { locale: 'it', words: ['Vai alla bozza', 'Torna all’orto', 'Modifica proda'] });
  await click('Rimuovi le piante');
  await tap('a');
  await change(which(), 'spent');
  assert.match(document.body.textContent, /Toglie 2 piante · 1 morta · 1 a fine ciclo/);
  assert.ok(button('Rimuovi 2 piante'));
});
