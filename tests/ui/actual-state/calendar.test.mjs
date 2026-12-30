import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { readableDay } from '../../support/readable-day.mjs';
import {
  act,
  addDays,
  adviceReferences,
  agenda,
  button,
  calendar,
  calendarDate,
  change,
  click,
  coverPlan,
  currentForm,
  day,
  documentOf,
  f,
  field,
  fieldProblem,
  garden,
  open,
  record,
  rowButton,
  submit,
  visible,
} from '../../support/ui/workspace.mjs';

function harvestFixture() {
  const references = adviceReferences();
  references.plant_calendar_entries = [{ ...references.plant_calendar_entries[0], activity: 'harvest' }];
  references.calendar_windows[0] = { ...references.calendar_windows[0], start_month: 12, end_month: 1 };
  const area = patternArea('single', { lengthCm: 100 });
  const crop = area.pattern.crop;
  Object.assign(crop, { cultivarId: 'winter', cultivarName: 'Winter', cultivarVersion: 1 });
  const rows = { ...garden.beds[0], name: 'Crop bed', areaPlan: patternPlan(area) };
  const cover = {
    ...garden.beds[0],
    id: 'cover-bed',
    name: 'Cover bed',
    xCm: 150,
    areaPlan: coverPlan([
      {
        id: 'living-layer',
        material: {
          id: 'living:cultivar:winter',
          name: 'Type A · Winter',
          cropId: crop.id,
          cultivarId: crop.cultivarId,
          categoryCode: 'living',
          notes: '',
          version: 1,
        },
      },
    ]),
  };
  const saved = {
    ...garden,
    beds: [rows, cover],
    location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
  };
  return {
    saved,
    references,
    rows,
    records: [record('before', '2026-12-01', garden), record('installed', '2026-12-05', saved)],
  };
}

test('Actual state bed Calendar scopes the agenda and month grid to the bed and whole garden', async () => {
  const [herbs] = garden.beds;
  const flowers = { ...herbs, id: 'bed-b', name: 'Flowers', xCm: 150 };
  const layout = { ...garden, beds: [herbs, flowers] };
  const today = day();
  const activity = (title, bed) => ({
    id: title,
    gardenId: garden.id,
    bedId: bed?.id ?? '',
    bedName: bed?.name,
    activityType: 'care',
    plannedDate: today,
    title,
    notes: '',
    status: 'planned',
    version: 1,
    order: 1,
  });
  await open({
    activities: [
      activity('Herb bed', herbs),
      { ...activity('Herb area', herbs), areaId: 'area-a' },
      activity('Flower bed', flowers),
      activity('Whole garden'),
    ],
    records: [
      { ...record('herbs', today, layout), kind: 'bed', bedId: herbs.id },
      { ...record('flowers', today, layout), kind: 'bed', bedId: flowers.id },
    ],
  });
  const titles = () =>
    agenda()
      .map((item) => item.querySelector('strong').textContent)
      .sort();
  const monthCount = () =>
    visible('[aria-label="Month calendar"] button[aria-current="date"]')[0]
      .getAttribute('aria-label')
      .split(', ', 3)
      .join(', ');
  await calendar();
  assert.equal(monthCount(), `${readableDay(today)}, 6 activities`);
  await click('Filters');
  await change(visible('#timeline-bed')[0], flowers.id);
  assert.deepEqual(titles(), ['Flower bed', 'Record flowers']);
  await click('Select fixture bed');
  await click('Inspect bed');
  assert.deepEqual(titles(), ['Herb area', 'Herb bed', 'Record herbs', 'Whole garden']);
  assert.equal(monthCount(), `${readableDay(today)}, 4 activities`);
  assert.equal(visible('#timeline-bed').length, 0);
  await click('Back to garden');
  assert.equal(visible('#timeline-bed')[0].value, flowers.id);
  assert.deepEqual(titles(), ['Flower bed', 'Record flowers']);
  await change(visible('#timeline-bed')[0], '');
  assert.equal(monthCount(), `${readableDay(today)}, 6 activities`);
});

