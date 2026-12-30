/*
 * When the garden workspace reads its work, its seedbed and the garden as last recorded: when
 * a garden opens, on Refresh and after its own saves, and when the window gets its focus back
 * once they are a minute old, unless the catalogue hides the workspace. A Refresh keeps the day
 * on screen and reads it again; a garden opened again, Reload after a conflict included, reads
 * afresh. A read on focus that brings something new reads the day shown again quietly: the
 * day, the bed and the panel stay, nothing shows that it runs, and a failure shows nothing.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { readableDay } from '../../support/readable-day.mjs';
import { refusal } from '../../support/stand-ins/fixture.ts';
import {
  act,
  activityRow,
  button,
  calendar,
  canvasProps,
  change,
  choosePlanDate,
  click,
  clickBack,
  editDraft,
  emulatePhone,
  f,
  field,
  garden,
  h,
  I18nProvider,
  AppShell,
  move,
  open,
  record,
  root,
  rowButton,
  submit,
  switchPage,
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

const dayButton = (date) =>
  visible(`section[aria-label="Month calendar"] button[aria-label^="${readableDay(date)},"]`)[0];

// The day the calendar beside Actual state shows as chosen.
const inspectedDay = () =>
  visible('section[aria-label="Month calendar"] button[aria-pressed="true"]')[0]
    ?.getAttribute('aria-label')
    .split(', ', 2)
    .join(', ');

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

// Another tab corrects a record: its next version moves the bed.
function correctElsewhere(id, xCm) {
  const index = f().records.findIndex((item) => item.id === id);
  const old = f().records[index];
  f().records[index] = {
    ...old,
    version: (old.version ?? 1) + 1,
    scene: { ...old.scene, beds: [{ ...old.scene.beds[0], xCm }] },
  };
}

// A garden with a record three days ago and one today, open on today.
async function openWithRecords(t) {
  t.mock.timers.enable({ apis: ['Date'], now: TODAY });
  await open({ records: [record('earlier', earlier, garden), record('latest', today, garden)] });
}

test('a focus right after the garden opens reads nothing again', async (t) => {
  await openWithRecords(t);
  const before = reads();
  assert.ok(before.work > 0 && before.seedbed > 0 && before.record > 0, 'the garden read its data when it opened');
  await focusWindow();
  assert.deepEqual(reads(), before);
});

test('a garden that opens on its latest record reads that record once', async (t) => {
  await openWithRecords(t);
  assert.equal(reads().record, 1);
});

const statuses = () => visible('[role="status"]').map((item) => item.textContent);

test('opening a garden shows the loading message until its day is read, also while its seedbed is read', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: TODAY });
  const seedbed = held();
  await open({
    records: [record('earlier', earlier, garden), record('latest', today, garden)],
    seedbedLoad: () => seedbed.wait(),
  });
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.ok(reads().work > 0, 'the work answered');
  assert.doesNotMatch(document.body.textContent, /No completed garden state/);
  assert.ok(
    statuses().some((text) => /Loading garden arrangement/.test(text)),
    `statuses: ${statuses()}`,
  );
  await seedbed.release();
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.equal(canvasBeds().length, 1, 'the day is drawn');
});

test('Discard changes and reload gardens reads the work, the seedbed and the recorded garden again', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: TODAY });
  await open({ records: [record('earlier', earlier, garden)] });
  await editDraft();
  f().failing('saveDraft', { code: '42501' });
  await move(75);
  assert.ok(alerts().some((text) => text.includes('not saved')));
  // Meanwhile another tab records today, with the bed moved.
  f().records.push(madeElsewhere());
  const before = reads();
  await click('Discard changes and reload gardens');
  for (let turn = 0; turn < 10; turn++) await act(async () => {});
  assert.equal(reads().work, before.work + 1, 'the work is read again');
  assert.equal(reads().seedbed, before.seedbed + 1, 'the seedbed is read again');
  await switchPage('actualState');
  assert.equal(canvasBeds()[0].xCm, 50, 'today shows the other tab’s record');
});

test('after a first load that failed, a focus that reads the work draws the day', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: TODAY });
  await open({ records: [record('latest', today, garden)], timelineLoad: offlineOnce() });
  assert.ok(alerts().some((text) => /Could not connect/.test(text)));
  laterThanFresh(t);
  await focusWindow();
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.deepEqual(alerts(), []);
  assert.equal(canvasBeds().length, 1, 'today is drawn');
  assert.ok(button('Add note'), 'with its record controls');
});

test('a failed read the workspace asked for does not come back over a read that answered after it', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: TODAY });
  const seedbed = held();
  await open({
    records: [record('latest', today, garden)],
    timelineLoad: offlineOnce(),
    seedbedLoad: () => seedbed.wait(),
  });
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.ok(
    alerts().some((text) => /Could not connect/.test(text)),
    'the first read failed',
  );
  t.mock.timers.setTime(Date.now() + 5);
  await focusWindow();
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.deepEqual(alerts(), [], 'the read on focus answered');
  t.mock.timers.setTime(Date.now() + 5);
  await seedbed.release();
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.deepEqual(alerts(), [], 'and the failure stays hidden');
});

test('Refresh in the calendar keeps an earlier day on screen and reads its record again', async (t) => {
  await openWithRecords(t);
  await calendar();
  await act(async () => dayButton(earlier).click());
  assert.equal(inspectedDay(), readableDay(earlier));
  const before = reads();
  // Another tab corrected the day's record: only a read of it again shows the bed moved.
  correctElsewhere('earlier', 80);
  await click('Refresh calendar');
  assert.equal(inspectedDay(), readableDay(earlier), 'the day stays');
  assert.equal(reads().work, before.work + 1);
  assert.equal(canvasBeds()[0].xCm, 80, 'the record of the day is read again');
});

// Counts the reads of each record, by its id.
function recordReadsById() {
  const counts = {};
  f().historyLoad = async (id) => {
    counts[id] = (counts[id] ?? 0) + 1;
    return structuredClone(f().records.find((item) => item.id === id));
  };
  return counts;
}

// Opens an earlier day from the calendar beside Actual state.
async function inspectEarlier() {
  await calendar();
  await act(async () => dayButton(earlier).click());
  assert.equal(inspectedDay(), readableDay(earlier));
}

test('Refresh in the calendar shows the day shown without a record removed elsewhere', async (t) => {
  await openWithRecords(t);
  await inspectEarlier();
  f().records = f().records.filter((item) => item.id !== 'earlier');
  await click('Refresh calendar');
  assert.equal(inspectedDay(), readableDay(earlier), 'the day stays');
  assert.match(document.body.textContent, /No completed garden state/);
});

test('a plan that only schedules work keeps the day shown without reading it again', async (t) => {
  await openWithRecords(t);
  await inspectEarlier();
  const counts = recordReadsById();
  await editDraft();
  await move(75);
  await click('Plan draft');
  const row = activityRow('Layout work');
  await choosePlanDate(row, today);
  await act(async () => rowButton(row, 'Schedule').click());
  await click('Back to draft');
  // Before Actual state shows again, which reads its day.
  assert.equal(counts.earlier ?? 0, 0, 'the day is not read again');
  await switchPage('actualState');
  assert.equal(inspectedDay(), readableDay(earlier));
});

test('a plan that records work done reads the day shown again', async (t) => {
  await openWithRecords(t);
  await inspectEarlier();
  const counts = recordReadsById();
  await editDraft();
  await move(75);
  await click('Plan draft');
  const row = activityRow('Layout work');
  await choosePlanDate(row, today);
  await act(async () => rowButton(row, 'Record done').click());
  await act(async () => document.querySelector('dialog[open] input[type="checkbox"]').click());
  await click('Record done');
  await click('Back to draft');
  // Before Actual state shows again, which reads its day.
  assert.equal(counts.earlier, 1, 'the day is read again');
  await switchPage('actualState');
  assert.equal(inspectedDay(), readableDay(earlier));
});

test('Reload plant positions after a refused outcome shows today’s garden as recorded now', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: TODAY });
  const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0'] });
  const planted = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({ records: [record('planted', earlier, planted)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  await act(async () => canvasProps().selection.onSelect(area.id));
  await click('Select plants');
  await click('Select all');
  await click('Mark dead');
  await change(field('Comment'), 'Lost to frost.');
  // Meanwhile another tab moved the bed today.
  const moved = { ...planted, beds: [{ ...planted.beds[0], xCm: 50 }] };
  f().records.push({ ...record('moved', today, moved), order: 2 });
  f().outcomeSave = () => {
    throw refusal('40001');
  };
  await submit();
  await click('Reload plant positions');
  await click('Back to garden');
  assert.equal(canvasBeds()[0].xCm, 50, 'today shows the garden as the other tab recorded it');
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
  f().records.push(madeElsewhere());
  laterThanFresh(t);
  await focusWindow();
  assert.match(dayButton(today).getAttribute('aria-label'), /^Dec 10, 2026, 2 activities/);
  assert.equal(inspectedDay(), readableDay(earlier));
});

test('today on screen follows a record made elsewhere after a focus, with its bed still selected', async (t) => {
  await openWithRecords(t);
  await click('Select fixture bed');
  assert.ok(button('Inspect bed'));
  f().records.push(madeElsewhere());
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
    return structuredClone(f().records.find((item) => item.id === id));
  };
  f().records.push(madeElsewhere());
  laterThanFresh(t);
  await focusWindow();
  assert.ok(reads().work > 1, 'the focus read the work');
  assert.ok(button('Add note'), 'the record controls stay');
  assert.equal(canvasBeds()[0].xCm, 0, 'the day shows what it showed until the read answers');
  await calendar();
  assert.equal(button('Refresh calendar').disabled, false, 'Refresh stays clickable');
  // A read of the day the page shows would say so in the calendar's version card.
  assert.doesNotMatch(document.body.textContent, /Loading garden arrangement/);
  await read.release();
  assert.equal(canvasBeds()[0].xCm, 50);
});

test('a day chosen while a focus reads the day again stays on screen', async (t) => {
  await openWithRecords(t);
  await calendar();
  const read = held();
  f().historyLoad = async (id) => {
    if (id === 'elsewhere') await read.wait();
    return structuredClone(f().records.find((item) => item.id === id));
  };
  f().records.push(madeElsewhere());
  laterThanFresh(t);
  await focusWindow();
  assert.ok(reads().work > 1, 'the focus read the work');
  await act(async () => dayButton(earlier).click());
  await read.release();
  assert.equal(inspectedDay(), readableDay(earlier));
  assert.equal(canvasBeds()[0].xCm, 0);
});

test('a focus read that fails shows nothing and keeps the controls, and the next one reads again', async (t) => {
  await openWithRecords(t);
  const before = reads().work;
  f().failing('loadTimeline');
  laterThanFresh(t);
  await focusWindow();
  assert.equal(reads().work, before + 1, 'the focus read the work');
  assert.equal(visible('[role="alert"]').filter((item) => /Could not connect/.test(item.textContent)).length, 0);
  assert.ok(button('Add note'));
  f().timelineLoad = undefined;
  f().records.push(madeElsewhere());
  laterThanFresh(t);
  await focusWindow();
  assert.equal(reads().work, before + 2);
  assert.equal(canvasBeds()[0].xCm, 50);
});

// The person opens a record from the calendar beside Actual state.
async function openRecordCard(title) {
  await calendar();
  const card = visible('button').find((item) => item.textContent.trim().startsWith(title));
  assert.ok(card, `No entry "${title}"`);
  await act(async () => card.click());
}

// The reads of a record fail while `id` is in the list, as offline.
function failingRecords(...ids) {
  f().historyLoad = async (id) => {
    if (ids.includes(id)) throw Object.assign(new TypeError('Failed to fetch'), { kind: 'offline' });
    return structuredClone(f().records.find((item) => item.id === id));
  };
}

test('a record opened from the calendar stays on screen when a focus brings a newer record of its day', async (t) => {
  await openWithRecords(t);
  await openRecordCard('Record latest');
  assert.equal(canvasBeds()[0].xCm, 0);
  f().records.push(madeElsewhere());
  laterThanFresh(t);
  await focusWindow();
  assert.match(dayButton(today).getAttribute('aria-label'), /^Dec 10, 2026, 2 activities/, 'the work follows');
  assert.equal(canvasBeds()[0].xCm, 0, 'the record opened stays');
});

test('a plant outcome form on today’s record closes when a focus brings a newer record', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: TODAY });
  const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0', '1:0:0'] });
  const planted = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({ records: [record('planted', today, planted)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  await act(async () => canvasProps().selection.onSelect(area.id));
  await click('Select plants');
  await click('Select all');
  await click('Mark dead');
  assert.ok(document.querySelector('dialog[open]'), 'the form is open');
  // Another tab records that one of the two plants was lost already.
  const lost = {
    ...planted,
    beds: [{ ...planted.beds[0], areaPlan: patternPlan({ ...area, occupiedPlantPositions: ['0:0:0'] }) }],
  };
  f().records.push({ ...record('lost', today, lost), order: 2 });
  laterThanFresh(t);
  await focusWindow();
  assert.equal(document.querySelector('dialog[open]'), null, 'the form on the older record closes');
  assert.ok(button('Select plants'), 'the bed stays open');
});

test('a focus whose read of the newer record failed reads it on the next focus', async (t) => {
  await openWithRecords(t);
  f().records.push(madeElsewhere());
  failingRecords('elsewhere');
  laterThanFresh(t);
  await focusWindow();
  assert.deepEqual(alerts(), [], 'the failure shows nothing');
  assert.ok(button('Add note'), 'the record controls stay');
  assert.equal(canvasBeds()[0].xCm, 0);
  f().historyLoad = undefined;
  laterThanFresh(t);
  await focusWindow();
  assert.equal(canvasBeds()[0].xCm, 50, 'the next focus reads the day again');
  assert.ok(button('Add note'));
});

test('on a phone, a focus whose newer record cannot be read leaves the recap as it was', async (t) => {
  const restore = emulatePhone();
  try {
    await openWithRecords(t);
    assert.match(document.body.textContent, /Recorded on Dec 10, 2026/);
    f().records.push(madeElsewhere());
    failingRecords('elsewhere');
    laterThanFresh(t);
    await focusWindow();
    assert.doesNotMatch(document.body.textContent, /Could not load the garden recap/);
    assert.match(document.body.textContent, /Recorded on Dec 10, 2026/);
  } finally {
    restore();
  }
});

test('today chosen while its read runs, as a focus brings a newer record, shows the newer record', async (t) => {
  await openWithRecords(t);
  await calendar();
  const read = held();
  f().historyLoad = async (id) => {
    if (id === 'latest') await read.wait();
    return structuredClone(f().records.find((item) => item.id === id));
  };
  await act(async () => dayButton(today).click());
  f().records.push(madeElsewhere());
  laterThanFresh(t);
  await focusWindow();
  await read.release();
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.equal(inspectedDay(), readableDay(today));
  assert.equal(canvasBeds()[0].xCm, 50, 'today shows the newer record');
  await click('Calendar');
  assert.ok(button('Add note'), 'with its record controls');
});

test('today chosen while a focus follows newer work shows the newer record', async (t) => {
  await openWithRecords(t);
  await calendar();
  const read = held();
  f().historyLoad = async (id) => {
    if (id === 'elsewhere') await read.wait();
    return structuredClone(f().records.find((item) => item.id === id));
  };
  f().records.push(madeElsewhere());
  laterThanFresh(t);
  await focusWindow();
  await act(async () => dayButton(today).click());
  await read.release();
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.equal(inspectedDay(), readableDay(today));
  assert.equal(canvasBeds()[0].xCm, 50, 'today shows the newer record');
  await click('Calendar');
  assert.ok(button('Add note'), 'with its record controls');
});

test('after a focus followed a newer record, a correction made elsewhere and a Refresh start the scene afresh', async (t) => {
  await openWithRecords(t);
  f().records.push(madeElsewhere());
  laterThanFresh(t);
  await focusWindow();
  assert.equal(canvasBeds()[0].xCm, 50, 'the day followed');
  await click('Select fixture bed');
  assert.ok(button('Inspect bed'));
  correctElsewhere('elsewhere', 80);
  await calendar();
  await click('Refresh calendar');
  assert.equal(canvasBeds()[0].xCm, 80, 'the correction shows');
  assert.equal(button('Inspect bed'), undefined, 'and the bed is no longer selected');
});

test('with the catalogue over the garden a focus reads nothing, and Back to the garden reads once', async (t) => {
  await openWithRecords(t);
  const before = reads().work;
  await click('Menu');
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
  await open({ records: [record('latest', '2026-01-01', garden)], timelineLoad: offlineOnce() });
  assert.ok(alerts().some((text) => /Could not connect\. Check your connection/.test(text)));
  await act(async () => root.render(h(I18nProvider, { locale: 'it' }, h(AppShell))));
  assert.ok(
    alerts().some((text) => /Connessione non riuscita/.test(text)),
    `in Italian: ${alerts()}`,
  );
});

// The workspace's message that the garden could not be read, with its Reload.
const unreadMessage = () => visible('[role="alert"]').find((item) => /Could not connect/.test(item.textContent));

// A garden whose latest record cannot be read, with its draft open in Drafts and the bed chosen.
async function openDraftUnread() {
  await open({ records: [record('latest', '2026-01-01', garden)], historyLoad: () => Promise.reject(Error('lost')) });
  await editDraft();
  await click('Select fixture bed');
}

test('in Drafts, a recorded garden that could not be read is still said with a draft open', async () => {
  await openDraftUnread();
  assert.equal(unreadMessage()?.querySelector('button').textContent, 'Reload');
  assert.equal(button('Rename bed').disabled, true);
});

test('in Drafts, Reload reads the recorded garden that could not be read', async () => {
  await openDraftUnread();
  f().historyLoad = undefined;
  await click('Reload');
  assert.equal(unreadMessage(), undefined);
  assert.equal(button('Rename bed').disabled, false, 'the recorded garden is read');
});

test('in Drafts, Reload keeps saying that the recorded garden could not be read while its read fails', async () => {
  await openDraftUnread();
  const before = reads().record;
  await click('Reload');
  assert.ok(reads().record > before, 'the record was asked for again');
  assert.equal(unreadMessage()?.querySelector('button').textContent, 'Reload');
  assert.equal(button('Rename bed').disabled, true);
});

// The middle of Actual state, where the garden of the day is drawn or why it is not.
const actualState = () => visible('section[aria-label="Actual state"]')[0];
const nothingRecorded = /No completed garden state has been recorded/;
const unreadDay = /The garden recorded by this date could not be loaded\./;

// A garden whose latest record cannot be read, back in Actual state from a draft: the workspace's message went with the draft opened.
async function openActualStateUnread() {
  await open({ records: [record('latest', '2026-01-01', garden)], historyLoad: () => Promise.reject(Error('lost')) });
  await editDraft();
  await switchPage('actualState');
  assert.deepEqual(
    alerts().filter((text) => /Could not connect/.test(text)),
    [],
    'the message of the workspace went',
  );
}

test('in Actual state, a recorded garden that could not be read is said where it would be drawn, and Reload reads it', async () => {
  await openActualStateUnread();
  assert.doesNotMatch(actualState().textContent, nothingRecorded, 'a garden was recorded');
  assert.match(actualState().querySelector('[role="alert"]')?.textContent ?? '', unreadDay);
  f().historyLoad = undefined;
  await click('Reload');
  assert.doesNotMatch(actualState().textContent, unreadDay);
  assert.ok(button('Select fixture bed'), 'the recorded garden is drawn');
});

test('in Actual state, Reload keeps saying that the recorded garden could not be read while its read fails', async () => {
  await openActualStateUnread();
  const before = reads().record;
  await click('Reload');
  assert.ok(reads().record > before, 'the record was asked for again');
  assert.match(actualState().textContent, unreadDay);
  assert.doesNotMatch(actualState().textContent, nothingRecorded);
});

test('the calendar beside Actual state says that the garden of the day could not be read, not that none was recorded', async () => {
  await openActualStateUnread();
  await click('Calendar');
  const version = visible('section[aria-label="Selected version"]')[0];
  assert.match(version.textContent, unreadDay);
  assert.doesNotMatch(version.textContent, nothingRecorded);
});

test('Notes says why it is off when the work could not be loaded', async () => {
  await open({ timelineLoad: () => Promise.reject(Error('Could not load work')) });
  const notes = button('Notes');
  assert.equal(notes.disabled, true);
  const reason = document.getElementById(notes.getAttribute('aria-describedby'));
  assert.equal(reason.textContent, 'Notes need the garden’s work, which could not be loaded.');
  assert.equal(reason.parentElement, notes.parentElement, 'beside the button');
});

test('Notes says no reason while the work loads', async () => {
  let load;
  await open({ timelineLoad: () => new Promise((resolve) => (load = resolve)) });
  assert.equal(button('Notes').disabled, true);
  assert.equal(button('Notes').hasAttribute('aria-describedby'), false);
  await act(async () => load());
});
