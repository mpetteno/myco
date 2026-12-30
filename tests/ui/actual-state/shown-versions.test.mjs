import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { readableDay } from '../../support/readable-day.mjs';
import { classHidden, emulateTablet } from '../../support/ui/dom.mjs';
import {
  act,
  announced,
  agenda,
  button,
  calendar,
  cameraMoves,
  canvasProps,
  change,
  click,
  closeCalendar,
  day,
  documentOf,
  editDraft,
  f,
  field,
  garden,
  move,
  open,
  plan,
  record,
  selectedPage,
  submit,
  switchPage,
  switchView,
  visible,
} from '../../support/ui/workspace.mjs';

test('Garden inspects and completes the chosen planned snapshot while retaining its independently edited source draft', async () => {
  await open();
  await editDraft();
  await move(75);
  await plan();
  await move(125);
  await switchPage('actualState');
  await calendar();
  await act(async () =>
    agenda()
      .find((item) => item.querySelector('strong').textContent === f().activities[0].title)
      .click(),
  );
  assert.equal(canvasProps('garden').mode.readOnly, true);
  assert.equal(canvasProps('garden').beds[0].xCm, 75);
  assert.equal(button('Undo'), undefined);
  await click('Record done');
  assert.equal(field('Title').readOnly, true);
  await act(async () => field('I confirm').click());
  await submit();
  assert.equal(selectedPage(), 'actualState');
  assert.equal(f().records.at(-1).scene.beds[0].xCm, 75);
  assert.equal(f().drafts[0].document.beds[0].xCm, 125);
  assert.equal(f().activities[0].status, 'completed');
  await editDraft();
  assert.equal(canvasProps('garden').beds[0].xCm, 125);
});

test('Record done pressed twice while it saves records the work once', async () => {
  await open();
  await editDraft();
  await plan();
  await switchPage('actualState');
  await calendar();
  await act(async () =>
    agenda()
      .find((item) => item.querySelector('strong').textContent === f().activities[0].title)
      .click(),
  );
  await click('Record done');
  await act(async () => field('I confirm').click());
  let calls = 0;
  let release;
  f().completionSave = () => {
    calls += 1;
    return new Promise((resolve) => (release = resolve));
  };
  const form = document.querySelector('form[data-timeline-form]');
  await act(async () => {
    form.requestSubmit();
    form.requestSubmit();
  });
  assert.equal(calls, 1, 'the second press waits for the first');
  assert.equal(form.querySelector('fieldset').disabled, true, 'the fields wait while it saves');
  await act(async () => release());
  assert.equal(calls, 1);
  assert.equal(f().activities[0].status, 'completed');
});

