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
  choosePlanDate,
  click,
  currentForm,
  editDraft,
  f,
  open,
  planDay,
  planRows,
  rowButton,
  submit,
  transplantReadinessFixture,
  withManualSowing,
} from '../../support/ui/workspace.mjs';

async function openPlan(t) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
}

const note = (row) => row.querySelector('textarea');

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