test('both calendars show daily harvest guidance with bed scope and future record context', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  const { saved, references, rows, records } = harvestFixture();
  const uncovered = {
    ...saved,
    id: 'other-garden',
    name: 'Other garden',
    location: { countryCode: 'IT', regionCode: 'IT-62', displayName: 'Lazio' },
  };
  const snapshotReads = [];
  await open({
    garden: saved,
    gardens: [saved, uncovered],
    references,
    records,
    historyLoad: (id) => {
      snapshotReads.push(id);
      return structuredClone(f().records.find((record) => record.id === id));
    },
    activities: [
      {
        id: 'future-planting',
        title: 'Plant another crop',
        gardenId: saved.id,
        bedId: rows.id,
        bedName: rows.name,
        activityType: 'planting',
        plannedDate: '2027-01-03',
        notes: '',
        status: 'planned',
        order: 1,
        version: 1,
      },
    ],
  });
  snapshotReads.length = 0;
  await calendar();
  const harvest = () => visible('section[aria-label="In harvest season"]')[0];
  const dateButton = (date) =>
    visible(`section[aria-label="Month calendar"] button[aria-label^="${readableDay(date)},"]`)[0];
  assert.deepEqual(snapshotReads, ['installed']);
  assert.match(dateButton('2026-12-04').getAttribute('aria-label'), /0 activities$/);
  assert.equal(dateButton('2026-12-05').getAttribute('aria-label'), 'Dec 5, 2026, 1 activity');
  assert.doesNotMatch(visible('section[aria-label="Month calendar"]')[0].textContent, /In harvest season|◆/);
  assert.match(visible('section[aria-label="Month calendar"]')[0].textContent, /Amber: planned/);
  assert.equal(visible('section[aria-label="Activities"]')[0].nextElementSibling, harvest());
  assert.match(harvest().textContent, /Winter.*Crop bed.*Winter.*Living mulch.*Cover bed/);
  await act(async () => dateButton('2026-12-20').focus());
  await act(async () =>
    dateButton('2026-12-20').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })),
  );
  assert.equal(document.activeElement, dateButton('2026-12-21'));
  await act(async () => dateButton('2026-12-21').click());
  assert.match(harvest().textContent, /Based on the Dec 5, 2026 record, assuming these plants are still present/);
  await click('Filters');
  await change(visible('#timeline-bed')[0], 'cover-bed');
  assert.doesNotMatch(dateButton('2026-12-21').getAttribute('aria-label'), /in harvest season/);
  assert.doesNotMatch(harvest().textContent, /Crop bed/);
  await click('Open full calendar');
  const sync = button('Calendar sync');
  assert.ok(sync);
  assert.equal(button('Refresh calendar')?.nextElementSibling, sync);
  assert.match(dateButton('2026-12-21').getAttribute('aria-label'), /2 entries in harvest season$/);
  assert.match(visible('section[aria-label="Month calendar"]')[0].textContent, /Amber: planned.*In harvest season/);
  assert.equal(button('All dates').getAttribute('aria-pressed'), 'true');
  assert.match(visible('section[aria-label="Activities agenda"]')[0].textContent, /Plant another crop/);
  await click('Whole month');
  assert.match(harvest().textContent, /Harvest guidance for December 2026/);
  assert.equal(harvest().querySelectorAll('li').length, 2);
  assert.doesNotMatch(document.body.textContent, /Plant another crop/);
  await click('All dates');
  assert.match(harvest().textContent, /Harvest guidance for December 2026/);
  assert.equal(harvest().querySelectorAll('li').length, 2);
  assert.match(document.body.textContent, /Plant another crop/);
  await click('Previous work month');
  assert.equal(harvest(), undefined);
  await click('Next work month');
  await act(async () => dateButton('2026-12-21').click());
  assert.doesNotMatch(harvest().textContent, /Harvest guidance for December 2026/);
  await click('Filters');
  await change(visible('#work-bed')[0], `${saved.id}:cover-bed`);
  await change(visible('#work-type')[0], 'care');
  await change(visible('#work-status')[0], 'completed');
  assert.match(harvest().textContent, /Living mulch.*Cover bed/);
  assert.doesNotMatch(harvest().textContent, /Crop bed/);
  await change(visible('#work-bed')[0], '');
  await click('Next work month');
  await act(async () => dateButton('2027-01-03').click());
  assert.equal(harvest().querySelectorAll('li').length, 2);
  assert.match(harvest().textContent, /Dec 5, 2026 record/);
  f().records[1] = {
    ...f().records[1],
    version: 2,
    scene: documentOf({ ...saved, beds: [rows] }),
  };
  await click('Refresh calendar');
  assert.equal(harvest().querySelectorAll('li').length, 1);
  assert.doesNotMatch(harvest().textContent, /Living mulch/);
  f().records.push({ ...record('other-record', '2026-12-06', uncovered), gardenId: uncovered.id });
  await change(visible('#work-gardens')[0], 'all');
  assert.equal(harvest().querySelectorAll('li').length, 1);
  assert.match(harvest().textContent, /Regional harvest guidance is unavailable for Other garden/);
  await change(visible('#work-gardens')[0], 'selected');
  const gardens = visible('fieldset').find(
    (fieldset) => fieldset.querySelector('legend')?.textContent === 'Choose gardens',
  );
  const [current, other] = gardens.querySelectorAll('input[type="checkbox"]');
  await act(async () => other.click());
  await act(async () => current.click());
  assert.equal(harvest().querySelectorAll('li').length, 0);
  assert.doesNotMatch(dateButton('2027-01-03').getAttribute('aria-label'), /in harvest season/);
  assert.ok([...visible('#work-bed')[0].options].some((option) => option.value === `${uncovered.id}:cover-bed`));
});

