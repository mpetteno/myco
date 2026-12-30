/*
 * The care of what a card of the plan plants: before the planting is done, the care its crop
 * will ask for from the planned day, to read; once it is done, the care to do there, which can
 * all be skipped at once, and how much of it there is on the card's line and on its bed's, which
 * stay green. None of it holds the draft open.
 * See docs/activities.md, "Care after planting".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { careRule } from '../../support/fixtures/care.mjs';
import { readableDay } from '../../support/readable-day.mjs';
import { activity, settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  activityList,
  activityRow,
  button,
  choosePlanDate,
  click,
  currentForm,
  editDraft,
  emulatePhone,
  f,
  open,
  planCards,
  record,
  root,
  rowButton,
  submit,
  transplantReadinessFixture,
} from '../../support/ui/workspace.mjs';

// A care rule of the crop of the fixtures.
const rule = (fixture, id, name, values = {}) => careRule({ id, name, crop_id: fixture.crop.id, ...values });

// What the crop of the fixtures asks for: on the planting day, once, again and again, in summer, and advice.
const rules = (fixture) => [
  rule(fixture, 'net', 'Cover with a net', { kind: 'protection', start_days: 0 }),
  rule(fixture, 'stake', 'Stake the plants', { start_days: 40 }),
  rule(fixture, 'hoe', 'Hoe the rows', { start_days: 10, repeat_days: 14 }),
  rule(fixture, 'feed', 'Top dressing', { kind: 'feeding', start_days: 14, repeat_days: 21 }),
  rule(fixture, 'shade', 'Shade the plants', { kind: 'protection', start_month: 7, end_month: 8 }),
  rule(fixture, 'water', 'Water at the foot', { notes: 'Keep the leaves dry.' }),
];

// A draft with one area to sow, whose planting is not done.
function toPlant() {
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed = { links: [], manual: [] };
  fixture.references.care_rules = rules(fixture);
  return fixture;
}

// The same draft, its planting done on April 4.
function planted() {
  const fixture = toPlant();
  const { bed, area, crop, garden } = fixture;
  const activity = {
    id: 'sown',
    gardenId: garden.id,
    bedId: bed.id,
    areaId: area.id,
    status: 'completed',
    sourceDraftId: 'draft-a',
    plannedSourceVersion: 1,
    activityType: 'planting',
    title: 'Direct sowing · Type A · Area 1',
    notes: '',
    version: 2,
    order: 1,
    plannedDate: '2026-04-04',
    completedDate: '2026-04-04',
    completionRecordId: 'planted',
    recordsLayout: true,
    activityChanges: [{ facet: 'crop', bed: bed.id, area: area.id, before: null, after: { pattern: area.pattern } }],
    planted: [{ bedId: bed.id, areaId: area.id, cropKey: crop.id }],
  };
  return {
    ...fixture,
    activityProposals: [],
    activities: [activity],
    records: [{ ...record('planted', '2026-04-04', garden), kind: 'bed', bedId: bed.id }],
    careMarkRequests: [],
  };
}

async function openPlanner(t, fixture, now) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(`${now}T10:00:00Z`) });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await settle();
}

const section = (title) =>
  [...currentForm().querySelectorAll('section')].find((item) => item.querySelector('h3')?.textContent === title);

const lines = (title) => [...(section(title)?.querySelectorAll('ul > li') ?? [])].map((line) => line.textContent);

// What a screen reader says of a care's row: the care it is named by, and where it stands, which describes it.
const said = (row, attribute) => document.getElementById(row.getAttribute(attribute)).textContent;

const careToDo = () =>
  [...(section('Care to do')?.querySelectorAll('article') ?? [])].map((row) => [
    said(row, 'aria-labelledby'),
    said(row, 'aria-describedby'),
  ]);

const advice = () =>
  [...currentForm().querySelectorAll('details')].find((item) =>
    item.querySelector(':scope > summary').textContent.startsWith('Care advice'),
  );

const sowing = () => activityRow('Direct sowing');

async function press(label) {
  await click(label);
  await settle();
}

test('a planting with a day says the care its crop will ask for, each on its day, to read', async (t) => {
  await openPlanner(t, toPlant(), '2026-03-10');
  // Without a day there is no day to count from.
  assert.equal(section('Care after planting'), undefined);
  assert.equal(advice(), undefined);

  await choosePlanDate(sowing(), '2026-05-02');
  assert.match(
    section('Care after planting').textContent,
    new RegExp(`Planting day planned: ${readableDay('2026-05-02')}\\.`),
  );
  // The care of the planting day is a line of the planting work, not of this list.
  assert.deepEqual(lines('Care after planting'), [
    `Hoe the rows · ${readableDay('2026-05-12')}, then every 14 days`,
    `Top dressing · ${readableDay('2026-05-16')}, then every 21 days`,
    `Stake the plants · ${readableDay('2026-06-11')}`,
    `Shade the plants · ${readableDay('2026-07-01')}`,
  ]);
  assert.equal(section('Care after planting').querySelector('button'), null);
  assert.equal(advice().querySelector(':scope > summary').textContent, 'Care advice (1)');
  assert.match(advice().textContent, /Water at the foot.*Keep the leaves dry\./);
  assert.equal(section('Care to do'), undefined);

  // The days move with the planting.
  await choosePlanDate(sowing(), '2026-05-10');
  assert.deepEqual(
    lines('Care after planting').map((line) => line.split(' · ')[1].split(',').slice(0, 2).join(',')),
    ['2026-05-20', '2026-05-24', '2026-06-19', '2026-07-01'].map(readableDay),
  );

  // On the calendar, the planting still says them: nothing of it went there.
  await act(async () => rowButton(sowing(), 'Schedule').click());
  await settle();
  assert.equal(f().activities.length, 1);
  assert.equal(lines('Care after planting').length, 4);
});

test('a planting that is done lists the care to do there, the care for later and the advice', async (t) => {
  await openPlanner(t, planted(), '2026-04-20');
  assert.equal(section('Care after planting'), undefined);
  // What has been due longest comes first.
  assert.deepEqual(careToDo(), [
    ['Hoe the rows', 'To do'],
    ['Top dressing', 'To do'],
  ]);
  assert.ok(button('Record Hoe the rows as done'));
  assert.ok(button('Schedule Hoe the rows'));
  assert.ok(button('Skip Hoe the rows'));
  assert.ok(button('Do not follow Hoe the rows'));
  assert.deepEqual(lines('Care later on'), [
    `Stake the plants · ${readableDay('2026-05-14')}`,
    `Shade the plants · ${readableDay('2026-07-01')}`,
  ]);
  assert.equal(advice().querySelector(':scope > summary').textContent, 'Care advice (1)');
  // The care is no work of the draft: all its work is done, and it can be closed.
  assert.equal(button('Close draft').disabled, false);
});

test('the care to do of a planting is all skipped at once, and one Undo takes that back', async (t) => {
  await openPlanner(t, planted(), '2026-04-20');
  await press('Skip all');
  const { bed, area, crop } = toPlant();
  const skipped = (ruleId) => ({
    kind: 'skipped',
    ruleId,
    cropId: crop.id,
    bedId: bed.id,
    areaIds: [area.id],
    day: '2026-04-20',
  });
  assert.deepEqual(
    f().careMarkRequests.map(({ marks }) => marks.map(({ id: _id, ...mark }) => mark)),
    [[skipped('hoe'), skipped('feed')]],
  );
  // Each comes back one interval later, past the days the list looks ahead.
  assert.equal(section('Care to do'), undefined);
  assert.deepEqual(lines('Care later on'), [
    `Hoe the rows · ${readableDay('2026-05-04')}, then every 14 days`,
    `Top dressing · ${readableDay('2026-05-11')}, then every 21 days`,
    `Stake the plants · ${readableDay('2026-05-14')}`,
    `Shade the plants · ${readableDay('2026-07-01')}`,
  ]);
  assert.equal(button('Close draft').disabled, false);

  const ids = f().careMarks.map(({ id }) => id);
  assert.equal(ids.length, 2);
  await press('Undo');
  assert.deepEqual(f().careMarkRequests.at(-1).removed, ids);
  assert.equal(careToDo().length, 2);
});

test('a care skipped from the card of its planting is saved through the plan, which waits for it', async (t) => {
  await openPlanner(t, planted(), '2026-04-20');
  let release;
  f().careMarkGate = () => new Promise((resolve) => (release = resolve));
  await press('Skip Hoe the rows');
  assert.ok(release, 'the skip is being saved');
  const closeDraft = () => [...document.querySelectorAll('button')].find((item) => item.textContent === 'Close draft');
  assert.equal(closeDraft().disabled, true, 'the plan waits for its own request');
  f().careMarkGate = undefined;
  await act(async () => release());
  await settle();
  assert.deepEqual(careToDo(), [['Top dressing', 'To do']]);
  assert.equal(closeDraft().disabled, false);
});

test('on a phone the care to do of a planting is all skipped at once too, and Undo takes that back', async (t) => {
  t.after(emulatePhone());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-04-20T10:00:00Z') });
  await open(planted());
  await click('Drafts');
  await click('Go to draft');
  await click('Plan draft');
  await settle();
  assert.equal(careToDo().length, 2);
  await press('Skip all');
  assert.equal(f().careMarkRequests[0].marks.length, 2);
  assert.equal(section('Care to do'), undefined);
  await press('Undo');
  assert.equal(careToDo().length, 2);
  assert.ok(button('Skip all'));
});

test('one care alone has no way to skip all, and its dialog opens outside the form of the plan', async (t) => {
  const fixture = planted();
  fixture.references.care_rules = fixture.references.care_rules.filter(({ id }) => id !== 'feed');
  await openPlanner(t, fixture, '2026-04-20');
  assert.deepEqual(careToDo(), [['Hoe the rows', 'To do']]);
  assert.equal(button('Skip all'), undefined);
  await press('Record Hoe the rows as done');
  const dialog = [...document.querySelectorAll('dialog[open]')].find((item) =>
    /Record care as done/.test(item.textContent),
  );
  assert.ok(dialog);
  assert.equal(dialog.closest('form'), null);
});

test('care recorded as done from the card of its planting is saved through the plan, and leaves the care to do', async (t) => {
  const fixture = planted();
  fixture.references.care_rules = fixture.references.care_rules.filter(({ id }) => id !== 'feed');
  await openPlanner(t, fixture, '2026-04-20');
  await press('Record Hoe the rows as done');
  let release;
  f().addSave = () => new Promise((resolve) => (release = resolve));
  await submit();
  assert.ok(release, 'the care is being saved');
  const closeDraft = () => [...document.querySelectorAll('button')].find((item) => item.textContent === 'Close draft');
  assert.equal(closeDraft().disabled, true, 'the plan waits for its own request');
  await act(async () => release());
  await settle();
  assert.equal(document.querySelector('dialog[open]'), null);
  const care = f().activities.find(({ activityType }) => activityType === 'care');
  assert.equal(care.status, 'completed');
  assert.equal(section('Care to do'), undefined, 'done today, it comes again past the days the list looks ahead');
  assert.equal(button('Close draft').disabled, false);
});

test('a transplant card says the care from the day its plants go in, and the care to do once they are in', async (t) => {
  const fixture = transplantReadinessFixture();
  fixture.references.care_rules = rules(fixture);
  await openPlanner(t, fixture, '2026-03-10');
  const card = () => planCards('Transplant')[0];
  await act(async () => card().querySelector(':scope > summary').click());
  assert.equal(section('Care after planting'), undefined);
  await choosePlanDate(card(), '2026-04-20');
  const toCome = [
    `Hoe the rows · ${readableDay('2026-04-30')}, then every 14 days`,
    `Top dressing · ${readableDay('2026-05-04')}, then every 21 days`,
    `Stake the plants · ${readableDay('2026-05-30')}`,
    `Shade the plants · ${readableDay('2026-07-01')}`,
  ];
  assert.deepEqual(lines('Care after planting'), toCome);
  await act(async () => rowButton(card(), 'Schedule').click());
  await settle();
  assert.deepEqual(lines('Care after planting'), toCome);
  assert.equal(section('Care to do'), undefined);

  // The same draft on May 6, its transplant done on its day.
  const [scheduled] = f().activities;
  const { bed, area, crop } = fixture;
  const done = {
    ...scheduled,
    status: 'completed',
    completedDate: '2026-04-20',
    completedTransplantPositions: scheduled.transplantBatch.positions,
    completionRecordId: 'planted',
    version: scheduled.version + 1,
    planted: [{ bedId: bed.id, areaId: area.id, cropKey: crop.id }],
  };
  const { drafts } = f();
  await act(async () => root.unmount());
  t.mock.timers.setTime(new Date('2026-05-06T10:00:00Z').getTime());
  await open({
    ...fixture,
    drafts,
    activityProposals: [],
    activities: [done],
    records: [{ ...record('planted', '2026-04-20', fixture.garden), kind: 'bed', bedId: bed.id }],
    careMarkRequests: [],
  });
  await editDraft();
  await click('Plan draft');
  await settle();
  assert.equal(section('Care after planting'), undefined);
  assert.deepEqual(careToDo(), [
    ['Hoe the rows', 'To do'],
    ['Top dressing', 'To do'],
  ]);
  assert.ok(button('Skip all'));
  assert.deepEqual(lines('Care later on'), toCome.slice(2));
});

// A card and its bed as they read folded: the line that stays is each one's summary.
const sownCards = () => planCards('Direct sowing');

const cardLine = (card = sownCards()[0]) => card.querySelector(':scope > summary').textContent;

const bedLine = () =>
  sownCards()[0].closest('details[data-draft-activity-group]').querySelector(':scope > summary').textContent;

test('the line of a done planting and the line of its bed say how much care is to do, folded too', async (t) => {
  await openPlanner(t, planted(), '2026-04-20');
  // All the work of the bed is done, and its line says so beside the care.
  assert.match(bedLine(), /All completed.*2 cares to do/);
  assert.match(cardLine(), /2 cares to do$/);

  // Skipped care comes back past the days the list looks ahead: nothing is to do until then.
  await press('Skip all');
  assert.doesNotMatch(bedLine(), /cares? to do/);
  assert.doesNotMatch(cardLine(), /cares? to do/);
  await press('Undo');
  assert.match(bedLine(), /2 cares to do/);
  assert.match(cardLine(), /2 cares to do$/);
});

test('a planting that is not done says no care to do on its line, whatever its day', async (t) => {
  await openPlanner(t, toPlant(), '2026-05-20');
  await choosePlanDate(sowing(), '2026-05-02');
  assert.equal(lines('Care after planting').length, 4);
  assert.doesNotMatch(activityList().textContent, /cares? to do/);
});

test('care that is in the calendar is not counted as care to do', async (t) => {
  const fixture = planted();
  const { bed, area, crop, garden } = toPlant();
  fixture.activities.push({
    ...activity('hoeing', garden.id, 'Hoe the rows'),
    bedId: bed.id,
    plannedDate: '2026-04-22',
    order: 2,
    care: { ruleId: 'hoe', cropIds: [crop.id], areaIds: [area.id] },
  });
  await openPlanner(t, fixture, '2026-04-20');
  assert.deepEqual(careToDo(), [
    ['Top dressing', 'To do'],
    ['Hoe the rows', `In the calendar · ${readableDay('2026-04-22')}`],
  ]);
  assert.match(bedLine(), /1 care to do/);
  assert.match(cardLine(), /1 care to do$/);
});

test('a place two plantings were done in has its care once on the line of its bed', async (t) => {
  const fixture = planted();
  const [sown] = fixture.activities;
  fixture.activities.push({
    ...sown,
    id: 'sown-again',
    order: 2,
    plannedDate: '2026-04-06',
    completedDate: '2026-04-06',
    completionRecordId: 'planted-again',
  });
  fixture.records.push({ ...fixture.records[0], ...record('planted-again', '2026-04-06', fixture.garden) });
  // Fourteen days after the second sowing, the one the care counts from: both its cares are due.
  await openPlanner(t, fixture, '2026-04-20');
  assert.equal(sownCards().length, 2);
  for (const card of sownCards()) assert.match(cardLine(card), /2 cares to do$/);
  assert.match(bedLine(), /2 cares to do/);
});
