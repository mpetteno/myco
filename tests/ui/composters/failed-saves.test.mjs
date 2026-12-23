import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  button,
  canvasProps,
  change,
  click,
  day,
  f,
  garden,
  open,
  record,
  switchPage,
  visible,
} from '../../support/ui/workspace.mjs';

const composter = { id: crypto.randomUUID(), name: 'Bin', shape: 'cube', sideCm: 50, xCm: 450, yCm: 450 };
const composterForm = () => visible('aside form').find((form) => form.querySelector('#composter-name'));

const alerts = () =>
  visible('aside [role="alert"]')
    .map((alert) => alert.textContent)
    .join(' ');

async function openBin() {
  await open({ records: [record('current', day(), { ...garden, composters: [composter] })] });
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
}

test('a composter that fails to save keeps the form as typed and says why', async () => {
  await open();
  await switchPage('actualState');
  await click('Add composter');
  await change(document.getElementById('composter-side'), '100');
  f().failing('saveComposter');
  const records = f().records.length;
  await act(async () => composterForm().requestSubmit());
  assert.match(alerts(), /Could not connect\. Check your connection and try again\./);
  assert.equal(document.getElementById('composter-side').value, '100');
  assert.equal(f().records.length, records);
});

test('a fill level that fails to save stays chosen and says it was not saved', async () => {
  await openBin();
  await change(document.getElementById('composter-fill-level'), '60');
  f().failing('saveFillReading', { message: 'Refused', code: 'XX000' });
  await click('Save fill level');
  assert.match(alerts(), /Could not save the fill level/);
  f().failing('saveFillReading');
  await click('Save fill level');
  assert.match(alerts(), /Could not connect\. Check your connection and try again\./);
  assert.equal(document.getElementById('composter-fill-level').value, '60');
  assert.equal(f().fillReadings?.length ?? 0, 0);
});

test('the line that says a fill level was saved is there before it', async () => {
  await openBin();
  const lines = [...document.querySelectorAll('[role="status"]')];
  await change(document.getElementById('composter-fill-level'), '60');
  await click('Save fill level');
  assert.ok(lines.some((line) => line.isConnected && line.textContent === 'Fill level saved.'));
});

test('a fill level refused because the readings changed asks for a refresh', async () => {
  await openBin();
  await change(document.getElementById('composter-fill-level'), '60');
  f().failing('saveFillReading', { message: 'Refused', code: '40001' });
  await click('Save fill level');
  assert.match(alerts(), /Someone changed this\. Reload and try again\./);
  assert.equal(document.getElementById('composter-fill-level').value, '60');
});

test('a fill level whose answer was lost, saved again, is one reading and no conflict', async () => {
  await openBin();
  await change(document.getElementById('composter-fill-level'), '60');
  f().losing('saveFillReading');
  await click('Save fill level');
  assert.match(alerts(), /Could not connect\. Check your connection and try again\./);
  await click('Save fill level');
  const [first, second] = f().fillWrites;
  assert.equal(f().fillWrites.length, 2);
  assert.equal(second.requestId, first.requestId);
  assert.equal(f().fillReadings.length, 1);
  assert.doesNotMatch(alerts(), /changed|Reload/);
});

test('a fill level whose answer was lost shows as saved once its form is opened again', async () => {
  await openBin();
  await change(document.getElementById('composter-fill-level'), '60');
  f().losing('saveFillReading');
  await click('Save fill level');
  assert.match(alerts(), /Could not connect\. Check your connection and try again\./);
  await click('Close');
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  assert.equal(document.getElementById('composter-fill-level').value, '60');
  assert.equal(button('Save fill level').disabled, true, 'the saved level is the latest reading');
  assert.equal(f().fillReadings.length, 1);
  assert.doesNotMatch(alerts(), /changed|Reload/);
});

// The levels the fill history lists, newest first.
const levels = () => visible('aside li:has(> time) span').map((item) => item.textContent);