test('Italian harvest guidance works in the compact calendar and recovers when reference data becomes available', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  const width = window.innerWidth;
  window.innerWidth = 390;
  t.after(() => {
    window.innerWidth = width;
  });
  const { saved, references, records } = harvestFixture();
  const snapshotReads = [];
  let canLoad = false;
  await open({
    garden: saved,
    records,
    locale: 'it',
    historyLoad: (id) => {
      snapshotReads.push(id);
      return structuredClone(f().records.find((record) => record.id === id));
    },
    referenceLoad: async () => {
      if (!canLoad) throw Error('Fixture reference failure');
      return references;
    },
  });
  snapshotReads.length = 0;
  await click('Calendario');
  assert.equal(button('Inizio').nextElementSibling, button('Oggi'));
  assert.deepEqual(snapshotReads, ['installed']);
  assert.match(
    visible('aside[aria-label="Calendario"]')[0].textContent,
    /Alcune indicazioni sulla raccolta non sono state caricate/,
  );
  assert.equal(visible('section[aria-label="Calendario del mese"]').length, 1);
  canLoad = true;
  await click('Aggiorna calendario');
  assert.match(visible('section[aria-label="In stagione di raccolta"]')[0].textContent, /Pacciamatura viva/);
  assert.doesNotMatch(visible('section[aria-label="Calendario del mese"]')[0].textContent, /In stagione di raccolta|◆/);
  assert.equal(button('Mostra il mese'), undefined);
});

test('garden calendar keeps the month grid open, and its arrows look at other months without leaving the day', async () => {
  await open();
  await calendar();
  const grid = visible('aside[aria-label="Calendar"] [aria-label="Month calendar"]')[0];
  assert.ok(grid);
  const month = () => grid.querySelector('h3').textContent;
  const shownMonth = month();
  assert.ok(grid.contains(button('Previous work month')));
  await click('Previous work month');
  assert.notEqual(month(), shownMonth);
  assert.equal(calendarDate().value, day());
  await click('Next work month');
  assert.equal(month(), shownMonth);
  assert.equal(button('Hide month grid'), undefined);
  assert.equal(button('Show month grid'), undefined);
});

