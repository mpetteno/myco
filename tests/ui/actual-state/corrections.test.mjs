import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import {
  act,
  button,
  calendar,
  canvasProps,
  change,
  click,
  clickBack,
  day,
  editDraft,
  f,
  field,
  garden,
  inspectAction,
  move,
  open,
  record,
  selectedPage,
  submit,
  switchPage,
  settled,
  travel,
  visible,
} from '../../support/ui/workspace.mjs';

test('corrections use explicit editor mode, preserve normal draft Undo, and change only the selected record', async () => {
  const early = record('early', '2026-01-01'),
    later = record('later', '2026-02-01');
  await open({ records: [early, later] });
  await editDraft();
  await move(50);
  await switchPage('actualState');
  await calendar();
  await change(document.querySelector('aside input[type="date"]'), '2026-01-02');
  await inspectAction('Correct record');
  assert.equal(selectedPage(), 'drafts');
  assert.ok(visible('[data-editor-mode="correction"]')[0]);
  assert.equal(visible('#garden-draft-choice').length, 0);
  assert.equal(button('Draft actions'), undefined);
  await move(125);
  await switchPage('actualState');
  assert.match(document.querySelector('dialog').textContent, /Discard/);
  await click('Keep editing');
  await click('Save correction');
  await submit();
  assert.equal(selectedPage(), 'actualState');
  assert.equal(f().records.find((value) => value.id === 'early').scene.beds[0].xCm, 125);
  assert.deepEqual(
    f().records.find((value) => value.id === 'later'),
    later,
  );
  assert.equal(f().drafts[0].document.beds[0].xCm, 50);
  await editDraft();
  assert.equal(canvasProps('garden').beds[0].xCm, 50);
  await click('Undo');
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
});

test('cancelling a local correction discards only that correction and restores the unchanged named draft', async () => {
  await open();
  const before = structuredClone(f().records);
  await editDraft();
  await move(50);
  await switchPage('actualState');
  await inspectAction('Correct record');
  await move(125);
  await click('Cancel correction');
  assert.match(document.querySelector('dialog').textContent, /Discard/);
  await click('Discard changes');
  assert.equal(selectedPage(), 'actualState');
  assert.deepEqual(f().records, before);
  await editDraft();
  assert.equal(canvasProps('garden').beds[0].xCm, 50);
});

test('a conflicted correction keeps local edits until an explicit reload and never overwrites a newer record', async () => {
  await open();
  await inspectAction('Correct record');
  await move(125);
  f().records[0].version = 2;
  f().records[0].scene.beds[0].xCm = 225;
  await click('Save correction');
  await submit();
  assert.match(document.querySelector('dialog').textContent, /Someone changed this\. Reload and try again\./);
  await click('Cancel');
  assert.equal(canvasProps('garden').beds[0].xCm, 125);
  await click('More');
  await click('Reload version');
  await click('Discard changes');
  assert.equal(canvasProps('garden').beds[0].xCm, 225);
  assert.equal(f().records[0].version, 2);
});

test('the browser warns before closing the page while a correction has changes, and not before or after', async () => {
  const warnsBeforeUnload = () => {
    const event = new window.Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };
  await open();
  await inspectAction('Correct record');
  assert.equal(warnsBeforeUnload(), false, 'nothing is changed yet');
  await move(125);
  assert.equal(warnsBeforeUnload(), true);
  // Put back where the record has it: nothing is left to lose.
  await move(0);
  assert.equal(warnsBeforeUnload(), false, 'the correction is as the record again');
  await move(125);
  await click('Cancel correction');
  await click('Discard changes');
  assert.equal(warnsBeforeUnload(), false, 'the correction was given up');
});

test('the menu’s Calendar asks before giving up a changed correction, and Keep editing keeps it', async () => {
  await open();
  await inspectAction('Correct record');
  await move(125);
  await click('Menu');
  await click('Calendar');
  assert.match(document.querySelector('dialog[open]')?.textContent ?? '', /Discard/);
  await click('Keep editing');
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 0);
  assert.ok(visible('[data-editor-mode="correction"]')[0]);
  assert.equal(canvasProps('garden').beds[0].xCm, 125);
  await click('Menu');
  await click('Calendar');
  await click('Discard changes');
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 1);
  await clickBack('Back to garden');
  assert.equal(visible('[data-editor-mode="correction"]').length, 0);
  assert.equal(selectedPage(), 'actualState');
});

