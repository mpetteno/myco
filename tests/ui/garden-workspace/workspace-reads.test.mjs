/*
 * When the garden workspace reads its work, its seedbed and the garden as last recorded: when
 * a garden opens, on Refresh and after its own saves, and when the window gets its focus back
 * once they are a minute old, unless the catalogue hides the workspace. A Refresh keeps the day
 * on screen and reads it again; a garden opened again, Reload after a conflict included, reads
 * afresh. A read on focus that brings something new reads the inspected day again quietly: the
 * day, the bed and the panel stay, nothing shows that it runs, and a failure shows nothing.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { refusal } from '../../support/stand-ins/fixture.ts';
import {
  act,
  button,
  calendar,
  canvasProps,
  change,
  click,
  clickBack,
  f,
  garden,
  h,
  I18nProvider,
  GardensWorkspace,
  open,
  record,
  root,
  visible,
} from '../../support/ui/workspace.mjs';

// A day in the middle of a month, so the days around it are in the same month grid.
const TODAY = new Date(2026, 11, 10, 12, 0);
const today = '2026-12-10';
const earlier = '2026-12-07';

const MINUTE_MS = 60_000;

const orchard = { ...garden, id: 'garden-b', name: 'Orchard' };

// The person comes back from another window.
const focusWindow = () => act(async () => window.dispatchEvent(new window.Event('focus')));

const reads = () => ({ work: f().workReads ?? 0, seedbed: f().seedbedReads ?? 0, record: f().recordReads ?? 0 });

const canvasBeds = () => canvasProps('garden').beds;

const composterForm = () => visible('aside form').find((form) => form.querySelector('#composter-name'));

const alerts = () => visible('[role="alert"]').map((item) => item.textContent);

// A first read of the work that finds no connection.
function offlineOnce() {
  let failed = false;
  return () => {
    if (failed) return;
    failed = true;
    throw Object.assign(new TypeError('Failed to fetch'), { kind: 'offline' });
  };
}

const dayButton = (date) => visible(`section[aria-label="Month calendar"] button[aria-label^="${date},"]`)[0];

// The day the calendar beside Actual state shows as inspected.
const inspectedDay = () =>
  visible('section[aria-label="Month calendar"] button[aria-pressed="true"]')[0]
    ?.getAttribute('aria-label')
    .split(',')[0];

// The data read when the garden opened is now over a minute old.
const laterThanFresh = (t) => t.mock.timers.setTime(Date.now() + MINUTE_MS + 1);

// Holds a read until the returned function is called.
function held() {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  return { wait: () => gate, release: () => act(async () => release()) };
}

// A record made in another tab today, after the one the garden opened with: the bed moved.
const madeElsewhere = () => ({
  ...record('elsewhere', today, { ...garden, beds: [{ ...garden.beds[0], xCm: 50 }] }),
  order: 2,
});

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

test('a focus once the data is a minute old reads the work, the seedbed and the recorded garden again', async (t) => {
  await openWithRecords(t);
  const before = reads();
  laterThanFresh(t);
  await focusWindow();
  assert.equal(reads().work, before.work + 1);
  assert.equal(reads().seedbed, before.seedbed + 1);
  assert.ok(reads().record > before.record, 'the garden as last recorded is read again');
});

test('a record made elsewhere shows in the calendar after a focus, and an earlier day stays on screen', async (t) => {
  await openWithRecords(t);
  await calendar();
  await act(async () => dayButton(earlier).click());
  f().historyEvents.push(madeElsewhere());
  laterThanFresh(t);
  await focusWindow();
  assert.match(dayButton(today).getAttribute('aria-label'), /^2026-12-10, 2 activities/);
  assert.equal(inspectedDay(), earlier);
});

test('today on screen follows a record made elsewhere after a focus, with its bed still selected', async (t) => {
  await openWithRecords(t);
  await click('Select fixture bed');
  assert.ok(button('Inspect bed'));
  f().historyEvents.push(madeElsewhere());
  laterThanFresh(t);
  await focusWindow();
  assert.equal(canvasBeds()[0].xCm, 50, 'the day shows the newer record');
  assert.ok(button('Inspect bed'), 'the bed stays selected');
});

test('while a focus reads the day again, nothing shows that it runs', async (t) => {
  await openWithRecords(t);
  const read = held();
  f().historyLoad = async (id) => {
    if (id === 'elsewhere') await read.wait();
    return structuredClone(f().historyEvents.find((item) => item.id === id));
  };
  f().historyEvents.push(madeElsewhere());
  laterThanFresh(t);
  await focusWindow();
  assert.ok(reads().work > 1, 'the focus read the work');
  assert.ok(button('Add composter'), 'the record controls stay');
  assert.equal(
    visible('[role="status"]').filter((item) => /Loading garden arrangement/.test(item.textContent)).length,
    0,
  );
  assert.equal(canvasBeds()[0].xCm, 0, 'the day shows what it showed until the read answers');
  await calendar();
  assert.equal(button('Refresh calendar').disabled, false, 'Refresh stays clickable');
  await read.release();
  assert.equal(canvasBeds()[0].xCm, 50);
});

test('a day chosen while a focus reads the day again stays on screen', async (t) => {
  await openWithRecords(t);
  await calendar();
  const read = held();
  f().historyLoad = async (id) => {
    if (id === 'elsewhere') await read.wait();
    return structuredClone(f().historyEvents.find((item) => item.id === id));
  };
  f().historyEvents.push(madeElsewhere());
  laterThanFresh(t);
  await focusWindow();
  assert.ok(reads().work > 1, 'the focus read the work');
  await act(async () => dayButton(earlier).click());
  await read.release();
  assert.equal(inspectedDay(), earlier);
  assert.equal(canvasBeds()[0].xCm, 0);
});

test('a composter saved while a focus reads the day again shows on the day', async (t) => {
  await openWithRecords(t);
  await click('Add composter');
  await change(document.getElementById('composter-side'), '100');
  const save = held();
  f().composterSave = () => save.wait();
  await act(async () => composterForm().requestSubmit());
  // The other tab records an earlier day, so the record the composter is saved on stays the latest.
  f().historyEvents.push({ ...record('elsewhere', '2026-12-08', garden), order: 3 });
  const read = held();
  f().historyLoad = async (id) => {
    if (id === 'latest') await read.wait();
    return structuredClone(f().historyEvents.find((item) => item.id === id));
  };
  const before = reads().work;
  laterThanFresh(t);
  await focusWindow();
  assert.equal(reads().work, before + 1, 'the focus read the work');
  await save.release();
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  await read.release();
  assert.equal(canvasProps('garden').composters?.length, 1, 'the saved composter shows');
});

test('a focus read that fails shows nothing and keeps the controls, and the next one reads again', async (t) => {
  await openWithRecords(t);
  const before = reads().work;
  f().failing('loadTimeline');
  laterThanFresh(t);
  await focusWindow();
  assert.equal(reads().work, before + 1, 'the focus read the work');
  assert.equal(visible('[role="alert"]').filter((item) => /Could not connect/.test(item.textContent)).length, 0);
  assert.ok(button('Add composter'));
  f().timelineLoad = undefined;
  f().historyEvents.push(madeElsewhere());
  laterThanFresh(t);
  await focusWindow();
  assert.equal(reads().work, before + 2);
  assert.equal(canvasBeds()[0].xCm, 50);
});

test('with the catalogue over the garden a focus reads nothing, and Back to the garden reads once', async (t) => {
  await openWithRecords(t);
  const before = reads().work;
  await click('App menu');
  await act(async () =>
    [...document.querySelectorAll('dialog[open] button')]
      .find((item) => item.textContent.trim() === 'Catalogue')
      .click(),
  );
  laterThanFresh(t);
  await focusWindow();
  assert.equal(reads().work, before, 'the hidden workspace reads nothing');
  await clickBack('Back to garden');
  assert.equal(reads().work, before + 1, 'shown again, it catches up');
  await focusWindow();
  assert.equal(reads().work, before + 1, 'and is fresh again');
});

test('a failed read of the work on screen follows a language switch', async () => {
  await open({ historyEvents: [record('latest', '2026-01-01', garden)], timelineLoad: offlineOnce() });
  assert.ok(alerts().some((text) => /Could not connect\. Check your connection/.test(text)));
  await act(async () => root.render(h(I18nProvider, { locale: 'it' }, h(GardensWorkspace))));
  assert.ok(
    alerts().some((text) => /Connessione non riuscita/.test(text)),
    `in Italian: ${alerts()}`,
  );
});