// Opens the calendar on 5 February over a garden recorded twice on 2 January, with care planned for
// that day, and once on 3 February. Returns the records, the planned care and what the tests read.
async function openDays(t) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-02-05T12:00:00Z') });
  const first = record('first', '2026-01-02');
  const second = { ...record('second', first.date), order: 2 };
  const latest = record('latest', '2026-02-03');
  const activity = {
    id: 'later-plan',
    gardenId: garden.id,
    bedId: '',
    activityType: 'care',
    plannedDate: first.date,
    title: 'Water the garden',
    notes: '',
    version: 1,
    order: 1,
    status: 'planned',
    plannedSnapshot: documentOf(garden),
  };
  await open({
    records: [second, latest, first],
    activities: [activity, { ...activity, id: 'old-plan', plannedDate: '2026-01-01' }],
  });
  await calendar();
  const version = visible('section[aria-label="Whole day"]')[0];
  const date = calendarDate();
  const historyJump = () => button('Start');
  const monthDay = (day) => visible(`aside button[aria-label^="${readableDay(day)},"]`)[0];
  const row = (title) => agenda().find((item) => item.querySelector('strong').textContent === title);
  const atFirst = () => act(async () => historyJump().click());
  return { first, second, latest, activity, version, date, historyJump, monthDay, row, atFirst };
}

test('a day with no completed activity says so, with the day the garden shown was recorded', async (t) => {
  const { version } = await openDays(t);
  assert.match(version.textContent, /No activity completed on this day.*Recorded on Feb 3, 2026/);
  assert.doesNotMatch(version.textContent, /Record latest/);
});

