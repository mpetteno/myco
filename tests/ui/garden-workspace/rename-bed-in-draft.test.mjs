/*
 * Renaming a bed from the garden map of a draft: a recorded bed takes the name everywhere, and a
 * bed only the draft has takes it there. Actual state's own rename is tested in
 * tests/ui/actual-state/rename-bed.test.mjs.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addDays,
  button,
  canvasProps,
  change,
  click,
  currentForm,
  day,
  draft,
  editDraft,
  f,
  field,
  garden,
  open,
  record,
  submit,
  visible,
} from '../../support/ui/workspace.mjs';

const recorded = () => record('current', addDays(day(), -1));
const draftBed = () => f().drafts[0].document.beds[0];

async function openDraft(options) {
  await open({ drafts: [draft('draft-a', 'Spring')], ...options });
  await editDraft();
  if (button('Back to garden')) await click('Back to garden');
  await click('Select fixture bed');
}

// The bed open in the bed editor, on its settings.
async function openSettings(options) {
  await openDraft(options);
  await click('Edit bed');
  await click('Settings');
}

async function type(id, value) {
  await change(document.getElementById(id), value);
}

async function rename(name) {
  await click('Rename bed');
  await change(field('Name'), name);
  await submit();
}

test('a bed only the draft has takes its name there', async () => {
  await openDraft({ records: [] });
  await click('Rename bed');
  assert.match(currentForm().textContent, /not recorded yet/);
  await change(field('Name'), '  Salad bed ');
  await submit();
  assert.equal(currentForm(), undefined);
  assert.equal(canvasProps('garden').beds[0].name, 'Salad bed');
  assert.equal(draftBed().name, 'Salad bed');
  assert.equal(f().bedRenames, undefined);
});

test('Undo takes back the name given to a bed only the draft has', async () => {
  await openDraft({ records: [] });
  await rename('  Salad bed ');
  await click('Undo');
  assert.equal(draftBed().name, garden.beds[0].name);
});

test('a recorded bed renamed in a draft takes the name in the recorded garden too', async () => {
  await openDraft({ records: [recorded()] });
  await rename('Salad bed');
  assert.equal(currentForm(), undefined);
  assert.equal(canvasProps('garden').beds[0].name, 'Salad bed');
  assert.equal(draftBed().name, 'Salad bed');
  assert.equal(f().records[0].scene.beds[0].name, 'Salad bed');
});

test('a recorded bed renamed in a draft records no work', async () => {
  await openDraft({ records: [recorded()] });
  await rename('Salad bed');
  assert.equal(f().records.length, 1);
  assert.equal(f().activities?.length ?? 0, 0);
});

test('a recorded bed the draft calls something else takes the new name in both', async () => {
  const other = draft('draft-a', 'Spring');
  const [bed] = other.document.beds;
  other.document = { ...other.document, beds: [{ ...bed, name: 'Draft name' }] };
  await openDraft({ records: [recorded()], drafts: [other] });
  await rename('Salad bed');
  assert.equal(draftBed().name, 'Salad bed');
  assert.equal(f().records[0].scene.beds[0].name, 'Salad bed');
});

test('a rename that cannot be saved stays in the dialog and leaves the draft as it was', async () => {
  await openDraft({ records: [recorded()] });
  f().losing('saveBedName');
  await rename('Salad bed');
  assert.match(currentForm().textContent, /Could not connect\. Check your connection and try again\./);
  assert.equal(canvasProps('garden').beds[0].name, garden.beds[0].name);
  await submit();
  assert.equal(currentForm(), undefined);
  assert.equal(canvasProps('garden').beds[0].name, 'Salad bed');
});

// A rename sent from a draft whose recorded garden someone else has changed since it was read.
async function renameOverChange() {
  await openDraft({ records: [recorded()] });
  const [stored] = f().records;
  f().records = [{ ...stored, version: 2 }];
  await rename('Salad bed');
}

test('a garden someone else changed is read again from the dialog of a draft', async () => {
  await renameOverChange();
  assert.match(currentForm().textContent, /Someone changed this/);
  await click('Reload');
  assert.equal(currentForm(), undefined);
  assert.equal(canvasProps('garden').beds[0].name, garden.beds[0].name);
});

test('a rename goes through once the garden someone else changed was read again', async () => {
  await renameOverChange();
  await click('Reload');
  await rename('Salad bed');
  assert.equal(canvasProps('garden').beds[0].name, 'Salad bed');
});

test('the name in the settings of a recorded bed goes everywhere, and a size saved with it stays in the draft', async () => {
  await openSettings({ records: [recorded()] });
  const { widthCm } = garden.beds[0];
  await type('bed-name', ' Salad bed ');
  await type('bed-width', String(widthCm + 5));
  await click('Save bed');
  assert.deepEqual([draftBed().name, draftBed().widthCm], ['Salad bed', widthCm + 5]);
  const [bed] = f().records[0].scene.beds;
  assert.deepEqual([bed.name, bed.widthCm], ['Salad bed', widthCm]);
  assert.equal(document.getElementById('bed-name').value, 'Salad bed');
  assert.equal(f().bedRenames.length, 1);
});

test('the settings of a bed the draft calls something else keep the size saved with its new name', async () => {
  const other = draft('draft-a', 'Spring');
  const [bed] = other.document.beds;
  other.document = { ...other.document, beds: [{ ...bed, name: 'Draft name' }] };
  await openSettings({ records: [recorded()], drafts: [other] });
  await type('bed-name', 'Salad bed');
  await type('bed-width', String(bed.widthCm + 5));
  await click('Save bed');
  assert.deepEqual([draftBed().name, draftBed().widthCm], ['Salad bed', bed.widthCm + 5]);
  assert.equal(f().records[0].scene.beds[0].name, 'Salad bed');
});

// A name typed in the settings of a recorded bed, saved while the answer is lost.
async function nameNotSaved() {
  await openSettings({ records: [recorded()] });
  f().losing('saveBedName');
  await type('bed-name', 'Salad bed');
  await click('Save bed');
}

test('a name the settings cannot save stays in its field with the reason', async () => {
  await nameNotSaved();
  assert.match(document.body.textContent, /Could not connect\. Check your connection and try again\./);
  assert.equal(document.getElementById('bed-name').value, 'Salad bed');
  assert.equal(visible('h1')[0].textContent, garden.beds[0].name);
});

test('a name the settings could not save is saved when Save bed is pressed again', async () => {
  await nameNotSaved();
  await click('Save bed');
  assert.equal(visible('h1')[0].textContent, 'Salad bed');
  assert.equal(draftBed().name, 'Salad bed');
  assert.doesNotMatch(document.body.textContent, /Could not connect/);
});

test('the settings of a bed only the draft has save its name there', async () => {
  await openSettings({ records: [] });
  await type('bed-name', 'Salad bed');
  await click('Save bed');
  assert.equal(draftBed().name, 'Salad bed');
  assert.equal(f().bedRenames, undefined);
});
