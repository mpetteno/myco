/*
 * A sheet that holds a form with changes asks before it closes: Escape, a press outside, its X
 * and the phone's back arrow open the leave prompt, and only a form inside that sheet is asked
 * about. A form without changes closes at once, and so does the form's own Cancel. Garden settings
 * is a sheet on a phone only: its side panel on a computer does not ask.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { pickCrop } from '../../support/ui/dom.mjs';
import {
  act,
  agenda,
  button,
  calendar,
  canvasProps,
  change,
  click,
  day,
  documentOf,
  editDraft,
  emulatePhone,
  escape,
  f,
  field,
  garden,
  open,
  openDialogs,
  pressOutside,
  record,
  addDays,
  switchPage,
  switchView,
  settled,
  travel,
  visible,
} from '../../support/ui/workspace.mjs';

const prompt = 'Unsaved changes';
const leaveFailed = 'Unable to leave. Check the form and save again, or stay to continue editing.';

const crop = patternArea('single').pattern.crop;

const activity = {
  id: 'plan',
  gardenId: garden.id,
  bedId: '',
  activityType: 'care',
  plannedDate: '2026-02-05',
  title: 'Water the garden',
  notes: '',
  version: 1,
  order: 1,
  status: 'planned',
  plannedSnapshot: documentOf(garden),
};

async function openRecordDialog(t) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-02-05T12:00:00Z') });
  await open({ records: [record('first', '2026-01-02')], activities: [activity] });
  await calendar();
  await act(async () => agenda()[0].click());
  await click('Record done');
}

async function openOutcomeForm() {
  const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0'] });
  const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({ records: [record('plants', addDays(day(), -1), recorded)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  await act(async () => canvasProps().selection.onSelect(area.id));
  await click('Select plants');
  await click('Select all');
  await click('Mark dead');
}

test('Escape in the record dialog with a changed day asks before it closes', async (t) => {
  await openRecordDialog(t);
  await change(field('Date'), '2026-02-03');
  await escape();
  assert.deepEqual(openDialogs(), ['Record done', prompt]);
  await click('Stay');
  assert.deepEqual(openDialogs(), ['Record done']);
  assert.equal(field('Date').value, '2026-02-03');

  await escape();
  await click('Discard and leave');
  assert.deepEqual(openDialogs(), []);
});

test('a sheet whose form has no changes closes on Escape, and Cancel closes a changed one at once', async (t) => {
  await openRecordDialog(t);
  await escape();
  assert.deepEqual(openDialogs(), []);

  await click('Record done');
  await change(field('Date'), '2026-02-03');
  await click('Cancel');
  assert.deepEqual(openDialogs(), []);
});

test('a press outside the record dialog and its X ask too', async (t) => {
  await openRecordDialog(t);
  await change(field('Date'), '2026-02-03');
  await pressOutside();
  assert.deepEqual(openDialogs(), ['Record done', prompt]);
  await click('Stay');
  await click('Close');
  assert.deepEqual(openDialogs(), ['Record done', prompt]);
});

test('a sheet the browser closes on a second Escape opens again and asks', async (t) => {
  await openRecordDialog(t);
  await change(field('Date'), '2026-02-03');
  const sheet = document.querySelector('dialog[open]');
  // What Chromium does on a second Escape, even though the sheet cancelled the first.
  await act(async () => {
    sheet.close();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  assert.equal(sheet.open, true);
  assert.deepEqual(openDialogs(), ['Record done', prompt]);
  assert.equal(field('Date').value, '2026-02-03');
});

test('Escape in the harvest and loss form asks, and Discard empties the form for the next opening', async () => {
  await openOutcomeForm();
  await change(field('Comment'), 'Lost to frost.');
  await escape();
  assert.deepEqual(openDialogs(), ['Mark dead', prompt]);
  await click('Stay');
  assert.equal(field('Comment').value, 'Lost to frost.');

  await escape();
  await click('Discard and leave');
  assert.deepEqual(openDialogs(), []);
  await click('Mark dead');
  assert.equal(field('Comment').value, '');
});

test('Escape in the seedbed loss form with a typed count asks before it closes', async () => {
  const sown = {
    id: 'sowing',
    activityId: 'sowing',
    order: 1,
    date: '2026-03-01',
    notes: '',
    kind: 'seedbed_sowing',
    changes: [{ crop, sown: 6, transplanted: 0, lost: 0, discarded: 0 }],
  };
  await open({ seedbedEvents: [sown], records: [] });
  await switchPage('actualState');
  await switchView('seedbed');
  await click('Record loss or discard');
  await change(field('Crop'), crop.id);
  await change(field('Lost'), '2');
  await escape();
  assert.equal(openDialogs().at(-1), prompt);
  await click('Stay');
  assert.equal(field('Lost').value, '2');
});

test('Escape in the manual sowing form with a typed quantity asks before it closes', async () => {
  const family = { id: 'family', name: 'Family', version: 1, notes: '', plantSpacingCm: 30, rowSpacingCm: 40 };
  const tomato = { ...family, id: 'tomato', familyId: family.id, name: 'Tomato' };
  await open({ catalogue: { families: [family], crops: [tomato], cultivars: [], rules: [] } });
  await editDraft();
  await click('Plan draft');
  await click('Seedbed planning');
  await click('Add manual sowing');
  await pickCrop('seedbed-crop', tomato.name);
  await change(document.getElementById('seedbed-manual-quantity'), '7');
  await escape();
  assert.equal(openDialogs().at(-1), prompt);
  await click('Stay');
  assert.equal(document.getElementById('seedbed-manual-quantity').value, '7');
});

test('Create garden with a typed name asks before its sheet closes, and Discard closes it', async () => {
  await open();
  await click('Choose garden. Current garden: Garden.');
  await click('Create another garden');
  assert.deepEqual(openDialogs(), ['Create garden']);
  await change(document.querySelector('dialog[open] input[id$="new-garden-name"]'), 'Orchard');
  await escape();
  assert.deepEqual(openDialogs(), ['Create garden', prompt]);
  await click('Stay');
  assert.equal(document.querySelector('dialog[open] input[id$="new-garden-name"]').value, 'Orchard');
  await escape();
  await click('Discard and leave');
  assert.deepEqual(openDialogs(), []);
});

test('Back to gardens from Create garden with a typed name asks first, and Stay keeps the form', async () => {
  const name = () => document.querySelector('dialog[open] input[id$="new-garden-name"]');
  await open();
  await click('Choose garden. Current garden: Garden.');
  await click('Create another garden');
  await change(name(), 'Orchard');
  await click('Back to gardens');
  assert.deepEqual(openDialogs(), ['Create garden', prompt]);
  await click('Stay');
  assert.equal(name().value, 'Orchard');
});

async function openPhoneSettings(t, section) {
  t.after(emulatePhone());
  await open();
  await click('Garden settings');
  await click(section);
}

test('on a phone, Rename garden with a changed name asks before it returns to the settings', async (t) => {
  await openPhoneSettings(t, 'Rename garden');
  const name = () => document.querySelector('dialog[open] input[id$="garden-identity-name"]');
  await change(name(), 'Orchard');
  await escape();
  assert.deepEqual(openDialogs(), ['Rename garden', prompt]);
  await click('Stay');
  assert.equal(name().value, 'Orchard');
  await click('Back to garden settings');
  assert.deepEqual(openDialogs(), ['Rename garden', prompt]);
  await click('Discard and leave');
  assert.deepEqual(openDialogs(), ['Garden settings']);
  await click('Rename garden');
  assert.equal(name().value, garden.name);
  await escape();
  assert.deepEqual(openDialogs(), ['Garden settings']);
  await escape();
  assert.deepEqual(openDialogs(), []);
});

test('on a phone, a second Back while the leave prompt saves leaves the prompt as it is, and a refused save says why', async (t) => {
  t.after(emulatePhone());
  await open();
  await click('Menu');
  await click('Catalogue');
  await click('Menu');
  await click('Gardens');
  await click('Garden settings');
  await click('Rename garden');
  await change(document.querySelector('dialog[open] input[id$="garden-identity-name"]'), 'Orchard');
  await settled();
  await travel(() => window.history.back());
  await settled();
  assert.deepEqual(openDialogs(), ['Rename garden', prompt]);
  let refuse;
  f().gardenRename = () => new Promise((_, reject) => (refuse = reject));
  await click('Save and leave');
  await settled();
  await travel(() => window.history.back());
  await settled();
  assert.equal(button('Stay').disabled, true, 'the prompt is still saving');
  await act(async () => refuse(Object.assign(new Error('refused'), { code: 'P0001' })));
  for (let turn = 0; turn < 10; turn++) await act(async () => {});
  assert.ok(
    visible('dialog[open] [role="alert"]').some((line) => line.textContent === leaveFailed),
    'the prompt says the leave failed',
  );
  assert.equal(window.location.pathname, '/g/garden-a');
});

test('the leave prompt says it is saving, and only for Save and leave', async (t) => {
  await openPhoneSettings(t, 'Rename garden');
  await change(document.querySelector('dialog[open] input[id$="garden-identity-name"]'), 'Orchard');
  await escape();
  let answer;
  f().gardenRename = () => new Promise((resolve) => (answer = resolve));
  await click('Save and leave');
  const inPrompt = () => [...visible('dialog[open]').at(-1).querySelectorAll('button')].map((item) => item.textContent);
  assert.deepEqual(inPrompt().slice(-3), ['Saving…', 'Discard and leave', 'Stay']);
  await act(async () => answer());
});

test('on a phone, Garden location with another region asks before it returns to the settings', async (t) => {
  await openPhoneSettings(t, 'Garden location');
  const region = () => document.querySelector('dialog[open] select[id$="garden-location-region"]');
  await change(region(), 'IT-25');
  await escape();
  assert.deepEqual(openDialogs(), ['Garden location', prompt]);
  await click('Discard and leave');
  assert.deepEqual(openDialogs(), ['Garden settings']);
});

test('on a computer, the Garden settings panel asks before a changed name is left, by Back or by Close', async () => {
  await open();
  await click('Garden settings');
  await click('Rename garden');
  await change(document.getElementById('garden-identity-name'), 'Orchard');
  await click('Back to garden settings');
  assert.deepEqual(openDialogs(), [prompt]);
  await click('Stay');
  assert.equal(document.getElementById('garden-identity-name').value, 'Orchard');
  await click('Close Garden settings');
  assert.deepEqual(openDialogs(), [prompt]);
  await click('Discard and leave');
  assert.deepEqual(openDialogs(), []);
  assert.equal(button('Close Garden settings'), undefined);
  assert.equal(document.activeElement, button('Garden settings'));
});