test('the day shown stands before its date, and Start and Today between the arrows to the dates with activities', async (t) => {
  const { version, date, historyJump } = await openDays(t);
  assert.ok(version.compareDocumentPosition(date) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.equal(historyJump().previousElementSibling, button('Previous date with activities'));
  assert.equal(historyJump().nextElementSibling, button('Today'));
  assert.equal(button('Today').nextElementSibling, button('Next date with activities'));
});

test('Start goes to the day of the first completed activity, which the month marks, whatever the filters show', async (t) => {
  const { first, version, date, monthDay, atFirst } = await openDays(t);
  await click('Filters');
  await change(visible('#timeline-status')[0], 'cancelled');
  await atFirst();
  assert.equal(date.value, first.date);
  assert.equal(monthDay(first.date).getAttribute('aria-pressed'), 'true');
  assert.match(monthDay(first.date).getAttribute('aria-label'), /First activity · Jan 2, 2026/);
  assert.equal(agenda().length, 0);
  assert.match(version.textContent, /2 activities completed on this day/);
  assert.equal(button('Next date with activities').disabled, true, 'the filter leaves no other date');
});

test('the arrows go to the next and to the previous date with activities, and the next one stops at the last', async (t) => {
  const { first, latest, date, atFirst } = await openDays(t);
  await atFirst();
  await click('Next date with activities');
  assert.equal(date.value, latest.date);
  assert.equal(button('Next date with activities').disabled, true);
  await click('Previous date with activities');
  assert.equal(date.value, first.date);
});

test('a day is shown whole, whatever it holds, until one of its activities is chosen', async (t) => {
  const { second, version, row, atFirst } = await openDays(t);
  await atFirst();
  assert.equal(version.getAttribute('aria-label'), 'Whole day', 'the day is whole, whatever it holds');
  await act(async () => row(second.title).click());
  assert.match(version.textContent, /Record second/);
  assert.equal(row(second.title).getAttribute('aria-current'), 'true');
  assert.equal(version.getAttribute('aria-label'), 'Selected version');
});

test('Show the whole day leaves the activity chosen and shows the day again, on the same date', async (t) => {
  const { first, second, version, date, row, atFirst } = await openDays(t);
  await atFirst();
  await act(async () => row(second.title).click());
  await click('Show the whole day');
  assert.equal(version.getAttribute('aria-label'), 'Whole day');
  assert.equal(row(second.title).hasAttribute('aria-current'), false);
  assert.match(version.textContent, /2 activities completed on this day/);
  assert.equal(date.value, first.date);
  assert.equal(document.activeElement, version.querySelector('h3'));
  assert.equal(button('Show the whole day'), undefined);
});

test('a record is corrected from its activity, not from the whole day', async (t) => {
  const { first, second, version, row, atFirst } = await openDays(t);
  await atFirst();
  assert.equal(button('Correct record'), undefined);
  assert.match(visible('aside')[0].textContent, /Choose an activity to correct its record or to undo it/);
  await act(async () => row(first.title).click());
  assert.match(version.textContent, /Record first/);
  assert.equal(row(first.title).getAttribute('aria-current'), 'true');
  assert.match(row(first.title).textContent, /Completed.*Selected/);
  assert.equal(row(second.title).hasAttribute('aria-current'), false);
  assert.ok(button('Correct record'));
});

test('planned work chosen in a day is shown with its plan, on the same day', async (t) => {
  const { first, activity, version, date, monthDay, row, atFirst } = await openDays(t);
  await atFirst();
  await act(async () => row(activity.title).click());
  assert.match(version.textContent, /Water the garden.*Planned · Jan 2, 2026/);
  assert.equal(row(activity.title).getAttribute('aria-current'), 'true');
  assert.equal(date.value, first.date);
  assert.equal(monthDay(first.date).getAttribute('aria-pressed'), 'true');
});

test('Today goes back to today from another day', async (t) => {
  const { version, date, atFirst } = await openDays(t);
  await atFirst();
  await click('Today');
  assert.equal(date.value, day());
  assert.match(version.textContent, /No activity completed on this day/);
});

test('a day before the first record says no garden was recorded, and still offers Start', async (t) => {
  const { version, date, historyJump } = await openDays(t);
  await change(date, '2025-12-31');
  assert.match(version.textContent, /No completed garden state/);
  assert.ok(historyJump());
});

test('another day chosen from an activity of a bed shows the garden the calendar was opened on', async () => {
  const bed = { bedId: garden.beds[0].id, bedName: garden.beds[0].name };
  const early = { ...record('early', addDays(day(), -20)), ...bed };
  const planting = { ...record('planting', addDays(day(), -10)), ...bed, order: 2 };
  const activity = {
    id: 'planting-work',
    gardenId: garden.id,
    bedId: bed.bedId,
    areaId: garden.beds[0].areaPlan?.areas[0]?.id ?? 'area',
    activityType: 'planting',
    plannedDate: planting.date,
    completedDate: planting.date,
    completionRecordId: planting.id,
    title: planting.title,
    notes: '',
    version: 1,
    order: 1,
    status: 'completed',
    plannedSnapshot: documentOf(garden),
  };
  await open({ records: [early, planting], activities: [activity] });
  await calendar();
  const title = () => visible('h1')[0].textContent;
  const date = () => calendarDate();
  await change(date(), planting.date);
  assert.ok(title().startsWith(garden.name));
  await act(async () => agenda()[0].click());
  assert.ok(title().startsWith(bed.bedName), 'the activity opens its bed');
  await change(date(), early.date);
  assert.ok(title().startsWith(garden.name));
  assert.equal(date().value, early.date);
  assert.equal(agenda()[0].hasAttribute('aria-current'), false);
});

test('the date of the calendar is named Date, and keeps the day shown while another is typed', async () => {
  await open({ records: [record('first', '2026-01-02')] });
  await calendar();
  const date = () => calendarDate();
  assert.equal(date().labels[0].textContent.trim(), 'Date');
  const shown = date().value;
  // A date control answers an empty text for a day that is not whole yet.
  await act(async () => date().focus());
  await change(date(), '');
  assert.equal(date().value, '', 'what is typed stays');
  assert.equal(visible('[role="alert"]').length, 0);
  await act(async () => date().blur());
  assert.equal(date().value, shown, 'left unfinished, the field shows the day again');
  await change(date(), '2026-01-02');
  assert.equal(date().value, '2026-01-02');
});

// Opens Record done on care planned for 5 February, the day it is.
async function recordWatering(t) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-02-05T12:00:00Z') });
  const activity = {
    id: 'plan',
    gardenId: garden.id,
    bedId: '',
    activityType: 'care',
    plannedDate: '2026-02-05',
    title: 'Water the garden',
    notes: '',
    version: 1,
    order: 1,
    status: 'planned',
    plannedSnapshot: documentOf(garden),
  };
  await open({ records: [record('first', '2026-01-02')], activities: [activity] });
  await calendar();
  await act(async () => agenda()[0].click());
  await click('Record done');
}

