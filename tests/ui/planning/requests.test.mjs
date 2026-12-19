/*
 * How the planner runs its requests: what it says follows the language, a refused request is
 * sent next time as a new one, and the read of the review after Record done leaves nothing to
 * save.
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
  day,
  editDraft,
  f,
  field,
  GardensWorkspace,
  h,
  I18nProvider,
  manualPlan,
  open,
  planRows,
  root,
  rowButton,
  visible,
} from '../../support/ui/workspace.mjs';

const noConnection = /Could not connect\. Check your connection and try again\./;

const shown = (selector) =>
  visible(selector)
    .map((item) => item.textContent)
    .join(' | ');

const inItalian = () => act(async () => root.render(h(I18nProvider, { locale: 'it' }, h(GardensWorkspace))));

test('a planner error shown before a language switch shows in the new language', async () => {
  await open();
  await editDraft();
  await manualPlan();
  await choosePlanDate(planRows()[0], day());
  f().failing('savePlan');
  await act(async () => rowButton(planRows()[0], 'Schedule').click());
  assert.match(shown('[role="alert"]'), noConnection);
  await inItalian();
  assert.match(shown('[role="alert"]'), /Connessione non riuscita/);
});

test('a planner status shown before a language switch shows in the new language', async () => {
  await open();
  await editDraft();
  await manualPlan();
  await change(field('Title'), 'Reviewed plan');
  await choosePlanDate(planRows()[0], day());
  await act(async () => rowButton(planRows()[0], 'Schedule').click());
  assert.match(shown('[role="status"]'), /“Reviewed plan” was scheduled\./);
  await inItalian();
  assert.match(shown('[role="status"]'), /«Reviewed plan» è stata pianificata\./);
});

test('a schedule the server refused is sent again as a new request', async () => {
  await open();
  await editDraft();
  await manualPlan();
  await choosePlanDate(planRows()[0], day());
  f().failing('savePlan', { code: '42501' });
  await act(async () => rowButton(planRows()[0], 'Schedule').click());
  assert.notEqual(shown('[role="alert"]'), '');
  f().planSave = undefined;
  await act(async () => rowButton(planRows()[0], 'Schedule').click());
  const requests = f().scheduleRequests;
  assert.equal(requests.length, 2);
  assert.notEqual(requests[1], requests[0], 'a refusal wrote nothing: its id is not sent again');
  assert.equal(f().tasks.length, 1);
});

test('Back to draft while the review is read again after Record done leaves without asking', async () => {
  await open({ historyEvents: [] });
  await editDraft();
  await click('Plan draft');
  const row = activityRow('Layout work');
  await choosePlanDate(row, day());
  await act(async () => rowButton(row, 'Record done').click());
  await act(async () => document.querySelector('dialog[open] input[type="checkbox"]').click());
  let release;
  f().reviewRead = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  await click('Record done');
  assert.ok(release, 'the review is read again after the record');
  await click('Back to draft');
  assert.equal(button('Save and leave'), undefined, 'nothing is left to save');
  assert.equal(button('Plan draft')?.disabled, false, 'the draft is shown again');
  await act(async () => release());
});

test(
  'with other rows changed, the leave prompt during the read after Record done waits for it',
  { todo: 'red: the leave prompt waits for the read (Stage 6)' },
  async () => {
    await open({ historyEvents: [] });
    await editDraft();
    await click('Plan draft');
    await click('Add activity');
    const row = activityRow('Layout work');
    await choosePlanDate(row, day());
    await act(async () => rowButton(row, 'Record done').click());
    await act(async () => document.querySelector('dialog[open] input[type="checkbox"]').click());
    let release;
    f().reviewRead = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    await click('Record done');
    await click('Back to draft');
    assert.equal(button('Save and leave')?.disabled, true, 'nothing can be saved while the review is read');
    await act(async () => release());
    assert.equal(button('Save and leave')?.disabled, false);
    assert.equal(shown('[role="alert"]'), '');
  },
);

test(
  'a plan Record done could not keep in this browser says so after the review is read',
  { todo: 'red: the read keeps the failure of the record (Stage 6)' },
  async (t) => {
    await open({ historyEvents: [] });
    await editDraft();
    await click('Plan draft');
    const row = activityRow('Layout work');
    await choosePlanDate(row, day());
    await act(async () => rowButton(row, 'Record done').click());
    await act(async () => document.querySelector('dialog[open] input[type="checkbox"]').click());
    for (const method of ['setItem', 'removeItem'])
      t.mock.method(window.Storage.prototype, method, () => {
        throw new Error('Quota exceeded');
      });
    await click('Record done');
    assert.match(shown('[role="alert"]'), /This browser could not save your Plan edits/);
  },
);
