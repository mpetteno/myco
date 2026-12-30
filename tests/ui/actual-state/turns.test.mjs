/*
 * The turns of the garden's drafts drawn in Actual state: an area a draft plants a part at a time
 * shows its turns on the recorded garden, on its bed and in the bed's summary, on a computer and
 * on a phone, whose line of the area has the sign before its name (on a drawing the sign is the
 * drawing's own: focused-canvas.test.mjs); an area no draft plants in turns shows none; and what
 * Actual state saves has none.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  act,
  addDays,
  calendar,
  canvasProps,
  change,
  click,
  day,
  draft,
  draftAction,
  editDraft,
  emulatePhone,
  f,
  field,
  garden,
  inspectAction,
  move,
  open,
  record,
  submit,
  switchPage,
  visible,
} from '../../support/ui/workspace.mjs';

const TURNS = { turns: 3 };

const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0'] });

const planted = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };

// The garden as a draft holds it: the same area, in turns when `succession` says them.
const drafted = (succession) => ({
  ...garden,
  beds: [{ ...garden.beds[0], areaPlan: patternPlan(succession ? { ...area, succession } : area) }],
});

// A garden recorded yesterday with one planted area, and a draft that plants it as `succession` says.
const recordedWith = (succession, values = {}) => ({
  records: [record('plants', addDays(day(), -1), planted)],
  drafts: [draft('draft-a', 'Spring', drafted(succession))],
  ...values,
});

const gardenArea = () => canvasProps('garden').beds[0].areaPlan.areas[0];
const bedArea = () => canvasProps().plan.areas[0];
const turnsSection = (label = 'Turns') => visible(`section[aria-label="${label}"]`)[0];

async function inspectBed() {
  await click('Select fixture bed');
  await click('Inspect bed');
}

test('an area that an open draft plants in turns shows them on the recorded garden, on its bed and in the summaries', async () => {
  await open(recordedWith(TURNS));
  assert.deepEqual(gardenArea().succession, TURNS);
  assert.deepEqual(gardenArea().occupiedPlantPositions, ['0:0:0'], 'the plants are the recorded ones');
  await click('Select fixture bed');
  await click('Bed summary');
  assert.match(turnsSection().textContent, /^TurnsArea 1 · Type APlanted in 3 turns$/);
  await click('Inspect bed');
  assert.deepEqual(bedArea().succession, TURNS);
  assert.equal(canvasProps().mode.recorded, true, 'the drawing numbers the turns on every place');
  assert.match(turnsSection().textContent, /^TurnsArea 1 · Type APlanted in 3 turns$/);
  await act(async () => canvasProps().selection.onSelect(area.id));
  const details = visible('dl').find((list) => /Planted in 3 turns/.test(list.textContent));
  assert.ok(details, 'the details of the selected area say its turns');
  assert.equal(f().gardenTurnsReads, 1);
});

test('an area that no draft plants in turns shows none', async () => {
  await open(recordedWith(undefined));
  assert.equal(gardenArea().succession, undefined);
  await inspectBed();
  assert.equal(bedArea().succession, undefined);
  assert.equal(turnsSection(), undefined);
  assert.doesNotMatch(document.body.textContent, /↻|Planted in/);
});

test('a garden without drafts asks for no turns', async () => {
  await open({ records: [record('plants', addDays(day(), -1), planted)], drafts: [] });
  assert.equal(gardenArea().succession, undefined);
  assert.equal(f().gardenTurnsReads, undefined);
});

test('the turns are read again when a draft has changed, once Actual state shows again', async () => {
  await open(recordedWith(TURNS));
  assert.equal(f().gardenTurnsReads, 1);
  await editDraft();
  await move(100);
  assert.equal(f().gardenTurnsReads, 1, 'a hidden Actual state reads nothing');
  await switchPage('actualState');
  assert.equal(f().gardenTurnsReads, 2);
  assert.deepEqual(gardenArea().succession, TURNS);
});

test('the turns leave with the draft that plants them', async () => {
  await open(recordedWith(TURNS));
  await editDraft();
  await draftAction('Delete draft');
  await submit();
  assert.equal(f().drafts.length, 0);
  if (visible('section[aria-label="Drafts"]').length) await switchPage('actualState');
  assert.equal(gardenArea().succession, undefined);
});

test('a correction of the recorded garden opens and saves it without the turns', async () => {
  await open(recordedWith(TURNS));
  assert.deepEqual(gardenArea().succession, TURNS);
  await inspectAction('Correct record');
  assert.ok(visible('[data-editor-mode="correction"]')[0]);
  assert.equal(gardenArea().succession, undefined, 'the correction starts from the record as it is recorded');
  await move(125);
  await click('Save correction');
  await submit();
  const [saved] = f().records;
  assert.equal(saved.scene.beds[0].xCm, 125);
  assert.doesNotMatch(JSON.stringify(saved), /succession/);
  assert.deepEqual(gardenArea().succession, TURNS, 'Actual state still draws them');
});

test('work added from Actual state is sent without the turns', async () => {
  await open(recordedWith(TURNS));
  await inspectBed();
  await calendar();
  await click('Add activity');
  await change(field('Title'), 'Put up the nets');
  await submit();
  await act(async () => {});
  assert.equal(f().addWrites.length, 1);
  assert.doesNotMatch(JSON.stringify(f().addWrites), /succession/);
  assert.doesNotMatch(JSON.stringify(f().records), /succession/);
  assert.doesNotMatch(JSON.stringify(f().activities), /succession/);
});

test('on a phone the bed of the recap says the turns of its area', async (t) => {
  t.after(emulatePhone());
  await open(recordedWith(TURNS));
  await click('Herbs');
  assert.match(turnsSection().textContent, /^TurnsArea 1 · Type APlanted in 3 turns$/);
  const summary = visible('summary').find((item) => item.textContent.includes('Area 1'));
  await act(async () => summary.click());
  assert.match(summary.parentElement.textContent, /TurnsPlanted in 3 turns/);
});

test('on a phone the map of a bed draws the turns of its area', async (t) => {
  t.after(emulatePhone());
  await open(recordedWith(TURNS));
  await click('Herbs');
  await click('View bed map');
  assert.deepEqual(bedArea().succession, TURNS);
  assert.equal(canvasProps().mode.recorded, true);
});

// The folded line of the first area of the bed a phone shows: its number, then its name.
const areaLine = () => visible('summary').find((item) => item.textContent.startsWith('Area 1'));

test('on a phone the line of an area planted in turns has the sign of the drawings before its name', async () => {
  const restore = emulatePhone();
  try {
    await open(recordedWith(TURNS));
    await click('Herbs');
    assert.equal(areaLine().textContent, 'Area 1↻\u00a0Type A');
    assert.equal(areaLine().querySelector('[aria-hidden="true"]').textContent, '↻\u00a0', 'a sign, read by no reader');
  } finally {
    restore();
  }
});

test('on a phone the line of an area planted at once has no sign', async () => {
  const restore = emulatePhone();
  try {
    await open(recordedWith(undefined));
    await click('Herbs');
    assert.equal(areaLine().textContent, 'Area 1Type A');
  } finally {
    restore();
  }
});

test('in Italian the summary of the bed says the turns', async () => {
  await open(recordedWith({ turns: 2, turned: true }, { locale: 'it' }));
  assert.deepEqual(gardenArea().succession, { turns: 2, turned: true });
  await click('Select fixture bed');
  await click('Esamina proda');
  assert.match(turnsSection('Turni').textContent, /^TurniArea 1 · Type AA scalare in 2 turni$/);
});
