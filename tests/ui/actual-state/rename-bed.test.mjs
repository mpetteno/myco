/*
 * Renaming a bed from Actual state: where it is offered, what it changes on screen and in the
 * open draft, and what happens when it cannot be saved.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addDays,
  button,
  calendar,
  canvasProps,
  change,
  click,
  closeCalendar,
  currentForm,
  day,
  draft,
  editDraft,
  emulatePhone,
  f,
  field,
  garden,
  move,
  open,
  record,
  submit,
  switchPage,
  visible,
} from '../../support/ui/workspace.mjs';

const heading = () => visible('h1')[0].textContent;

async function inspectBed(options) {
  await open(options);
  await click('Select fixture bed');
  await click('Inspect bed');
}

async function rename(name) {
  await click('Rename bed');
  await change(field('Name'), name);
  await submit();
}

test('a bed renamed from its summary shows its new name at once, and records no work', async () => {
  await inspectBed({ records: [record('current', addDays(day(), -1))] });
  await rename('  Salad bed ');
  assert.equal(currentForm(), undefined);
  assert.equal(heading(), 'Salad bed');
  assert.ok(button('Rename bed'), 'the summary stays open');
  assert.equal(f().bedRenames[0].name, 'Salad bed');
  assert.equal(f().records.length, 1);
  assert.equal(f().activities?.length ?? 0, 0);
});

test('a bed selected in the garden is renamed from its summary', async () => {
  await open({ records: [record('current', addDays(day(), -1))] });
  await click('Select fixture bed');
  await click('Bed summary');
  await rename('Salad bed');
  assert.equal(canvasProps('garden').beds[0].name, 'Salad bed');
});

test('an open draft follows, saves again without a conflict, and Undo keeps the new name', async () => {
  await open({
    records: [record('current', addDays(day(), -1))],
    drafts: [draft('draft-a', 'Spring')],
  });
  await editDraft();
  await move(100);
  await switchPage('actualState');
  await click('Select fixture bed');
  await click('Inspect bed');
  await rename('Salad bed');
  await editDraft();
  await click('Back to garden');
  const saved = () => {
    const [bed] = f().drafts[0].document.beds;
    return [bed.name, bed.xCm];
  };
  assert.deepEqual(saved(), ['Salad bed', 100]);
  await move(200);
  assert.deepEqual(saved(), ['Salad bed', 200]);
  await click('Undo');
  await click('Undo');
  assert.deepEqual(saved(), ['Salad bed', garden.beds[0].xCm]);
});

test('an empty name is refused in the dialog, and the same name changes nothing', async () => {
  await inspectBed({ records: [record('current', addDays(day(), -1))] });
  await rename('   ');
  assert.match(currentForm().textContent, /Enter a bed name of 1 to 100 characters\./);
  await change(field('Name'), garden.beds[0].name);
  await submit();
  assert.equal(currentForm(), undefined);
  assert.equal(f().bedRenames, undefined);
});

test('a rename whose answer was lost is sent again as the same request', async () => {
  await inspectBed({ records: [record('current', addDays(day(), -1))] });
  f().losing('saveBedName');
  await rename('Salad bed');
  assert.match(currentForm().textContent, /Could not connect\. Check your connection and try again\./);
  await submit();
  const [first, second] = f().bedRenames;
  assert.equal(second.requestId, first.requestId);
  assert.equal(heading(), 'Salad bed');
});

test('a garden someone else changed is read again from the dialog', async () => {
  await inspectBed({ records: [record('current', addDays(day(), -1))] });
  const [stored] = f().records;
  f().records = [
    { ...stored, version: 2, scene: { ...stored.scene, beds: [{ ...stored.scene.beds[0], name: 'Their name' }] } },
  ];
  await rename('Salad bed');
  assert.match(currentForm().textContent, /Someone changed this/);
  await click('Reload');
  assert.equal(heading(), 'Their name');
});

test('a past day offers no rename', async () => {
  await inspectBed({
    records: [record('older', addDays(day(), -9)), record('current', addDays(day(), -1))],
  });
  assert.ok(button('Rename bed'));
  await calendar();
  await change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], addDays(day(), -5));
  await closeCalendar();
  assert.equal(heading(), garden.beds[0].name);
  assert.equal(button('Rename bed'), undefined);
});

test('on a phone the bed’s screen in the recap renames it', async () => {
  const restore = emulatePhone();
  try {
    await open({ records: [record('current', addDays(day(), -1))] });
    const card = visible('button').find((item) => item.textContent.startsWith(garden.beds[0].name));
    await click(card.textContent);
    await rename('Salad bed');
    assert.equal(heading(), 'Salad bed');
  } finally {
    restore();
  }
});
