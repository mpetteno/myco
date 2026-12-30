/* Closing a draft from its plan, once all its work is done. */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  button,
  click,
  currentForm,
  draft,
  editDraft,
  emulatePhone,
  f,
  garden,
  open,
  switchPage,
  tick,
  visible,
} from '../../support/ui/workspace.mjs';

const work = (id, status, plannedSourceVersion = 1) => ({
  id,
  bedId: garden.beds[0].id,
  status,
  gardenId: garden.id,
  sourceDraftId: 'draft-a',
  plannedSourceVersion,
  activityType: 'care',
  draftActivity: true,
  recordsLayout: false,
  title: id,
  notes: '',
  version: 1,
  order: 1,
  plannedDate: '2026-03-10',
  ...(status === 'completed' && { completedDate: '2026-03-10' }),
});

async function openPlan(fixture) {
  await open({ drafts: [draft('draft-a', 'Spring', garden)], ...fixture });
  await editDraft();
  await click('Plan draft');
}

const waits = /You can close the draft once all its activities are completed/;

test('a draft closes from its plan once all its work is done, and the plan closes with it', async () => {
  await openPlan({ activities: [work('Weed', 'completed'), work('Prune', 'cancelled')] });
  assert.equal(button('Close draft').disabled, false);
  assert.doesNotMatch(currentForm().textContent, waits);
  await click('Close draft');
  assert.ok(f().drafts[0].closedAt);
  assert.equal(document.querySelector('[data-timeline-form]'), null);
  assert.ok(button('Closed drafts'));
});

for (const [left, fixture] of [
  ['on the calendar', { activities: [work('Weed', 'completed'), work('Prune', 'planned')] }],
  [
    'not on the calendar yet',
    { activities: [work('Weed', 'completed')], activityProposals: [{ type: 'care', bedId: garden.beds[0].id }] },
  ],
  ['all cancelled', { activities: [work('Prune', 'cancelled')] }],
])
  test(`a draft with work ${left} cannot be closed from its plan, which says why`, async () => {
    await openPlan(fixture);
    assert.equal(button('Close draft').disabled, true);
    assert.match(currentForm().textContent, waits);
  });

test('recording the last activity in the plan lets the draft be closed', async () => {
  await openPlan({ activities: [work('Weed', 'planned')] });
  assert.equal(button('Close draft').disabled, true);
  await tick('Select “Weed”');
  await click('Record selected');
  await tick('I confirm all this work is done');
  await click('Record 1 activity');
  assert.equal(button('Close draft').disabled, false);
  await click('Close draft');
  assert.ok(f().drafts[0].closedAt);
});

test('a draft changed after its work was done can still be closed from its plan', async () => {
  await openPlan({ activities: [work('Weed', 'completed', 0)] });
  assert.equal(button('Close draft').disabled, false);
});

test('a draft reopened after closing and changed since its work was done still lists that work', async () => {
  // Closed at a version later than the one the work was done from.
  const closed = { ...draft('draft-a', 'Spring', garden), version: 2, closedAt: '2026-03-11T10:00:00Z' };
  await open({ drafts: [closed], activities: [work('Weed', 'completed'), work('Prune', 'cancelled')] });
  await switchPage('drafts');
  await click('Closed drafts');
  await click('Reopen draft');
  assert.equal(f().drafts[0].closedAt, undefined);
  await editDraft();
  await click('Plan draft');
  assert.match(currentForm().textContent, /Weed/);
  assert.doesNotMatch(currentForm().textContent, /Prune/, 'work cancelled before the change is not listed');
  assert.equal(button('Close draft').disabled, false);
});

test('a refused closing keeps the plan open and says why', async () => {
  await openPlan({ activities: [work('Weed', 'completed')] });
  f().drafts[0].version += 1;
  await click('Close draft');
  assert.equal(f().drafts[0].closedAt, undefined);
  assert.ok(currentForm());
  assert.ok(visible('[role="alert"]').length);
});

test('a draft recorded without scheduling closes from its plan too', async () => {
  await openPlan({
    records: [
      {
        id: 'recorded',
        gardenId: garden.id,
        kind: 'layout',
        title: 'Spring',
        notes: '',
        date: '2026-03-10',
        recordedAt: '2026-03-10',
        actorId: null,
        order: 1,
        version: 1,
        sourceDraftId: 'draft-a',
        sourceDraftVersion: 1,
        scene: garden,
      },
    ],
  });
  assert.equal(button('Schedule activities'), undefined);
  await click('Close draft');
  assert.ok(f().drafts[0].closedAt);
});

test('on a phone a draft whose work is all done closes from its plan, which closes with it', async (t) => {
  t.after(emulatePhone());
  await open({
    drafts: [draft('draft-a', 'Spring', garden)],
    activities: [work('Weed', 'completed'), work('Prune', 'cancelled')],
  });
  // A phone has the drafts in a page of their own.
  await click('Drafts');
  await click('Go to draft');
  await click('Plan draft');
  await click('Close draft');
  assert.ok(f().drafts[0].closedAt);
  assert.equal(currentForm(), undefined);
  assert.ok(button('Closed drafts'));
});
