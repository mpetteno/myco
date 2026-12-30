/*
 * The planner's Use suggested dates: which activities it fills, in one press, what it leaves, and its Undo.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  activityRow,
  button,
  choosePlanDate,
  click,
  currentForm,
  editDraft,
  emulatePhone,
  open,
  planCalendar,
  planCards,
  rowButton,
  transplantReadinessFixture,
  withManualSowing,
} from '../../support/ui/workspace.mjs';

const notice = () =>
  [...currentForm().querySelectorAll('[role="status"]')]
    .map((line) => line.textContent)
    .find((text) => /added|aggiunt/.test(text));

const dateOf = (row) => /Selected date · (\w+ \d+, \d+)/.exec(row.textContent)?.[1];

// A bed to prepare and to sow in place, both without a date, and an activity of its own.
async function openPlan(t, { bySeedbed = false } = {}) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  if (!bySeedbed) fixture.drafts[0].document.seedbed.links = [];
  fixture.activityProposals.push({ type: 'layout', bedId: fixture.bed.id });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
}

const press = async (label) => {
  const target = button(label);
  assert.ok(target, `No button "${label}"`);
  await act(async () => {
    target.focus();
    target.click();
  });
};

test('one press gives every activity its suggested date, those that wait for another one too', async (t) => {
  await openPlan(t);
  const sowing = activityRow('Direct sowing');
  const preparation = activityRow('Layout work');
  assert.ok(rowButton(sowing, 'Use suggested date'));
  assert.equal(rowButton(preparation, 'Use suggested date'), undefined, 'it waits for the date of the sowing');
  await press('Use suggested dates');
  assert.ok(dateOf(sowing));
  assert.ok(dateOf(preparation));
  assert.ok(new Date(dateOf(preparation)) < new Date(dateOf(sowing)));
  assert.equal(notice(), '2 dates added');
  assert.equal(button('Use suggested dates'), undefined, 'nothing is left to fill');
  assert.equal(document.activeElement, button('Undo'));
});

test('Undo takes the added dates away', async (t) => {
  await openPlan(t);
  const sowing = activityRow('Direct sowing');
  const preparation = activityRow('Layout work');
  await press('Use suggested dates');
  await press('Undo');
  assert.equal(dateOf(sowing), undefined);
  assert.equal(dateOf(preparation), undefined);
  assert.equal(notice(), undefined);
  assert.equal(document.activeElement, button('Use suggested dates'));
});

test('Undo leaves a date chosen since the dates were added', async (t) => {
  await openPlan(t);
  const sowing = activityRow('Direct sowing');
  const preparation = activityRow('Layout work');
  await press('Use suggested dates');
  await choosePlanDate(preparation, '2026-04-04');
  assert.equal(notice(), '1 date added', 'the date chosen by hand is no longer one of them');
  await press('Undo');
  assert.equal(dateOf(sowing), undefined);
  assert.equal(dateOf(preparation), 'Apr 4, 2026');
});

test('a date already chosen stays when the suggested dates are added', async (t) => {
  await openPlan(t);
  const sowing = activityRow('Direct sowing');
  await choosePlanDate(sowing, '2026-04-22');
  await press('Use suggested dates');
  assert.equal(dateOf(sowing), 'Apr 22, 2026');
  assert.equal(notice(), '1 date added');
});

test('an activity without a suggestion stays undated', async (t) => {
  await openPlan(t);
  await click('Add activity');
  const manual = activityRow('Other');
  await press('Use suggested dates');
  assert.equal(dateOf(manual), undefined);
});

test('a transplant takes its suggested date with all its plants', async (t) => {
  await openPlan(t, { bySeedbed: true });
  await press('Use suggested dates');
  const card = planCards('Transplant')[0];
  assert.match(card.querySelector(':scope > summary').textContent, /\w+ \d+, 2026$/);
  await act(async () => card.querySelector(':scope > summary').click());
  assert.match(planCalendar(card).textContent, /◐ 6/);
});

test('the button and its words are in Italian, on a phone too', async (t) => {
  t.after(emulatePhone());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed.links = [];
  await open({ ...fixture, locale: 'it' });
  await click('Bozze');
  await click('Vai alla bozza');
  await click('Pianifica bozza');
  await press('Usa le date suggerite');
  assert.equal(notice(), '1 data aggiunta');
  assert.ok(button('Annulla'));
});

test('the calendar of a sowing goes to the date it is given, wherever it was', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  const calendar = () => planCalendar(planCards('Seedbed')[0]);
  const chosen = () =>
    calendar().querySelector('button[data-month-day][aria-pressed="true"]')?.getAttribute('aria-label');
  await act(async () => rowButton(calendar(), 'Today').click());
  assert.match(chosen(), /Mar 10/);
  await press('Use suggested dates');
  assert.match(chosen(), /Mar 21/);
});
