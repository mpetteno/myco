import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { readableDay } from '../../support/readable-day.mjs';
import {
  act,
  adviceReferences,
  agenda,
  button,
  calendar,
  change,
  click,
  coverPlan,
  day,
  documentOf,
  f,
  field,
  garden,
  open,
  record,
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

test('garden calendar keeps the month grid open and offers record navigation', async () => {
  await open();
  await calendar();
  const grid = visible('aside[aria-label="Calendar"] [aria-label="Month calendar"]')[0];
  assert.ok(grid);
  assert.ok(grid.contains(button('Previous record')));
  assert.ok(grid.contains(button('Next record')));
  assert.equal(button('Hide month grid'), undefined);
  assert.equal(button('Show month grid'), undefined);
});

test('garden calendar marks the first completed activity and identifies the selected version', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-02-05T12:00:00Z') });
  const first = record('first', '2026-01-02');
  const second = { ...record('second', first.date), order: 2 };
  const latest = record('latest', '2026-02-03');
  const layoutOnly = { ...record('setup', '2026-01-01'), layoutOnly: true };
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
    records: [second, layoutOnly, latest, first],
    activities: [activity, { ...activity, id: 'old-plan', plannedDate: layoutOnly.date }],
  });
  await calendar();
  const version = visible('section[aria-label="Selected version"]')[0];
  const date = visible('aside input[type="date"]')[0];
  const historyJump = () => button('Start');
  const monthDay = (day) => visible(`aside button[aria-label^="${readableDay(day)},"]`)[0];
  const row = (title) => agenda().find((item) => item.querySelector('strong').textContent === title);
  assert.match(version.textContent, /Record latest.*Recorded on Feb 3, 2026/);
  assert.ok(version.compareDocumentPosition(date) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.equal(historyJump().nextElementSibling, button('Today'));
  await click('Filters');
  const status = visible('#timeline-status')[0];
  await change(status, 'cancelled');
  await act(async () => historyJump().click());
  assert.equal(date.value, first.date);
  assert.equal(monthDay(first.date).getAttribute('aria-pressed'), 'true');
  assert.match(monthDay(first.date).getAttribute('aria-label'), /First activity · Jan 2, 2026/);
  assert.equal(agenda().length, 0);
  assert.match(version.textContent, /Record first/);
  await click('Next record');
  assert.match(version.textContent, /Record second/);
  assert.equal(date.value, first.date);
  await click('Next record');
  assert.equal(date.value, latest.date);
  assert.equal(button('Next record').disabled, true);
  await click('Previous record');
  assert.match(version.textContent, /Record second/);
  await change(status, '');
  assert.equal(row(second.title).getAttribute('aria-current'), 'true');
  await act(async () => row(first.title).click());
  assert.match(version.textContent, /Record first/);
  assert.equal(row(first.title).getAttribute('aria-current'), 'true');
  assert.match(row(first.title).textContent, /Completed.*Selected/);
  assert.equal(row(second.title).hasAttribute('aria-current'), false);
  await click('Back to day view');
  assert.match(version.textContent, /Record second/);
  assert.equal(date.value, first.date);
  assert.equal(document.activeElement, version.querySelector('h3'));
  assert.equal(button('Back to day view'), undefined);
  await act(async () => row(activity.title).click());
  assert.match(version.textContent, /Water the garden.*Planned · Jan 2, 2026/);
  assert.equal(row(activity.title).getAttribute('aria-current'), 'true');
  assert.equal(date.value, first.date);
  assert.equal(monthDay(first.date).getAttribute('aria-pressed'), 'true');
  await click('Today');
  assert.equal(date.value, day());
  assert.match(version.textContent, /Record latest/);
  await change(date, '2025-12-31');
  assert.match(version.textContent, /No completed garden state/);
  assert.ok(historyJump());
});

test('garden calendar distinguishes an empty activity history from an available layout', async () => {
  await open({ records: [{ ...record('setup', '2026-01-01'), layoutOnly: true }] });
  await calendar();
  assert.match(visible('section[aria-label="Selected version"]')[0].textContent, /Garden layout/);
  assert.match(visible('aside[aria-label="Calendar"]')[0].textContent, /No completed activities yet/);
});

test('Record done from the calendar refuses a day after today', async (t) => {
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
  assert.equal(field('Date').max, '2026-02-05');
  await change(field('Date'), '2026-02-06');
  await act(async () => field('I confirm').click());
  await submit();
  assert.equal(f().activities[0].status, 'planned');
  const alert = visible('[role="alert"]')
    .map((item) => item.textContent)
    .join(' ');
  assert.match(alert, /today or an earlier date/);
  assert.doesNotMatch(alert, /this draft/);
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

test('the month of the calendar panel is a heading under the title of the panel', { todo: 'red: h2' }, async () => {
  await open({ records: [record('first', day())] });
  await calendar();
  const panel = visible('aside[aria-label="Calendar"]')[0];
  assert.deepEqual(
    [...panel.querySelectorAll('h2')].map((heading) => heading.textContent),
    ['Calendar'],
  );
});