// The calendar, left for the garden by Back to garden: the browser's Forward goes to it again.
async function calendarAhead() {
  await click('Menu');
  await click('Calendar');
  await clickBack('Back to garden');
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 0);
}

test("the browser's Forward to the calendar asks before giving up a changed correction, and Keep editing keeps it", async () => {
  await open();
  await calendarAhead();
  await inspectAction('Correct record');
  await move(125);
  const correcting = window.location.pathname;
  await travel(() => window.history.forward());
  await settled();
  assert.match(document.querySelector('dialog[open]')?.textContent ?? '', /Discard/);
  await click('Keep editing');
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 0);
  assert.ok(visible('[data-editor-mode="correction"]')[0]);
  assert.equal(canvasProps('garden').beds[0].xCm, 125);
  assert.equal(window.location.pathname, correcting);
  await travel(() => window.history.forward());
  await settled();
  await travel(() => button('Discard changes').click());
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 1);
  await clickBack('Back to garden');
  assert.equal(visible('[data-editor-mode="correction"]').length, 0);
  assert.equal(selectedPage(), 'actualState');
});

// Waits, a turn at a time, until `done` holds.
async function until(done) {
  for (let turn = 0; turn < 30 && !done(); turn++) await act(() => new Promise((resolve) => setTimeout(resolve, 1)));
}

test("the browser's Back to another garden asks before giving up a changed correction, and Keep editing keeps it", async () => {
  const orchard = { ...garden, id: 'garden-b', name: 'Orchard' };
  const orchardRecord = { ...record('orchard', '2026-01-01', orchard), gardenId: orchard.id };
  await open({ gardens: [garden, orchard], records: [record('existing', '2026-01-01'), orchardRecord] });
  await click('Choose garden. Current garden: Garden.');
  const row = visible('dialog[open] button').find((item) => item.textContent.startsWith('Orchard'));
  await act(async () => row.click());
  await inspectAction('Correct record');
  await move(125);
  const correcting = window.location.pathname;
  // The move is held while the open garden's steps run: the question waits on the entry left.
  const asked = () => window.location.pathname === correcting && !!button('Discard changes');
  await travel(() => window.history.back());
  await until(asked);
  assert.match(document.querySelector('dialog[open]')?.textContent ?? '', /Discard/);
  await click('Keep editing');
  assert.ok(visible('[data-editor-mode="correction"]')[0]);
  assert.equal(canvasProps('garden').beds[0].xCm, 125);
  assert.equal(window.location.pathname, correcting);
  await travel(() => window.history.back());
  await until(asked);
  await travel(() => button('Discard changes').click());
  await until(() => !!button('Choose garden. Current garden: Garden.'));
  assert.equal(window.location.pathname, '/g/garden-a');
  assert.equal(visible('[data-editor-mode="correction"]').length, 0);
  assert.ok(button('Choose garden. Current garden: Garden.'));
});

test("the browser's Forward to the calendar ends an unchanged correction, as the menu's Calendar does", async () => {
  await open();
  await calendarAhead();
  await inspectAction('Correct record');
  await travel(() => window.history.forward());
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 1);
  assert.equal(document.querySelector('dialog[open]'), null);
  await clickBack('Back to garden');
  assert.equal(visible('[data-editor-mode="correction"]').length, 0);
  assert.equal(selectedPage(), 'actualState');
});

test("the browser's Forward to the calendar closes the correction's Save dialog when it gives the correction up", async () => {
  await open();
  await calendarAhead();
  await inspectAction('Correct record');
  await move(125);
  await click('Save correction');
  assert.match(document.querySelector('dialog[open]')?.textContent ?? '', /This corrects only this record/);
  await travel(() => window.history.forward());
  await settled();
  await travel(() => button('Discard changes').click());
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 1);
  assert.equal(document.querySelector('dialog[open]'), null, 'no dialog of the correction is left over the calendar');
});

test("from the catalogue, the browser's Forward to the calendar opens it over a changed correction, as the menu's Calendar does", async () => {
  await open();
  await click('Menu');
  await click('Catalogue');
  await click('Menu');
  await click('Calendar');
  await travel(() => window.history.back());
  await travel(() => window.history.back());
  await inspectAction('Correct record');
  await move(125);
  await travel(() => window.history.forward());
  assert.equal(visible('[data-workspace-screen="catalogue"]').length, 1, 'the catalogue shows');
  await travel(() => window.history.forward());
  assert.equal(window.location.pathname, '/g/garden-a/calendar');
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 1, 'the calendar shows');
  assert.equal(document.querySelector('dialog[open]'), null);
});

