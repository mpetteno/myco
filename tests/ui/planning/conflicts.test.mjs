/*
 * A plan someone else changed: every conflict offers Reload plan, which reads the draft and its
 * rows as they are now and keeps what the person typed. A schedule the server refuses names the
 * activity it stopped at.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  activityRow,
  button,
  change,
  chooser,
  choosePlanDate,
  click,
  currentForm,
  draft,
  editDraft,
  f,
  open,
  planDay,
  planRows,
  rowButton,
  submit,
  transplantReadinessFixture,
  visible,
  withManualSowing,
} from '../../support/ui/workspace.mjs';

async function openPlan(t) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
}

const note = (row) => row.querySelector('textarea');

const titleField = (row) => row.querySelector('input[maxlength="120"]');

const titled = (title) => planRows().find((row) => titleField(row)?.value === title);

// The activity just added, which has no title of its own yet.
const otherRow = () => planRows().find((row) => titleField(row)?.value.startsWith('Other'));

// An activity added by hand and saved with the plan.
async function saveFence() {
  await click('Add activity');
  const { id } = otherRow();
  await change(titleField(document.getElementById(id)), 'Fence');
  await change(note(document.getElementById(id)), 'Old note');
  await click('Save draft changes');
}

// Another member saves the plan's list, with `change` made to its fence.
function fenceChangedElsewhere(change) {
  const [{ id }] = f().drafts;
  const { version, rows } = f().draftActivities[id];
  const next = rows.flatMap((row) => (row.title === 'Fence' ? change(row) : [row]));
  f().draftActivities = { [id]: { version: version + 1, rows: next } };
}

// The draft takes the seedbed, and the plan's rows are refused as out of date.
async function saveSeedbedQuantity() {
  await click('Seedbed planning');
  await click('Edit manual sowing');
  await change(document.getElementById('seedbed-manual-quantity'), '9');
  await submit();
  await act(async () => {});
}

test('Reload plan keeps what was typed over the rows another member saved', async (t) => {
  await openPlan(t);
  await click('Save draft changes').catch(() => {});
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-20');
  await click('Save draft changes');
  const { id } = f().drafts[0];
  const saved = f().draftActivities[id];
  // Another member dated the same row on another day since.
  const theirs = saved.rows.map((row) => ({ ...row, plannedDate: '2026-03-25' }));
  f().draftActivities = { [id]: { version: saved.version + 1, rows: theirs } };
  await change(note(activityRow('Seedbed sowing')), 'Keep the tray indoors.');
  await click('Save draft changes');
  assert.match(currentForm().textContent, /Someone changed this plan/);
  await click('Reload plan');
  const row = activityRow('Seedbed sowing');
  assert.equal(note(row).value, 'Keep the tray indoors.', 'what was typed here stays');
  assert.equal(planDay(row, '2026-03-25').getAttribute('aria-pressed'), 'true', 'their day is shown');
  await click('Save draft changes');
  assert.match(currentForm().textContent, /Draft changes saved/);
  const stored = f().draftActivities[id].rows.find((item) => item.activityType === 'seedbed_sowing');
  assert.deepEqual([stored.plannedDate, stored.notes], ['2026-03-25', 'Keep the tray indoors.']);
});

test('an activity added here is still there after Reload plan', async (t) => {
  await openPlan(t);
  await click('Add activity');
  await change(planRows().at(-1).querySelector('input[maxlength="120"]'), 'Mend the fence');
  f().draftActivities = { [f().drafts[0].id]: { version: 4, rows: [] } };
  await click('Save draft changes');
  await click('Reload plan');
  assert.ok(planRows().some((row) => row.querySelector('input[maxlength="120"]').value === 'Mend the fence'));
});

test('an activity scheduled here is not a draft again when another member saved the plan', async (t) => {
  await openPlan(t);
  await saveFence();
  fenceChangedElsewhere((row) => [{ ...row, notes: 'New note' }]);
  const { id } = titled('Fence');
  await choosePlanDate(document.getElementById(id), '2026-03-20');
  await act(async () => rowButton(document.getElementById(id), 'Schedule').click());
  assert.deepEqual(
    f()
      .activities.filter((item) => item.title === 'Fence')
      .map((item) => item.status),
    ['planned'],
  );
  await click('Reload plan');
  assert.equal(titled('Fence'), undefined);
  const [saved] = Object.values(f().draftActivities);
  assert.ok(!saved.rows.some((row) => row.title === 'Fence'), 'nor in the list saved with the draft');
});

test('a schedule refused for a draft saved elsewhere reloads it', async (t) => {
  await openPlan(t);
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-20');
  // Another tab saved the draft.
  f().drafts[0].version += 1;
  f().failing('savePlan', { code: '40001' });
  await submit();
  assert.match(currentForm().textContent, /Someone changed this plan/);
  f().planSave = undefined;
  await click('Reload plan');
  assert.equal(button('Reload plan'), undefined);
  assert.equal(planDay(activityRow('Seedbed sowing'), '2026-03-20').getAttribute('aria-pressed'), 'true');
  await click('Save draft changes');
  assert.match(currentForm().textContent, /Draft changes saved/);
});

test('a schedule the server refuses names its activity and opens it', async (t) => {
  await openPlan(t);
  const row = activityRow('Seedbed sowing');
  await choosePlanDate(row, '2026-03-20');
  f().failing('savePlan', { code: 'P4502', details: 'activity 1' });
  await submit();
  assert.match(currentForm().textContent, /“Seedbed sowing · Type A”: /);
  assert.equal(row.closest('details').open, true);
});

test('a sowing the draft kept closes its dialog when the rows are refused', async (t) => {
  await openPlan(t);
  // Another member saved the plan's rows since this one opened.
  f().draftActivities = { [f().drafts[0].id]: { version: 4, rows: [] } };
  await click('Seedbed planning');
  await click('Edit manual sowing');
  await change(document.getElementById('seedbed-manual-quantity'), '9');
  await submit();
  await act(async () => {});
  assert.equal(f().drafts[0].document.seedbed.manual[0].seeds, 9);
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.match(currentForm().textContent, /Someone changed this plan/);
  assert.ok(button('Reload plan'));
});

test('a sowing refused because the plan changed reloads it from its own dialog, with the number typed', async (t) => {
  await openPlan(t);
  await click('Seedbed planning');
  await click('Edit manual sowing');
  await change(document.getElementById('seedbed-manual-quantity'), '9');
  // Another tab saved the draft.
  f().drafts[0].version += 1;
  await submit();
  const inDialog = (label) =>
    [...document.querySelector('dialog[open]').querySelectorAll('button')].find((item) => item.textContent === label);
  assert.match(
    document.querySelector('dialog[open]').textContent,
    /Reload the plan to go on: the number you typed here stays, but unsaved removals, .* are undone\./,
  );
  await act(async () => inDialog('Reload plan').click());
  assert.equal(document.getElementById('seedbed-manual-quantity').value, '9');
  assert.equal(inDialog('Reload plan'), undefined);
  await submit();
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.equal(f().drafts[0].document.seedbed.manual[0].seeds, 9);
});

test('an activity nobody touched here is shown as another member left it, after a seedbed save too', async (t) => {
  await openPlan(t);
  await saveFence();
  fenceChangedElsewhere((row) => [{ ...row, notes: 'Theirs' }]);
  await saveSeedbedQuantity();
  await click('Reload plan');
  assert.equal(note(titled('Fence')).value, 'Theirs');
  fenceChangedElsewhere(() => []);
  await change(note(activityRow('Seedbed sowing')), 'Keep the tray indoors.');
  await click('Save draft changes');
  await click('Reload plan');
  assert.equal(titled('Fence'), undefined);
});

test('a saved activity that is gone does not come back, also when it was being changed here', async (t) => {
  await openPlan(t);
  await saveFence();
  fenceChangedElsewhere(() => []);
  await change(note(titled('Fence')), 'Mine');
  await click('Save draft changes');
  assert.match(currentForm().textContent, /stays in the activities that are still there/);
  await click('Reload plan');
  assert.equal(titled('Fence'), undefined);
});

test('the activity the plan was opened to add is still there after Reload plan', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Menu');
  await click('Calendar');
  await click('Plan activity');
  const count = planRows().length;
  f().drafts[0].version += 1;
  f().failing('savePlan', { code: '40001' });
  await act(async () => rowButton(otherRow(), 'Schedule').click());
  f().planSave = undefined;
  await click('Reload plan');
  assert.equal(planRows().length, count);
  assert.equal(planDay(otherRow(), '2026-03-10').getAttribute('aria-pressed'), 'true');
});

test('text typed in an activity whose removal is undone by Reload plan stays', async (t) => {
  await openPlan(t);
  await change(note(activityRow('Seedbed sowing')), 'Keep the tray indoors.');
  await act(async () => rowButton(activityRow('Seedbed sowing'), 'Remove from draft').click());
  f().drafts[0].version += 1;
  await click('Save draft changes');
  await click('Reload plan');
  assert.equal(note(activityRow('Seedbed sowing')).value, 'Keep the tray indoors.');
});

test('a plan read again after its page was left does not bring its draft back', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const garden = withManualSowing(transplantReadinessFixture());
  garden.drafts.push(draft('draft-b', 'Autumn', garden.garden));
  await open(garden);
  await editDraft();
  f().failing('reviewDraft');
  await click('Plan draft');
  let answer;
  f().reviewRead = () => new Promise((resolve) => (answer = resolve));
  f().drafts[0].version += 1;
  await click('Refresh plan');
  await click('Back to draft');
  await chooser();
  await change(visible('#garden-draft-choice')[0], 'draft-b');
  await click('Go to draft');
  const header = () => visible('header')[0].textContent;
  assert.match(header(), /Autumn/);
  await act(async () => answer());
  assert.match(header(), /Autumn/);
});

test('a reload that finds no connection leaves the plan and its typed text, and can be tried again', async (t) => {
  await openPlan(t);
  await change(note(activityRow('Seedbed sowing')), 'Keep the tray indoors.');
  f().draftActivities = { [f().drafts[0].id]: { version: 4, rows: [] } };
  await click('Save draft changes');
  f().failing('reviewDraft');
  await click('Reload plan');
  assert.match(currentForm().textContent, /Check your connection/);
  assert.equal(note(activityRow('Seedbed sowing')).value, 'Keep the tray indoors.');
  f().reviewRead = undefined;
  await click('Reload plan');
  assert.equal(button('Reload plan'), undefined);
  assert.equal(note(activityRow('Seedbed sowing')).value, 'Keep the tray indoors.');
});

test('Record done refused as out of date offers Reload plan behind the dialog', async (t) => {
  await openPlan(t);
  await act(async () => rowButton(activityRow('Seedbed sowing'), 'Record done').click());
  await act(async () => document.querySelector('dialog[open] input[type="checkbox"]').click());
  f().drafts[0].version += 1;
  f().failing('savePlan', { code: '40001' });
  await click('Record done');
  assert.match(document.querySelector('dialog[open]').textContent, /Someone changed this/);
  await click('Cancel');
  assert.ok(button('Reload plan'));
});

test(
  'work another member already scheduled is refused with Reload plan',
  { todo: 'red: no Reload plan is offered' },
  async (t) => {
    await openPlan(t);
    await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-20');
    f().failing('savePlan', { code: 'P4513', details: 'activity 1' });
    await submit();
    assert.match(currentForm().textContent, /already/);
    assert.ok(button('Reload plan'));
    await click('Reload plan');
    assert.equal(button('Reload plan'), undefined);
  },
);