// What the screen says went wrong, outside the fields.
const alerts = () =>
  visible('[role="alert"]')
    .map((item) => item.textContent)
    .filter(Boolean);

test('Record done from the calendar refuses a day after today', async (t) => {
  await recordWatering(t);
  assert.equal(field('Date').max, '2026-02-05');
  await change(field('Date'), '2026-02-06');
  await act(async () => field('I confirm').click());
  await submit();
  assert.equal(f().activities[0].status, 'planned');
  const problem = fieldProblem(field('Date'));
  assert.match(problem, /today or an earlier date/);
  assert.doesNotMatch(problem, /this draft/);
  assert.equal(document.activeElement, field('Date'), 'the date takes the focus');
  assert.deepEqual(alerts(), [], 'what the date says is not said above the fields too');
});

test('work recorded as done without its confirmation is not saved: the box says why and takes the focus', async (t) => {
  await recordWatering(t);
  const form = document.querySelector('[data-timeline-form]');
  assert.match(form.textContent, /Confirm the work in this activity is done\./, 'the help is about the one activity');
  await submit();
  assert.equal(f().activities[0].status, 'planned');
  const box = () => field('I confirm this work is done');
  assert.equal(fieldProblem(box()), 'Confirm the work in this activity is done.');
  assert.doesNotMatch(form.textContent, /garden arrangement/, 'care changes nothing in the garden');
  assert.equal(document.activeElement, box());
  const name = document.getElementById(box().getAttribute('aria-labelledby')).textContent;
  assert.equal(name, 'I confirm this work is done', 'the box is named by its label alone');
  assert.deepEqual(alerts(), []);
  await act(async () => box().click());
  await submit();
  assert.equal(f().activities[0].status, 'completed');
});

test('a form opened in the garden calendar starts at the top of the panel', async () => {
  const activity = {
    id: 'plan',
    gardenId: garden.id,
    bedId: '',
    activityType: 'care',
    plannedDate: day(),
    title: 'Water the garden',
    notes: '',
    version: 1,
    order: 1,
    status: 'planned',
    plannedSnapshot: documentOf(garden),
  };
  await open({ activities: [activity] });
  await calendar();
  await act(async () => agenda()[0].click());
  const scroller = visible('aside[aria-label="Calendar"] [data-panel-scroll]')[0];
  scroller.scrollTop = 200;
  await click('Edit planned activity');
  assert.ok(scroller.querySelector('form'));
  assert.equal(scroller.scrollTop, 0);
});

test('the work of a planned planting is written again from what it plants; a preparation keeps its own', async () => {
  const planted = {
    ...garden,
    beds: [{ ...garden.beds[0], areaPlan: patternPlan(patternArea('single', { lengthCm: 100 })) }],
  };
  const activity = (id, details) => ({
    id,
    gardenId: garden.id,
    bedId: planted.beds[0].id,
    plannedDate: day(),
    title: id,
    notes: '',
    version: 1,
    order: 1,
    status: 'planned',
    plannedSnapshot: documentOf(planted),
    workItems: [{ id: 'own', text: 'My words', done: false }],
    ...details,
  });
  await open({
    activities: [activity('Plant', { activityType: 'planting' }), activity('Prepare', { activityType: 'layout' })],
  });
  await calendar();
  const opened = async (title) => {
    await act(async () =>
      agenda()
        .find((item) => item.textContent.includes(title))
        .click(),
    );
    await click('Edit planned activity');
    return () => currentForm().querySelector('ol textarea').value;
  };
  const again = () => rowButton(currentForm(), 'Write again from the plan');

  const words = await opened('Plant');
  assert.equal(words(), 'My words');
  await act(async () => again().click());
  assert.match(words(), /^Plant \d+ Type A plants .+ one plant every/);
  await click('Cancel');

  const kept = await opened('Prepare');
  assert.equal(kept(), 'My words');
  assert.equal(again(), undefined);
});

