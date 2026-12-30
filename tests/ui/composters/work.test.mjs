/*
 * The work of a draft's composters: what Plan draft lists for each one changed, how it is
 * scheduled or recorded, what taking it out of the draft gives back, and its kind in the lists.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  agenda,
  calendar,
  canvasProps,
  change,
  choosePlanDate,
  click,
  day,
  draft,
  editDraft,
  emulatePhone,
  f,
  garden,
  open,
  planRows,
  record,
  rowButton,
  submit,
  visible,
} from '../../support/ui/workspace.mjs';

const bin = { id: crypto.randomUUID(), name: 'Bin A', shape: 'cube', sideCm: 50, xCm: 300, yCm: 0 };
const old = { id: crypto.randomUUID(), name: 'Bin B', shape: 'cylinder', radiusCm: 25, heightCm: 80, xCm: 400, yCm: 0 };
const added = { ...bin, id: crypto.randomUUID(), name: 'Bin C', sideCm: 100, yCm: 300 };
const moved = { ...bin, yCm: 100 };

const titles = () => planRows().map((row) => row.querySelector('legend').textContent);

async function openPlan(composters, options = {}) {
  await open({
    records: [record('current', '2026-01-03', { ...garden, composters: [bin, old] })],
    drafts: [draft('draft-a', 'Spring', { ...garden, composters })],
    ...options,
  });
  await editDraft();
  await click('Plan draft');
}

test('Plan draft lists one work for each composter added, moved, changed or removed', async () => {
  await openPlan([moved, added]);
  assert.deepEqual(titles().sort(), ['Add composter · Bin C', 'Move composter · Bin A', 'Remove composter · Bin B']);
});

test('a composter renamed, resized and moved is one work to edit it', async () => {
  await openPlan([{ ...moved, name: 'Big bin', sideCm: 60 }, old]);
  assert.deepEqual(titles(), ['Edit composter · Big bin']);
});

test('in Italian the work is worded in Italian', async () => {
  await open({
    locale: 'it',
    records: [record('current', '2026-01-03', { ...garden, composters: [bin] })],
    drafts: [draft('draft-a', 'Spring', { ...garden, composters: [moved] })],
  });
  await editDraft('draft-a', 'Vai alla bozza');
  await click('Pianifica bozza');
  const legends = visible('form[data-timeline-form] legend').map((legend) => legend.textContent);
  assert.ok(legends.includes('Sposta compostiera · Bin A'), legends.join(', '));
});

test('on a phone, Plan draft lists the work of each composter the draft changed', async (t) => {
  t.after(emulatePhone());
  await open({
    records: [record('current', '2026-01-03', { ...garden, composters: [bin, old] })],
    drafts: [draft('draft-a', 'Spring', { ...garden, composters: [moved, added] })],
  });
  await click('Drafts');
  await click('Go to draft');
  await click('Plan draft');
  assert.deepEqual(titles().sort(), ['Add composter · Bin C', 'Move composter · Bin A', 'Remove composter · Bin B']);
});

test('a composter work is scheduled on its own day, for its composter', async () => {
  await openPlan([moved, old]);
  await choosePlanDate(planRows()[0], '2027-04-03');
  await submit();
  const [activity] = f().activities;
  assert.deepEqual([activity.activityType, activity.plannedDate], ['composter', '2027-04-03']);
  assert.equal(activity.title, 'Move composter · Bin A');
  assert.equal(f().planWrites.at(-1).details.composterId, bin.id);
  assert.match(activity.workItems[0].text, /Bin A/);
});

test('taking a composter work out of the draft puts the composter back', async () => {
  await openPlan([moved, old, added]);
  const row = (title) => planRows().find((item) => item.querySelector('legend').textContent === title);
  await act(async () => rowButton(row('Move composter · Bin A'), 'Remove from draft').click());
  await act(async () => rowButton(row('Add composter · Bin C'), 'Remove from draft').click());
  await click('Save draft changes');
  assert.deepEqual(f().drafts[0].document.composters, [bin, old]);
  await click('Back to draft');
  assert.deepEqual(canvasProps('garden').composters, [bin, old]);
});

test('a composter work is of the kind Composter in the calendar', async () => {
  const work = {
    id: 'move',
    gardenId: garden.id,
    bedId: '',
    activityType: 'composter',
    plannedDate: day(),
    title: 'Move composter · Bin A',
    notes: '',
    version: 1,
    order: 1,
    status: 'planned',
  };
  await open({ activities: [work, { ...work, id: 'care', activityType: 'care', title: 'Water', order: 2 }] });
  await calendar();
  await click('Filters');
  await change(
    visible('aside select').find((item) => item.querySelector('option[value="harvest"]')),
    'composter',
  );
  assert.deepEqual(
    agenda().map((item) => item.querySelector('strong').textContent),
    ['Move composter · Bin A'],
  );
});
