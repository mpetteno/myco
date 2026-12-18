/*
 * When the garden workspace reads its work, its seedbed and the garden as last recorded: when
 * a garden opens, on Refresh and after its own saves. A Refresh keeps the day on screen and
 * reads it again; a garden opened again, Reload after a conflict included, reads afresh.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { refusal } from '../../support/stand-ins/fixture.ts';
import { act, calendar, click, f, garden, open, record, visible } from '../../support/ui/workspace.mjs';

// A day in the middle of a month, so the days around it are in the same month grid.
const TODAY = new Date(2026, 11, 10, 12, 0);
const today = '2026-12-10';
const earlier = '2026-12-07';

const orchard = { ...garden, id: 'garden-b', name: 'Orchard' };

// The person comes back from another window.
const focusWindow = () => act(async () => window.dispatchEvent(new window.Event('focus')));

const reads = () => ({ work: f().workReads ?? 0, seedbed: f().seedbedReads ?? 0, record: f().recordReads ?? 0 });

const dayButton = (date) => visible(`section[aria-label="Month calendar"] button[aria-label^="${date},"]`)[0];

// The day the calendar beside Actual state shows as inspected.
const inspectedDay = () =>
  visible('section[aria-label="Month calendar"] button[aria-pressed="true"]')[0]
    ?.getAttribute('aria-label')
    .split(',')[0];

async function pick(name) {
  const row = visible('dialog[open] button').find((item) => item.textContent.startsWith(name));
  assert.ok(row, `No garden "${name}" in the list`);
  await act(async () => row.click());
}

// A garden with a record three days ago and one today, open on today.
async function openWithRecords(t) {
  t.mock.timers.enable({ apis: ['Date'], now: TODAY });
  await open({ historyEvents: [record('earlier', earlier, garden), record('latest', today, garden)] });
}

test('a focus right after the garden opens reads nothing again', async (t) => {
  await openWithRecords(t);
  const before = reads();
  assert.ok(before.work > 0 && before.seedbed > 0 && before.record > 0, 'the garden read its data when it opened');
  await focusWindow();
  assert.deepEqual(reads(), before);
});

test('Refresh in the calendar keeps an earlier day on screen and reads its record again', async (t) => {
  await openWithRecords(t);
  await calendar();
  await act(async () => dayButton(earlier).click());
  assert.equal(inspectedDay(), earlier);
  const before = reads();
  await click('Refresh calendar');
  assert.equal(inspectedDay(), earlier, 'the day stays');
  assert.equal(reads().work, before.work + 1);
  assert.ok(reads().record > before.record, 'the record of the day is read again');
});

test('a garden chosen again from the list reads its work again', async () => {
  await open({ gardens: [garden, orchard] });
  const before = reads().work;
  await click('Choose garden. Current garden: Garden.');
  await pick('Orchard');
  await click('Choose garden. Current garden: Orchard.');
  await pick('Garden');
  assert.equal(reads().work, before + 2);
});

test('Reload after a refused delete reads the garden’s work again', async () => {
  await open({
    gardenDeletions: [],
    gardenDelete: () => {
      throw refusal('40001');
    },
  });
  await click('Garden settings');
  await click('Delete garden');
  await click('Delete garden');
  const before = reads().work;
  await click('Reload garden');
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.equal(reads().work, before + 1);
});
