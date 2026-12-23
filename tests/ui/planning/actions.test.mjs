/*
 * What the planner's buttons are called and what they say they do, which of them a phone keeps
 * at the bottom, and the name of a bed that is gone.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  activityRow,
  assignTransplant,
  button,
  choosePlanDate,
  click,
  currentForm,
  day,
  editDraft,
  emulatePhone,
  open,
  planCards,
  rowButton,
  submit,
  transplantReadinessFixture,
  visible,
  withManualSowing,
} from '../../support/ui/workspace.mjs';

const at = (t) => t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });

const names = (root) => [...root.querySelectorAll('button')].map((item) => item.textContent.trim());

test('the planner has no Cancel: Back leaves it', async () => {
  await open({ records: [] });
  await editDraft();
  await click('Plan draft');
  assert.equal(button('Cancel'), undefined);
  await choosePlanDate(activityRow('Layout work'), day());
  await click('Back to draft');
  for (const label of ['Save and leave', 'Discard and leave', 'Stay']) assert.ok(button(label), label);
});

test('draft and scheduled work each say how they are taken back', async (t) => {
  at(t);
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  const row = activityRow('Seedbed sowing');
  assert.ok(rowButton(row, 'Remove from draft'));
  assert.match(row.textContent, /Remove from draft also removes the beds and areas this work would add\./);
  assert.doesNotMatch(row.textContent, /This work is in the calendar/);
  await choosePlanDate(row, '2026-03-20');
  await assignTransplant(planCards('Transplant')[0], '2026-04-25');
  await submit();
  await click('Plan draft');
  assert.match(
    planCards('Seedbed sowing')[0].textContent,
    /This work is in the calendar\. Move back to draft takes it off the calendar\./,
  );
  const spoken = visible('button').map((item) => item.getAttribute('aria-label') ?? item.textContent.trim());
  assert.equal(
    spoken.filter((name) => name === 'Back to draft').length,
    1,
    'only the header arrow goes back to the draft',
  );
  await click('Move back to draft · Seedbed sowing · Type A');
  assert.ok(activityRow('Seedbed sowing'));
});

test('work added by hand adds no bed, and says nothing of one', async () => {
  await open();
  await editDraft();
  await click('Plan draft');
  await click('Add activity');
  const [row] = visible('li fieldset[id]');
  assert.ok(rowButton(row, 'Remove from draft'));
  assert.doesNotMatch(row.textContent, /also removes the beds/);
});

test('in Italian each action of the planner has its own words', async (t) => {
  at(t);
  await open({ ...withManualSowing(transplantReadinessFixture()), locale: 'it' });
  await editDraft('draft-a', 'Vai alla bozza');
  await click('Pianifica bozza');
  const shown = names(currentForm());
  assert.ok(shown.includes('Metti in calendario'), shown.join(' | '));
  assert.ok(shown.includes('Metti tutto in calendario'));
  assert.ok(shown.includes('Rimuovi dalla bozza'));
  assert.ok(!shown.includes('Pianifica'));
});

test('a phone keeps only Schedule activities at the bottom', async (t) => {
  at(t);
  const restore = emulatePhone();
  try {
    await open(withManualSowing(transplantReadinessFixture()));
    await click('Garden actions');
    await click('Drafts');
    await click('Go to draft');
    await click('Plan draft');
    const pinned = currentForm().querySelector('[data-phone-form-actions]');
    assert.deepEqual(names(pinned), ['Schedule activities']);
    for (const label of ['Add activity', 'Seedbed planning']) assert.ok(names(currentForm()).includes(label), label);
  } finally {
    restore();
  }
});

for (const [bedName, group] of [
  ['Old bed', 'Old bed'],
  [undefined, 'Removed bed'],
])
  test(`work of a removed bed is listed under ${group}`, async (t) => {
    at(t);
    await open({
      ...transplantReadinessFixture(),
      activities: [
        {
          id: 'water',
          title: 'Water',
          gardenId: 'garden-a',
          sourceDraftId: 'draft-a',
          bedId: 'gone',
          bedName,
          activityType: 'care',
          plannedDate: day(),
          notes: '',
          status: 'planned',
          version: 1,
          order: 1,
        },
      ],
    });
    await editDraft();
    await click('Plan draft');
    const groups = [...currentForm().querySelectorAll('[data-draft-activity-group] > summary')];
    assert.ok(
      groups.some((item) => item.textContent.startsWith(group)),
      groups.map((item) => item.textContent).join(' | '),
    );
    assert.ok(!groups.some((item) => item.textContent.startsWith('Whole garden')));
  });
