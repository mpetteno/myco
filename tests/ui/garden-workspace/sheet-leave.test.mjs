/*
 * A sheet that holds a form with changes asks before it closes: Escape, a press outside, its X
 * and the phone's back arrow open the leave prompt, and only a form inside that sheet is asked
 * about. A form without changes closes at once, and so does the form's own Cancel.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  act,
  agenda,
  calendar,
  canvasProps,
  change,
  click,
  day,
  documentOf,
  editDraft,
  escape,
  field,
  garden,
  open,
  openDialogs,
  pressOutside,
  record,
  shiftDay,
  switchPage,
  switchView,
} from '../../support/ui/workspace.mjs';

const prompt = 'Unsaved changes';

const plant = patternArea('single').pattern.crop;

const task = {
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
  await open({ historyEvents: [record('first', '2026-01-02')], tasks: [task] });
  await calendar();
  await act(async () => agenda()[0].click());
  await click('Record done');
}

async function openOutcomeForm() {
  const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0'] });
  const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({ historyEvents: [record('plants', shiftDay(day(), -1), recorded)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  await act(async () => canvasProps().selection.onSelect(area.id));
  await click('Select plants');
  await click('Select all');
  await click('Mark dead');
}

test(
  'Escape in the record dialog with a changed day asks before it closes',
  { todo: 'red: a sheet closes without asking about the form in it (Stage 5)' },
  async (t) => {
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
  },
);

test('a sheet whose form has no changes closes on Escape, and Cancel closes a changed one at once', async (t) => {
  await openRecordDialog(t);
  await escape();
  assert.deepEqual(openDialogs(), []);

  await click('Record done');
  await change(field('Date'), '2026-02-03');
  await click('Cancel');
  assert.deepEqual(openDialogs(), []);
});

test(
  'a press outside the record dialog and its X ask too',
  { todo: 'red: a sheet closes without asking about the form in it (Stage 5)' },
  async (t) => {
    await openRecordDialog(t);
    await change(field('Date'), '2026-02-03');
    await pressOutside();
    assert.deepEqual(openDialogs(), ['Record done', prompt]);
    await click('Stay');
    await click('Close');
    assert.deepEqual(openDialogs(), ['Record done', prompt]);
  },
);

test(
  'a sheet the browser closes on a second Escape opens again and asks',
  { todo: 'red: a sheet closes without asking about the form in it (Stage 5)' },
  async (t) => {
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
  },
);

test(
  'Escape in the harvest and loss form asks, and Discard empties the form for the next opening',
  { todo: 'red: a sheet closes without asking about the form in it (Stage 5)' },
  async () => {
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
  },
);

test(
  'Escape in the seedbed loss form with a typed count asks before it closes',
  { todo: 'red: a sheet closes without asking about the form in it (Stage 5)' },
  async () => {
    const sown = {
      id: 'sowing',
      taskId: 'sowing',
      order: 1,
      date: '2026-03-01',
      notes: '',
      kind: 'seedbed_sowing',
      changes: [{ crop: plant, sown: 6, transplanted: 0, lost: 0, discarded: 0 }],
    };
    await open({ seedbedEvents: [sown], historyEvents: [] });
    await switchPage('inspect');
    await switchView('seedbed');
    await click('Record loss or discard');
    await change(field('Crop'), plant.id);
    await change(field('Lost'), '2');
    await escape();
    assert.equal(openDialogs().at(-1), prompt);
    await click('Stay');
    assert.equal(field('Lost').value, '2');
  },
);

test(
  'Escape in the manual sowing form with a typed quantity asks before it closes',
  { todo: 'red: a sheet closes without asking about the form in it (Stage 5)' },
  async () => {
    const family = { id: 'family', name: 'Family', version: 1, notes: '', plantSpacingCm: 30, rowSpacingCm: 40 };
    const tomato = { ...family, id: 'tomato', familyId: family.id, name: 'Tomato' };
    await open({ catalogue: { families: [family], plants: [tomato], cultivars: [], rules: [], isAdmin: false } });
    await editDraft();
    await click('Plan draft');
    await click('Seedbed planning');
    await click('Add manual sowing');
    await change(document.getElementById('seedbed-crop'), tomato.id);
    await change(document.getElementById('seedbed-manual-quantity'), '7');
    await escape();
    assert.equal(openDialogs().at(-1), prompt);
    await click('Stay');
    assert.equal(document.getElementById('seedbed-manual-quantity').value, '7');
  },
);

test(
  'Create garden with a typed name asks before its sheet closes, and Discard closes it',
  { todo: 'red: a sheet closes without asking about the form in it (Stage 5)' },
  async () => {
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
  },
);
