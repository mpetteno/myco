/*
 * The instructions of a draft activity in the planner: they follow the draft until a person changes
 * or removes them, name the planting hole where the catalogue asks for it, and go on the calendar
 * as they are shown.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { careRule } from '../../support/fixtures/care.mjs';
import { labelled } from '../../support/ui/dom.mjs';
import { settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  activityList,
  activityRow,
  change,
  choosePlanDate,
  click,
  currentForm,
  editDraft,
  emulatePhone,
  f,
  open,
  planCards,
  root,
  rowButton,
  transplantReadinessFixture,
} from '../../support/ui/workspace.mjs';

const planting = () => activityRow('Direct sowing');

const instructions = () => [...planting().querySelectorAll('ol textarea')];

const texts = () => instructions().map(({ value }) => value);

const ticks = () => planting().querySelectorAll('ol input[type=checkbox]');

const removeSecond = () => act(async () => planting().querySelector('button[aria-label="Remove work item 2"]').click());

// A draft with one area to plant, whose crop is fed in the planting hole.
function plantingFixture() {
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed = { links: [], manual: [] };
  fixture.references.plant_guidance[0].feed_in_planting_hole = true;
  return fixture;
}

async function openPlanner(fixture) {
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await settle();
}

// The planner opened again on the same draft, once its bed has another name.
async function reopenedAs(name) {
  const fixture = f();
  await act(async () => root.unmount());
  const [draft] = fixture.drafts;
  draft.document = { ...draft.document, beds: draft.document.beds.map((bed) => ({ ...bed, name })) };
  await openPlanner(fixture);
}

test('the instructions name the rows and the planting hole, with ticks once there are two', async () => {
  await openPlanner(plantingFixture());
  assert.equal(texts().length, 2);
  assert.match(texts()[0], /^Plant \d+ Type A plants in .+ · Area 1\. In 2 rows .+ apart, one plant every/);
  assert.equal(texts()[1], 'Add fertilizer to the planting hole: Type A.');
  assert.equal(ticks().length, 2);
  await removeSecond();
  assert.equal(texts().length, 1);
  assert.equal(ticks().length, 0);
});

test('a line of work and its tick are named by their number, and the title and the notes by their labels', async () => {
  await openPlanner(plantingFixture());
  assert.equal(labelled('Work item 1', planting()), instructions()[0]);
  assert.equal(labelled('Work item 2', planting()), instructions()[1]);
  assert.equal(labelled('Mark work item 2 done', planting()), ticks()[1]);
  assert.equal(labelled('Title', planting()).localName, 'input');
  assert.equal(labelled('Notes', planting()).localName, 'textarea');
});

test('a transplant of all the plants says how they are laid out, as a planting does', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Plan draft');
  const [card] = planCards('Transplant');
  await act(async () => card.querySelector(':scope > summary').click());
  await choosePlanDate(card, '2026-04-20');
  await act(async () => rowButton(card, 'Schedule').click());
  // Saved, the line holds the mark of the area's number, and the work keeps the number.
  assert.match(
    f().activities[0].workItems[0].text,
    /^Plant 6 Type A plants in .+ · Area \{#\}\. In 2 rows .+ apart, one plant every/,
  );
  assert.equal(f().activities[0].areaNumbers, '1');
});

test('instructions follow a changed draft, except those a person changed or removed', async () => {
  await openPlanner(plantingFixture());
  await removeSecond();
  await click('Save draft changes');
  await reopenedAs('North bed');
  assert.equal(texts().length, 1);
  assert.match(texts()[0], /in North bed · Area 1/);

  await change(instructions()[0], 'Plant after the rain');
  await click('Save draft changes');
  await reopenedAs('South bed');
  assert.deepEqual(texts(), ['Plant after the rain']);

  await act(async () => rowButton(planting(), 'Write again from the plan').click());
  assert.equal(texts().length, 2);
  assert.match(texts()[0], /in South bed · Area 1/);
});

test('the instructions shown go on the calendar, without what only the draft needs', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await openPlanner(plantingFixture());
  await change(instructions()[1], 'A handful of pellets in each hole');
  const shown = texts();
  await choosePlanDate(planting(), '2026-05-02');
  await act(async () => rowButton(planting(), 'Schedule').click());
  const { details } = f().planWrites[0];
  // A line left as the plan wrote it is saved with the mark of the area's number, here 1.
  assert.deepEqual(
    details.workItems.map(({ text }) => text.replaceAll('{#}', '1')),
    shown,
  );
  assert.match(details.workItems[0].text, / · Area \{#\}\. /);
  assert.equal('removedWork' in details, false);
});

test('a title typed back as the plan writes it follows the number of its area again', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await openPlanner(plantingFixture());
  const title = () => labelled('Title', planting());
  const written = 'Direct sowing · Type A · Area 1';
  assert.equal(title().value, written, 'the field shows the number of the area');
  await change(title(), 'Direct sowing of Area 1, by the fence');
  await change(title(), written);
  await choosePlanDate(planting(), '2026-05-02');
  await act(async () => rowButton(planting(), 'Schedule').click());
  assert.equal(f().planWrites[0].details.title, 'Direct sowing · Type A · Area {#}');
});

test('a line a person changes is saved as typed, even typed back as the plan wrote it', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await openPlanner(plantingFixture());
  const [first] = texts();
  // A line a person changed is theirs from then on, as the plan no longer writes it.
  await change(instructions()[0], 'Plant in Area 1 after the rain');
  await change(instructions()[0], first);
  await change(instructions()[1], 'A handful of pellets in Area 1');
  await choosePlanDate(planting(), '2026-05-02');
  await act(async () => rowButton(planting(), 'Schedule').click());
  const [{ details }] = f().planWrites;
  assert.deepEqual(
    details.workItems.map(({ text }) => text),
    [first, 'A handful of pellets in Area 1'],
  );
});

test('a title a person wrote goes on the calendar as they typed it', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await openPlanner(plantingFixture());
  await change(labelled('Title', planting()), 'Direct sowing of Area 1, by the fence');
  assert.equal(planting().querySelector('legend').textContent, 'Direct sowing of Area 1, by the fence');
  await choosePlanDate(planting(), '2026-05-02');
  await act(async () => rowButton(planting(), 'Schedule').click());
  assert.equal(f().planWrites[0].details.title, 'Direct sowing of Area 1, by the fence');
});

test('work on the calendar shows in the plan the number its area has in the draft now', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await openPlanner(plantingFixture());
  await choosePlanDate(planting(), '2026-05-02');
  await act(async () => rowButton(planting(), 'Schedule').click());
  const [scheduled] = f().activities;
  assert.deepEqual([scheduled.title, scheduled.areaNumbers], ['Direct sowing · Type A · Area {#}', '1']);
  assert.match(activityList().textContent, /Direct sowing · Type A · Area 1/);

  // The draft gets an area before it: its own is the second now, though the calendar still has it as the first.
  const fixture = f();
  await act(async () => root.unmount());
  const [draft] = fixture.drafts;
  const [bed] = draft.document.beds;
  const [area] = bed.areaPlan.areas;
  const areas = [
    { ...area, id: 'before', xCm: 0, widthCm: 20 },
    { ...area, xCm: 30, widthCm: 60 },
  ];
  draft.document = { ...draft.document, beds: [{ ...bed, areaPlan: { ...bed.areaPlan, areas } }] };
  await openPlanner(fixture);
  assert.match(activityList().textContent, /Direct sowing · Type A · Area 2/);
  assert.doesNotMatch(activityList().textContent, /Direct sowing · Type A · Area 1/);
  assert.equal(f().activities[0].areaNumbers, '1');
});

// A care rule of the crop planted, asked on the planting day.
const plantingCare = (fixture, values = {}) =>
  careRule({
    id: 'net',
    crop_id: fixture.crop.id,
    kind: 'protection',
    name: 'Cover with a net',
    notes: 'Close it at the ground.',
    start_days: 0,
    ...values,
  });

test('the instructions end with the care of the planting day, and go on the calendar with it', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = plantingFixture();
  fixture.references.care_rules = [
    plantingCare(fixture),
    // Care for later is no part of the planting work: it comes with the care to do.
    plantingCare(fixture, { id: 'hoe', name: 'Hoe the rows', start_days: 20 }),
  ];
  await openPlanner(fixture);
  assert.deepEqual(texts().slice(1), [
    'Add fertilizer to the planting hole: Type A.',
    'Cover with a net: Type A. Close it at the ground.',
  ]);
  assert.equal(ticks().length, 3);
  await choosePlanDate(planting(), '2026-05-02');
  await act(async () => rowButton(planting(), 'Schedule').click());
  assert.equal(f().planWrites[0].details.workItems.at(-1).text, 'Cover with a net: Type A. Close it at the ground.');
});

test('care of the planting day with a season leaves work planned outside it', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = plantingFixture();
  fixture.references.care_rules = [plantingCare(fixture, { name: 'Shade the plants', start_month: 6, end_month: 8 })];
  await openPlanner(fixture);
  // No day yet: the line is there.
  assert.match(texts().at(-1), /^Shade the plants: Type A\./);
  await choosePlanDate(planting(), '2026-05-02');
  assert.equal(texts().at(-1), 'Add fertilizer to the planting hole: Type A.');
  await choosePlanDate(planting(), '2026-06-12');
  assert.match(texts().at(-1), /^Shade the plants: Type A\./);
});

test('on a phone the instructions shown go on the calendar', async (t) => {
  t.after(emulatePhone());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(plantingFixture());
  // A phone has the drafts in a page of their own.
  await click('Drafts');
  await click('Go to draft');
  await click('Plan draft');
  await settle();
  await change(instructions()[1], 'A handful of pellets in each hole');
  const shown = texts();
  await choosePlanDate(planting(), '2026-05-02');
  await act(async () => rowButton(planting(), 'Schedule').click());
  assert.deepEqual(
    f().planWrites[0].details.workItems.map(({ text }) => text.replaceAll('{#}', '1')),
    shown,
  );
});

test('in Italian the instructions say how many plants go where, in how many rows and how far apart', async () => {
  await open({ ...plantingFixture(), locale: 'it' });
  await editDraft('draft-a', 'Vai alla bozza');
  await click('Pianifica bozza');
  await settle();
  const sowing = [...currentForm().querySelectorAll('li fieldset[id]')].find((row) =>
    row.querySelector('legend').textContent.startsWith('Semina diretta · Type A · Area 1'),
  );
  const [rows, hole] = [...sowing.querySelectorAll('ol textarea')].map(({ value }) => value);
  assert.match(
    rows,
    /^Pianta 6 piante di Type A in Herbs · Area 1\. In 2 file a \d+ cm l’una dall’altra, una pianta ogni \d+ cm/,
  );
  assert.equal(hole, 'Aggiungi concime nella buca di impianto: Type A.');
});