const focusWindow = () => act(async () => window.dispatchEvent(new window.Event('focus')));

test('a retried fill level answered after the store read the readings again shows once', async () => {
  await openBin();
  await change(document.getElementById('composter-fill-level'), '60');
  f().losing('saveFillReading');
  await click('Save fill level');
  let release;
  f().fillSave = () => new Promise((resolve) => (release = resolve));
  await click('Save fill level');
  // The connection comes back while the retry is on its way: the store reads the readings again.
  await focusWindow();
  await act(async () => release());
  assert.equal(f().fillReadings.length, 1);
  assert.deepEqual(levels(), ['60%']);
});

// Three readings, two to a page.
const readings = [1, 2, 3].map((order) => ({
  id: `reading-${order}`,
  gardenId: garden.id,
  composterId: composter.id,
  percent: order * 20,
  recordedAt: `2026-03-0${order}T08:00:00.000Z`,
  order,
}));

test('Load older readings adds the readings before the oldest one shown', async () => {
  await open({
    records: [record('current', day(), { ...garden, composters: [composter] })],
    fillReadings: structuredClone(readings),
    fillPageSize: 2,
  });
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  assert.deepEqual(levels(), ['60%', '40%']);
  await click('Load older readings');
  assert.deepEqual(levels(), ['60%', '40%', '20%']);
  assert.equal(button('Load older readings'), undefined);
});

test('Reload after a conflict reads the latest readings again and drops the older ones shown', async () => {
  await open({
    records: [record('current', day(), { ...garden, composters: [composter] })],
    fillReadings: structuredClone(readings),
    fillPageSize: 2,
  });
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  await click('Load older readings');
  // Someone else records a level meanwhile.
  f().fillReadings.unshift({
    ...readings[0],
    id: 'theirs',
    percent: 100,
    recordedAt: `${day()}T07:00:00.000Z`,
    order: 4,
  });
  await change(document.getElementById('composter-fill-level'), '0');
  await click('Save fill level');
  assert.match(alerts(), /Someone changed this/);
  const reads = f().fillReads;
  // It reads the readings again; it does not save the level again.
  await click('Reload');
  assert.equal(f().fillReads, reads + 1, 'one page read');
  assert.deepEqual(levels(), ['100%', '60%']);
  assert.doesNotMatch(alerts(), /changed/);
});

test(
  'a composter that cannot be saved says why under each field, and nowhere else',
  { todo: 'red: the reason is by the button' },
  async () => {
    await openBin();
    await click('Edit composter');
    const marked = () =>
      visible('aside form [aria-invalid="true"]').map((field) => [
        field.id,
        document.getElementById(`${field.id}-error`).textContent,
      ]);
    await change(document.getElementById('composter-name'), ' ');
    await change(document.getElementById('composter-side'), '52');
    await act(async () => composterForm().requestSubmit());
    assert.deepEqual(marked(), [
      ['composter-name', 'Enter a name of 1 to 100 characters.'],
      ['composter-side', 'Enter a positive side length in 5 cm steps.'],
    ]);
    assert.equal(document.activeElement.id, 'composter-name');
    assert.equal(alerts(), '');
    await change(document.getElementById('composter-name'), 'Bin');
    await change(document.getElementById('composter-shape'), 'cylinder');
    await change(document.getElementById('composter-radius'), '25');
    await act(async () => composterForm().requestSubmit());
    assert.deepEqual(marked(), [['composter-height', 'Enter a positive height in whole centimetres.']]);
    assert.equal(document.activeElement.id, 'composter-height');
  },
);

test('the button of a composter says it is saving', { todo: 'red: it only goes grey' }, async () => {
  await openBin();
  await click('Edit composter');
  await change(document.getElementById('composter-side'), '60');
  let answer;
  f().composterSave = () => new Promise((resolve) => (answer = resolve));
  await click('Save composter');
  assert.equal(button('Saving…').disabled, true);
  await act(async () => answer());
});