test('the bed and area canvases of Actual state remain read-only and cannot save or expose editor actions', async () => {
  const doc = {
    ...garden,
    beds: [{ ...garden.beds[0], areaPlan: { version: 6, respectAreaSpacing: true, areas: [] } }],
  };
  await open({ records: [record('existing', '2026-01-01', doc)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  assert.equal(canvasProps().mode.readOnly, true);
  assert.equal(canvasProps().handlers?.onBounds, undefined, 'a read-only bed takes no change of an area');
  assert.equal(f().draftWrites, undefined);
  assert.equal(button('Add area'), undefined);
  assert.equal(button('Undo'), undefined);
});

test('recorded bed opens area details from the canvas in the shared inspector', async (t) => {
  t.after(emulateTablet());
  const crop = {
    id: 'lettuce',
    name: 'Lettuce',
    typeVersion: 1,
    familyId: 'leaf',
    familyName: 'Leaf',
    familyVersion: 1,
    plantSpacingCm: 15,
    rowSpacingCm: 25,
  };
  const rows = {
    id: 'rows',
    name: 'Rows',
    xCm: 0,
    yCm: 0,
    widthCm: 100,
    lengthCm: 50,
    kind: 'rows',
    purpose: 'crop',
    rowDirection: 'width',
    rowSpacingCm: 25,
    rowCount: 1,
    pattern: { kind: 'single', crop: { ...crop, format: 'F1' }, plantSpacingCm: 15 },
    mulch: [],
  };
  const broadcast = {
    id: 'seeds',
    name: 'Seed',
    xCm: 0,
    yCm: 50,
    widthCm: 100,
    lengthCm: 50,
    kind: 'broadcast',
    purpose: 'crop',
    density: 13.2,
    densityUnit: 'g_m2',
    sowing: { kind: 'crop', crop: { ...crop, format: 'Standard' } },
    mulch: [],
  };
  const bed = { ...garden.beds[0], areaPlan: { version: 6, respectAreaSpacing: false, areas: [rows, broadcast] } };
  await open({ records: [record('layout', '2026-01-01', { ...garden, beds: [bed] })] });
  await click('Select fixture bed');
  await click('Inspect bed');
  const inspector = () => visible('aside#bed-inspector')[0];
  assert.equal(inspector().getAttribute('aria-label'), 'Bed summary');
  // Shown beside the plan on a computer, closed on a narrower screen until Summary.
  assert.ok(classHidden(inspector()));
  assert.equal(canvasProps().selection.selectedId, null);
  assert.equal(visible('#recorded-bed-area').length, 0);
  await click('Summary');
  assert.ok(!classHidden(inspector()));
  await act(async () => canvasProps().selection.onSelect(rows.id));
  const details = inspector();
  assert.equal(details.getAttribute('aria-label'), 'Area details');
  assert.equal(document.querySelector('dialog'), null);
  assert.match(details.textContent, /Plant rows/);
  assert.match(details.textContent, /Lettuce \(F1\)/, 'the format planted follows the crop');
  assert.match(details.textContent, /Along bed width/);
  assert.match(details.textContent, /15 cm/);
  await click('Close');
  assert.equal(inspector(), undefined);
  assert.equal(canvasProps().selection.selectedId, rows.id);
  assert.equal(document.activeElement.id, 'bed-area-canvas');
  await act(async () => canvasProps().selection.onSelect(rows.id));
  assert.ok(!classHidden(inspector()));
  await act(async () => canvasProps().selection.onSelect(broadcast.id));
  assert.equal(canvasProps().selection.selectedId, 'seeds');
  assert.match(details.textContent, /Broadcast sowing/);
  assert.match(details.textContent, /Lettuce \(Standard\)/);
  assert.match(details.textContent, /13\.2 g\/m²/);
  assert.match(details.textContent, /7 g/);
  await act(async () => canvasProps().selection.onSelect(null));
  assert.equal(inspector().getAttribute('aria-label'), 'Bed summary');
  assert.equal(canvasProps().selection.selectedId, null);
  await click('More');
  assert.equal(button('Open drafts'), undefined);
  assert.equal(f().draftWrites, undefined);
});

test('Actual state area details replace Calendar and keep the recorded or planned version on screen', async () => {
  const area = patternArea('single', { lengthCm: 100 });
  const layout = (rowSpacingCm) => ({
    ...garden,
    beds: [{ ...garden.beds[0], areaPlan: patternPlan({ ...area, rowSpacingCm }) }],
  });
  const activity = {
    id: 'planned',
    gardenId: garden.id,
    bedId: garden.beds[0].id,
    activityType: 'planting',
    plannedDate: day(),
    title: 'Planned bed',
    notes: '',
    order: 1,
    version: 1,
    status: 'planned',
    plannedSnapshot: documentOf(layout(30)),
  };
  const areaActivity = {
    ...activity,
    id: 'scoped',
    title: 'Planned area',
    areaId: area.id,
    plannedSnapshot: documentOf(layout(35)),
  };
  const past = record('past', '2026-01-01', layout(25));
  await open({ records: [past, record('current', '2026-01-02', layout(40))], activities: [activity, areaActivity] });
  const calendarPanel = () => visible('aside[aria-label="Calendar"]')[0];
  const selectArea = (id, options) => act(async () => canvasProps().selection.onSelect(id, options));
  const details = () => visible('aside[aria-label="Area details"]')[0];
  const openEntry = (title) =>
    act(async () =>
      agenda()
        .find((item) => item.querySelector('strong').textContent === title)
        .click(),
    );
  const activityDate = () => calendarPanel().querySelector('input[type=date]');

  await click('Select fixture bed');
  await click('Inspect bed');
  await calendar();
  assert.equal(canvasProps().selection.selectedId, null);
  assert.equal(details(), undefined);
  await selectArea(area.id, { openDetails: false });
  assert.ok(calendarPanel());
  assert.equal(details(), undefined);
  await selectArea(area.id, { openDetails: true });
  assert.equal(calendarPanel(), undefined);
  assert.match(details().textContent, /Saved row spacing40 cm/);
  await calendar();
  await closeCalendar();
  assert.match(details().textContent, /Saved row spacing40 cm/);

  await calendar();
  await change(activityDate(), past.date);
  assert.equal(canvasProps().selection.selectedId, null);
  await selectArea(area.id);
  assert.equal(calendarPanel(), undefined);
  assert.match(details().textContent, /Saved row spacing25 cm/);
  await calendar();
  assert.equal(activityDate().value, past.date);
  await click('Today');
  await openEntry(activity.title);
  assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
  assert.equal(canvasProps().selection.selectedId, null);
  await click('Edit planned activity');
  await change(field('Title'), 'Unsaved activity title');
  await selectArea(area.id);
  assert.equal(field('Title').value, 'Unsaved activity title');
  assert.equal(details(), undefined);
  await click('Cancel');
  await selectArea(area.id);
  assert.equal(calendarPanel(), undefined);
  assert.ok(announced(/^Planned · /));
  assert.match(details().textContent, /Saved row spacing30 cm/);
  await calendar();
  await openEntry(areaActivity.title);
  assert.equal(canvasProps().selection.selectedId, area.id);
  assert.equal(details(), undefined);
  await selectArea(area.id);
  assert.equal(calendarPanel(), undefined);
  assert.match(details().textContent, /Saved row spacing35 cm/);
  assert.deepEqual(f().activities, [activity, areaActivity]);
  assert.equal(f().draftWrites, undefined);
  assert.equal(f().planWrites, undefined);
});

test('Actual state keeps the selected bed through Refresh calendar, and a change of day clears it', async () => {
  await open({ records: [record('existing', '2026-01-01', garden)] });
  await calendar();
  await click('Select fixture bed');
  assert.ok(button('Inspect bed'));
  await click('Refresh calendar');
  assert.ok(button('Inspect bed'), 'the refresh kept the selection');
  const otherDay = visible('button[data-month-day][aria-label$=" activities"]').find(
    (item) => !item.getAttribute('aria-label').startsWith(readableDay(day())),
  );
  await act(async () => otherDay.click());
  assert.equal(button('Inspect bed'), undefined);
});

test('a bed read on a day before any record says no garden state was recorded, as the preview does', async () => {
  await open({ records: [record('existing', day(), garden)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  await calendar();
  // The grid starts on a Monday on or before the 1st.
  const [earlier] = visible('button[data-month-day][aria-label$=" activities"]').filter(
    (item) => !item.getAttribute('aria-label').startsWith(readableDay(day())),
  );
  await act(async () => earlier.click());
  const page = visible('section[aria-label="Actual state"]')[0].textContent.replace(
    visible('aside[aria-label="Calendar"]')[0].textContent,
    '',
  );
  assert.match(page, /No completed garden state has been recorded/);
  assert.doesNotMatch(page, /not present in this recorded layout/);
});

// A sowing planned for the seedbed, with a planned garden but no bed, on a day between two records.
const plannedSowing = () => ({
  id: 'sow',
  gardenId: garden.id,
  bedId: '',
  activityType: 'seedbed_sowing',
  plannedDate: '2026-12-10',
  title: 'Sow leeks',
  notes: '',
  version: 1,
  order: 1,
  status: 'planned',
  plannedSnapshot: documentOf(garden),
  seedbedLines: [{ crop: { id: 'leek', name: 'Leek' }, planned: 4, buffer: 0, sources: [] }],
});

async function sowingInGardenView(t, historyLoad) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  await open({
    activities: [plannedSowing()],
    records: [record('before', '2026-12-01'), record('after', '2026-12-15')],
  });
  await calendar();
  const planned = visible('button[data-month-day]').find((item) =>
    item.getAttribute('aria-label').startsWith('Dec 10'),
  );
  await act(async () => planned.click());
  await act(async () =>
    agenda()
      .find((item) => item.querySelector('strong').textContent === 'Sow leeks')
      .click(),
  );
  f().historyLoad = historyLoad;
  await switchView('layout');
  await act(async () => {});
  const page = visible('section[aria-label="Actual state"]')[0];
  return page.textContent.replace(visible('aside[aria-label="Calendar"]')[0]?.textContent ?? '', '');
}

test('a planned sowing shown in the garden view says its day is read, not its seedbed lines', async (t) => {
  const page = await sowingInGardenView(t, () => new Promise(() => {}));
  assert.ok(visible('[role="status"]').some((item) => /Loading garden arrangement/.test(item.textContent)));
  assert.doesNotMatch(page, /Planned quantities/);
});

test('a planned sowing whose day could not be read in the garden view offers its drafts', async (t) => {
  const page = await sowingInGardenView(t, () => Promise.reject(new Error('offline')));
  assert.match(page, /This activity has no saved garden arrangement/);
  assert.doesNotMatch(page, /Planned quantities/);
  assert.equal(visible('button').filter((item) => item.textContent === 'Open drafts').length, 1);
});

test('Focus in the garden of Actual state centres on the bed or the composter picked, and on nothing without one', async () => {
  const composter = { id: crypto.randomUUID(), name: 'Rear composter', shape: 'cube', sideCm: 60, xCm: 100, yCm: 0 };
  await open({ records: [record('with-bin', day(), { ...garden, composters: [composter] })] });
  assert.equal(button('Focus bed').disabled, true, 'Focus waits for a pick');
  await click('Select fixture bed');
  await click('Focus bed');
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: false }));
  await click('Focus composter');
  assert.deepEqual(cameraMoves('garden'), [
    { action: 'focus', targetId: garden.beds[0].id },
    { action: 'focus', targetId: composter.id },
  ]);
});