// Opens the form of weeding planned in the first area of a bed, whose words hold the mark of the area's number.
async function editWeeding() {
  const area = patternArea('single', { lengthCm: 100 });
  const planted = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  const activity = {
    id: 'plant',
    gardenId: garden.id,
    bedId: planted.beds[0].id,
    areaId: area.id,
    areaNumbers: '1',
    activityType: 'care',
    plannedDate: day(),
    title: 'Weed · Area {#}',
    notes: '',
    version: 1,
    order: 1,
    status: 'planned',
    plannedSnapshot: documentOf(planted),
    workRecap: 'One step in Area {#}',
    workItems: [{ id: 'auto:weed', text: 'Weed Area {#} by hand', done: false }],
  };
  await open({ activities: [activity] });
  await calendar();
  await act(async () => agenda()[0].click());
  await click('Edit planned activity');
}

// The first step of the work in the form, and the work as it is saved.
const weedingStep = () => currentForm().querySelector('ol textarea');
const savedWeeding = () => f().activities[0];

test('planned work of an area is edited with the number of its area in its title and its steps', async () => {
  await editWeeding();
  assert.equal(field('Title').value, 'Weed · Area 1');
  assert.equal(weedingStep().value, 'Weed Area 1 by hand');
});

test('planned work of an area saved with its words as they were shown keeps the mark of its area', async () => {
  await editWeeding();
  await change(field('Notes'), 'After the rain');
  await submit();
  assert.equal(savedWeeding().notes, 'After the rain');
  assert.equal(savedWeeding().title, 'Weed · Area {#}', 'a title left as it was shown keeps its mark');
  assert.equal(savedWeeding().workRecap, 'One step in Area {#}');
  assert.deepEqual(
    savedWeeding().workItems.map((item) => item.text),
    ['Weed Area {#} by hand'],
  );
});

test('words a person changes in planned work of an area are saved as they were typed', async () => {
  await editWeeding();
  await change(field('Title'), 'Weed the first area');
  await change(weedingStep(), 'Weed Area 1 with the hoe');
  await submit();
  assert.equal(savedWeeding().title, 'Weed the first area', 'a changed title is saved as it was typed');
  assert.deepEqual(
    savedWeeding().workItems.map((item) => item.text),
    ['Weed Area 1 with the hoe'],
  );
});

test('planned work of a bed that is gone is not said to be of the whole garden', async () => {
  const water = {
    id: 'water',
    title: 'Water',
    gardenId: garden.id,
    bedId: 'gone',
    activityType: 'care',
    plannedDate: day(),
    notes: '',
    status: 'planned',
    version: 1,
    order: 1,
  };
  await open({ activities: [water] });
  await calendar();
  const panel = () => visible('aside[aria-label="Calendar"]')[0];
  assert.match(agenda()[0].textContent, /Removed bed/);
  await act(async () => agenda()[0].click());
  assert.match(panel().textContent, /Scope: Removed bed/);
  assert.doesNotMatch(panel().textContent, /Whole garden|Recorded bed/);
});

test('the month of the calendar panel is a heading under the title of the panel', async () => {
  await open({ records: [record('first', day())] });
  await calendar();
  const panel = visible('aside[aria-label="Calendar"]')[0];
  assert.deepEqual(
    [...panel.querySelectorAll('h2')].map((heading) => heading.textContent),
    ['Calendar'],
  );
});
