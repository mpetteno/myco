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

const bin = { id: crypto.randomUUID(), name: 'Bin', shape: 'cube', sideCm: 50, xCm: 450, yCm: 450 };
const composterForm = () => visible('aside form').find((form) => form.querySelector('#composter-name'));

const alerts = () =>
  visible('aside [role="alert"]')
    .map((alert) => alert.textContent)
    .join(' ');

async function openBin() {
  await open({ historyEvents: [record('current', day(), { ...garden, composters: [bin] })] });
  await act(async () => canvasProps('garden').selection.onSelect(bin.id, { activate: true }));
}

test('a composter that fails to save keeps the form as typed and says why', async () => {
  await open();
  await switchPage('inspect');
  await click('Add composter');
  await change(document.getElementById('composter-side'), '100');
  f().failing('saveComposter');
  const records = f().historyEvents.length;
  await act(async () => composterForm().requestSubmit());
  assert.match(alerts(), /Could not connect\. Check your connection and try again\./);
  assert.equal(document.getElementById('composter-side').value, '100');
  assert.equal(f().historyEvents.length, records);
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
  await click('Hide controls');
  await act(async () => canvasProps('garden').selection.onSelect(bin.id, { activate: true }));
  assert.equal(document.getElementById('composter-fill-level').value, '60');
  assert.equal(button('Save fill level').disabled, true, 'the saved level is the latest reading');
  assert.equal(f().fillReadings.length, 1);
  assert.doesNotMatch(alerts(), /changed|Reload/);
});
