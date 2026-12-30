/*
 * The care to do in the calendars. The full calendar marks the day of each care, each on its next
 * day alone, and lists the care of the day or month shown; the calendar beside Actual state lists
 * the care to do of the garden, or of the bed it is opened on, while the garden shown is the
 * latest. See docs/activities.md, "Care after planting".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { careRule } from '../../support/fixtures/care.mjs';
import { readableDay } from '../../support/readable-day.mjs';
import { activity, agendaText, chooseScope, openCalendar, other, settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  adviceCatalogue,
  adviceReferences,
  button,
  calendar,
  change,
  click,
  emulatePhone,
  f,
  garden,
  open,
  record,
  submit,
  visible,
} from '../../support/ui/workspace.mjs';

// The garden as last recorded: two beds planted with rows of Type A.
const herbs = { ...garden.beds[0], areaPlan: areaPlan(rows({ lengthCm: 100 })) };

const roots = {
  ...herbs,
  id: 'bed-b',
  name: 'Roots',
  xCm: 200,
  areaPlan: areaPlan(rows({ id: 'area-b', lengthCm: 100 })),
};

const planted = { ...garden, beds: [herbs, roots] };

const rule = (values = {}) =>
  careRule({
    id: 'hoe',
    crop_id: 'type-a',
    name: 'Hoe the rows',
    repeat_days: 14,
    start_month: 1,
    end_month: 12,
    ...values,
  });

// A care activity of a bed for the rule above.
const care = (id, bed, values = {}) => ({
  ...activity(id, garden.id, 'Hoe the rows'),
  bedId: bed.id,
  bedName: bed.name,
  draftActivity: true,
  recordsLayout: false,
  activityChanges: [],
  care: { ruleId: 'hoe', cropIds: ['type-a'], areaIds: [bed.areaPlan.areas[0].id] },
  ...values,
});

const done = (id, bed, day) => care(id, bed, { status: 'completed', plannedDate: day, completedDate: day });

// On 20 December, a garden planted on the 5th whose crop follows one care all year round.
async function openGarden(t, values = {}) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  await open({
    records: [record('before', '2026-12-01', garden), record('planted', '2026-12-05', planted)],
    catalogue: adviceCatalogue(),
    references: { ...adviceReferences(), care_rules: [rule()] },
    careMarkRequests: [],
    ...values,
  });
  await settle();
}

const month = (name = 'Month calendar') => visible(`section[aria-label="${name}"]`)[0];

const dayButton = (date) =>
  [...month().querySelectorAll('button')].find((item) =>
    item.getAttribute('aria-label')?.startsWith(`${readableDay(date)},`),
  );

const dayLabel = (date) => dayButton(date).getAttribute('aria-label');

async function showDay(date) {
  await act(async () => dayButton(date).click());
  await settle();
}

const careSection = (within) =>
  [...within.querySelectorAll('section')].find((section) => section.querySelector('h3')?.textContent === 'Care to do');

// Each row of a list: its place lines and when it is due.
const careRows = (within) =>
  [...(careSection(within)?.querySelectorAll('article') ?? [])].map((row) =>
    [...row.querySelectorAll('li'), careState(row)].map((line) => line.textContent),
  );

// Where a care stands, to do or due on a day: what its row is described by, after its name.
const careState = (row) => document.getElementById(row.getAttribute('aria-describedby'));

const fullAgenda = () => visible('section[aria-label="Activities agenda"]')[0];
const panel = () => visible('aside[aria-label="Calendar"]')[0];

async function press(label) {
  await click(label);
  await settle();
}

async function filter(id, value) {
  if (!visible(id).length) await click('Filters');
  await change(visible(id)[0], value);
  await settle();
}

test('a care to do is named by its care and described by where it stands, as a screen reader says it', async (t) => {
  await openGarden(t);
  await openCalendar();
  const [row] = careSection(fullAgenda()).querySelectorAll('article');
  const said = (attribute) => document.getElementById(row.getAttribute(attribute)).textContent;
  assert.equal(said('aria-labelledby'), 'Hoe the rows');
  assert.equal(said('aria-describedby'), 'To do');
});

test('the full calendar marks today for the care that is due', async (t) => {
  await openGarden(t);
  await openCalendar();
  assert.equal(dayLabel('2026-12-20'), 'Dec 20, 2026, 0 activities, 1 care to do');
  assert.match(dayButton('2026-12-20').textContent, /✚/);
  assert.equal(dayLabel('2026-12-19'), 'Dec 19, 2026, 0 activities');
  assert.doesNotMatch(dayButton('2026-12-19').textContent, /✚/);
  assert.match(month().textContent, /✚ Care to do/);
});

test('the full calendar lists the care that is due with its day or its month', async (t) => {
  await openGarden(t);
  await openCalendar();
  // The calendar opens on all its dates: the care that is due is of today.
  assert.deepEqual(careRows(fullAgenda()), [['Herbs · area 1', 'Roots · area 1', 'To do']]);

  await showDay('2026-12-21');
  assert.equal(careSection(fullAgenda()), undefined);
  await showDay('2026-12-20');
  assert.equal(careRows(fullAgenda()).length, 1);
  await press('Whole month');
  assert.equal(careRows(fullAgenda()).length, 1);
  await click('Next work month');
  await settle();
  assert.equal(careSection(fullAgenda()), undefined);
});

// The full calendar of a garden where Herbs was hoed twelve days ago, and Roots has it planned for the 23rd.
async function openWithCareToCome(t) {
  await openGarden(t, {
    activities: [done('done', herbs, '2026-12-08'), care('planned', roots, { plannedDate: '2026-12-23' })],
  });
  await openCalendar();
}

test('care to come is marked on its next day alone', async (t) => {
  await openWithCareToCome(t);
  assert.equal(dayLabel('2026-12-20'), 'Dec 20, 2026, 0 activities');
  assert.equal(dayLabel('2026-12-22'), 'Dec 22, 2026, 0 activities, 1 care to do');
  // Its time after the next is not marked.
  await click('Next work month');
  await settle();
  assert.equal(dayLabel('2027-01-05'), 'Jan 5, 2027, 0 activities');
});

test('care an activity plans is that activity, not care to do', async (t) => {
  await openWithCareToCome(t);
  assert.equal(dayLabel('2026-12-23'), 'Dec 23, 2026, 1 activity');
  await showDay('2026-12-23');
  assert.equal(careSection(fullAgenda()), undefined);
  assert.match(agendaText(), /Hoe the rows/);
});

test('care to come is listed with all the dates, with its own day and with its month', async (t) => {
  await openWithCareToCome(t);
  assert.deepEqual(careRows(fullAgenda()), [['Herbs · area 1', 'Next: Dec 22, 2026']]);
  await showDay('2026-12-20');
  assert.equal(careSection(fullAgenda()), undefined);
  await showDay('2026-12-22');
  assert.deepEqual(careRows(fullAgenda()), [['Herbs · area 1', 'Next: Dec 22, 2026']]);
  await press('Whole month');
  assert.deepEqual(careRows(fullAgenda()), [['Herbs · area 1', 'Next: Dec 22, 2026']]);
});

// Records the care of today as done from the full calendar.
async function hoedToday(t) {
  await openGarden(t);
  await openCalendar();
  await showDay('2026-12-20');
  await press('Record Hoe the rows as done');
  await submit();
  await settle();
}

test('care recorded as done from the full calendar is work of that day', async (t) => {
  await hoedToday(t);
  assert.equal(f().addWrites.length, 2);
  assert.equal(dayLabel('2026-12-20'), 'Dec 20, 2026, 2 activities');
  assert.equal(careSection(fullAgenda()), undefined);
  assert.doesNotMatch(dayButton('2026-12-20').textContent, /✚/);
});

test('the mark of care recorded as done moves to its next time', async (t) => {
  await hoedToday(t);
  // The grid of December ends with the first days of January.
  assert.equal(dayLabel('2027-01-03'), 'Jan 3, 2027, 0 activities, 1 care to do');
  await showDay('2027-01-03');
  assert.deepEqual(careRows(fullAgenda()), [['Herbs · area 1', 'Roots · area 1', 'Next: Jan 3, 2027']]);
});

// The full calendar of two gardens, where Herbs was hoed two weeks ago: its care is due again, with that of Roots.
async function openWithWork(t) {
  await openGarden(t, { gardens: [garden, other], activities: [done('done', herbs, '2026-12-06')] });
  await openCalendar();
}

test('the bed chosen in the filters of the full calendar limits the care to that bed', async (t) => {
  await openWithWork(t);
  // The beds offered are those with work.
  await filter('#work-bed', `${garden.id}:bed-a`);
  assert.deepEqual(careRows(fullAgenda()), [['Herbs · area 1', 'To do']]);
  await filter('#work-bed', '');
  assert.equal(careRows(fullAgenda())[0].length, 3);
});

test('the kind of work chosen in the filters keeps the care with care alone', async (t) => {
  await openWithWork(t);
  await filter('#work-type', 'care');
  assert.equal(careRows(fullAgenda()).length, 1);
  await filter('#work-type', 'other');
  assert.equal(careSection(fullAgenda()), undefined);
  assert.doesNotMatch(month().textContent, /✚/);
});

test('the filter of completed work leaves the care to do out', async (t) => {
  await openWithWork(t);
  await filter('#work-status', 'completed');
  assert.equal(careSection(fullAgenda()), undefined);
  await filter('#work-status', '');
  assert.equal(careRows(fullAgenda()).length, 1);
});

test('the care is listed for its own garden: with every garden, not without that one', async (t) => {
  await openWithWork(t);
  await chooseScope('all');
  assert.equal(careRows(fullAgenda()).length, 1);
  await chooseScope('selected');
  const boxes = visible('fieldset')
    .find((fieldset) => fieldset.querySelector('legend')?.textContent === 'Choose gardens')
    .querySelectorAll('input[type="checkbox"]');
  await act(async () => boxes[1].click());
  await act(async () => boxes[0].click());
  await settle();
  assert.equal(careSection(fullAgenda()), undefined);
  assert.doesNotMatch(month().textContent, /✚/);
});

test('the calendar beside Actual state lists the care to do of the garden', async (t) => {
  await openGarden(t);
  await calendar();
  await settle();
  assert.deepEqual(careRows(panel()), [['Herbs · area 1', 'Roots · area 1', 'To do']]);
  // Its grid marks the work alone.
  assert.doesNotMatch(month().textContent, /✚/);
  assert.ok(button('Skip Hoe the rows'));
});

// The calendar beside Actual state, opened on the bed Herbs.
async function openOnBed(t) {
  await openGarden(t);
  await click('Select fixture bed');
  await click('Inspect bed');
  await settle();
  await calendar();
  await settle();
}

test('the calendar opened on a bed lists the care to do of that bed', async (t) => {
  await openOnBed(t);
  assert.deepEqual(careRows(panel()), [['Herbs · area 1', 'To do']]);
});

test('care recorded as done from the calendar of a bed is recorded for that bed alone', async (t) => {
  await openOnBed(t);
  await press('Record Hoe the rows as done');
  await submit();
  await settle();
  assert.deepEqual(
    f().addWrites.map(({ details }) => details.bedId),
    ['bed-a'],
  );
  assert.equal(careSection(panel()), undefined);
});

test('the calendar beside Actual state lists no care while an earlier garden is shown', async (t) => {
  await openGarden(t);
  await calendar();
  await settle();
  assert.equal(careRows(panel()).length, 1);
  await showDay('2026-12-02');
  assert.equal(careSection(panel()), undefined);
  // From the day of the latest record on, the garden shown is the latest.
  await showDay('2026-12-10');
  assert.equal(careRows(panel()).length, 1);
});

test('on a phone, a bed chosen in the sheet of the filters limits the care once the filters are applied', async (t) => {
  t.after(emulatePhone());
  await openWithWork(t);
  await click('Filters');
  await change(document.querySelector('dialog[open] #work-bed'), `${garden.id}:bed-a`);
  await settle();
  assert.equal(careRows(fullAgenda())[0].length, 3, 'the care of both beds, until the filters are applied');
  await press('Apply filters');
  assert.deepEqual(careRows(fullAgenda()), [['Herbs · area 1', 'To do']]);
});

test('in Italian, a day of the full calendar says how many cares are to do on it', async (t) => {
  await openGarden(t, { locale: 'it' });
  await click('Menu');
  await press('Calendario');
  const today = visible('section[aria-label="Calendario del mese"] button').find((item) =>
    item.getAttribute('aria-label')?.startsWith('20 dic 2026,'),
  );
  assert.equal(today.getAttribute('aria-label'), '20 dic 2026, 0 attività, 1 cura da fare');
  assert.match(month('Calendario del mese').textContent, /✚ Cure da fare/);
});