test('record actions in the full calendar close it only once they start, and show their failure there', async () => {
  await open({ records: [record('today', day())] });
  await editDraft();
  f().failing('saveDraft');
  await move(75);
  await switchPage('actualState');
  await calendar();
  await click('Open full calendar');
  await click('Open history');
  for (const label of ['Correct record', 'New draft from this version']) {
    await click(label);
    const screen = visible('[data-workspace-screen="calendar"]');
    assert.equal(screen.length, 1, `${label}: the calendar stays open`);
    assert.ok(visible('[role="alert"]').length, `${label}: its failure shows`);
    assert.ok(button(label), `${label}: the record stays selected`);
  }
});

test('while a correction reloads, Delete keeps the selected bed', async () => {
  await open();
  await inspectAction('Correct record');
  f().historyLoad = () => new Promise(() => {});
  await click('More');
  await click('Reload version');
  assert.equal(button('Save correction').disabled, true, 'the workspace is busy');
  await click('Select fixture bed');
  await act(async () =>
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })),
  );
  assert.equal(canvasProps('garden').beds.length, 1);
});

test('a correction refuses a day after today', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-02-05T12:00:00Z') });
  await open({ records: [record('early', '2026-01-02')] });
  const before = structuredClone(f().records);
  await inspectAction('Correct record');
  await move(125);
  await click('Save correction');
  assert.equal(field('Date').max, '2026-02-05');
  await change(field('Date'), '2026-02-06');
  await submit();
  assert.deepEqual(f().records, before);
  assert.match(
    visible('[role="alert"]')
      .map((item) => item.textContent)
      .join(' '),
    /today or an earlier date/,
  );
});

// What Actual state offers, by the names a person reads.
const offered = () => visible('button').map((item) => (item.getAttribute('aria-label') || item.textContent).trim());

test("a correction of today's record keeps its note and composter actions while the work is read again", async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 10, 12, 0) });
  await open({ records: [record('latest', '2026-12-10', garden)] });
  assert.ok(offered().includes('Add note') && offered().includes('Add composter'), offered().join(', '));
  await inspectAction('Correct record');
  await move(125);
  await click('Save correction');
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  f().timelineLoad = () => gate;
  await submit();
  const during = offered();
  await act(async () => release());
  f().timelineLoad = undefined;
  assert.ok(during.includes('Add note'), during.join(', '));
  assert.ok(during.includes('Add composter'), during.join(', '));
});

test('a correction whose open bed has unfinished area fields asks before the Calendar gives it up', async () => {
  const planted = { ...garden, beds: [{ ...garden.beds[0], areaPlan: areaPlan(rows({ lengthCm: 100 })) }] };
  await open({ records: [record('existing', '2026-01-01', planted)] });
  await inspectAction('Correct record');
  await click('Select fixture bed');
  await click('Edit bed');
  await act(async () => canvasProps().selection.onSelect('area-a'));
  await change(document.getElementById('planting-plant-spacing'), '');
  await click('Menu');
  await click('Calendar');
  assert.match(document.querySelector('dialog[open]')?.textContent ?? '', /Discard/);
  await click('Keep editing');
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 0);
  assert.equal(document.getElementById('planting-plant-spacing').value, '');
});

test('a correction of a harvested area keeps it empty when its rows are corrected', async () => {
  const harvested = rows({ lengthCm: 100, occupiedPlantPositions: [] });
  const emptied = { ...garden, beds: [{ ...garden.beds[0], areaPlan: areaPlan(harvested) }] };
  await open({ records: [record('existing', '2026-01-01', emptied)] });
  await inspectAction('Correct record');
  await click('Select fixture bed');
  await click('Edit bed');
  await act(async () => canvasProps().selection.onSelect('area-a'));
  await change(document.getElementById('planting-plant-spacing'), '25');
  const [corrected] = canvasProps().plan.areas;
  assert.equal(corrected.pattern.plantSpacingCm, 25);
  assert.deepEqual(corrected.occupiedPlantPositions, []);
});
