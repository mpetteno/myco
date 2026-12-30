/*
 * Undoing completed work from the calendars of the recorded garden: which entries offer it, what a day
 * shows once it is gone, and work that never changed the garden, which is planned again.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea } from '../../support/fixtures/patterns.mjs';
import { agendaEntry, openCalendar, settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  agenda,
  button,
  calendar,
  calendarDate,
  change,
  click,
  documentOf,
  emulatePhone,
  f,
  garden,
  inspectAction,
  open,
  record,
  visible,
} from '../../support/ui/workspace.mjs';

const bed = { bedId: garden.beds[0].id, bedName: garden.beds[0].name };

// A planting of a draft recorded on 10 March, after the garden was, and work that changed nothing in it.
const done = () => ({
  records: [
    record('before', '2026-03-01'),
    { ...record('planting', '2026-03-10'), ...bed, order: 2, title: 'Plant lettuce', plannedDate: '2026-03-10' },
  ],
  activities: [
    {
      id: 'plant',
      gardenId: garden.id,
      ...bed,
      activityType: 'planting',
      plannedDate: '2026-03-10',
      completedDate: '2026-03-10',
      completionRecordId: 'planting',
      // Work of a draft that changed the layout: undone, it goes with its record.
      sourceDraftId: 'spring',
      activityChanges: [{ facet: 'crop', bed: bed.bedId, area: 'lettuce', before: null, after: { kind: 'rows' } }],
      title: 'Plant lettuce',
      notes: '',
      version: 2,
      order: 1,
      status: 'completed',
      plannedSnapshot: documentOf(garden),
    },
    {
      id: 'water',
      gardenId: garden.id,
      ...bed,
      activityType: 'care',
      plannedDate: '2026-03-10',
      completedDate: '2026-03-10',
      draftActivity: true,
      title: 'Water',
      notes: '',
      version: 2,
      order: 2,
      status: 'completed',
      plannedSnapshot: documentOf(garden),
    },
  ],
});

const at = (t) => t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-12T10:00:00Z') });

const dialog = () => document.querySelector('dialog[open]');

const confirmUndo = async () => {
  const confirm = [...document.querySelectorAll('dialog[open]')].at(-1).querySelectorAll('button');
  await act(async () => [...confirm].find((item) => item.textContent === 'Undo activity').click());
  await settle();
};

const undone = () => f().undoWrites.map(({ id }) => id);

const titles = () => agenda().map((item) => item.querySelector('strong').textContent);

const choose = (title) =>
  act(async () =>
    agenda()
      .find((item) => item.querySelector('strong').textContent === title)
      .click(),
  );

async function openDay(t, fixture = done()) {
  at(t);
  await open(fixture);
  await calendar();
  await change(calendarDate(), '2026-03-10');
}

test('the activity chosen in a day can be undone, and its record is not deleted alone', async (t) => {
  await openDay(t);
  assert.equal(button('Undo activity'), undefined, 'a whole day names no activity');
  await choose('Plant lettuce');
  assert.ok(button('Correct record'));
  assert.equal(button('Delete history record'), undefined);
  await click('Undo activity');
  assert.match(dialog().textContent, /Plant lettuce · Mar 10, 2026/);
  await confirmUndo();
  assert.equal(dialog(), null);
  assert.deepEqual(
    f().records.map(({ id }) => id),
    ['before'],
  );
  assert.deepEqual(titles(), ['Water'], 'the day is read again');
});

test('an activity undone waits for the photos of the garden, read again without those of its work', async (t) => {
  await openDay(t, { ...done(), workPhotos: { plant: ['garden/work/plant/one.jpg'] } });
  await choose('Plant lettuce');
  await click('Undo activity');
  assert.match(dialog().textContent, /photo/i, 'the question says its photo goes too');
  let release;
  f().workPhotosLoad = () => new Promise((resolve) => (release = resolve));
  await confirmUndo();
  assert.ok(release, 'the photos are read again');
  assert.ok(dialog(), 'the question waits for them');
  await act(async () => release());
  await settle();
  assert.equal(dialog(), null);
  assert.deepEqual(f().workPhotos, {});
});

test('work that changed nothing in the garden is planned again', async (t) => {
  await openDay(t);
  await choose('Water');
  await click('Undo activity');
  await confirmUndo();
  assert.equal(f().activities.find(({ id }) => id === 'water').status, 'planned');
  assert.deepEqual(titles().sort(), ['Plant lettuce', 'Water']);
});

test('a record made without an activity is still deleted, not undone', async (t) => {
  at(t);
  await open({ records: [record('first', '2026-03-01'), { ...record('second', '2026-03-10'), order: 2 }] });
  await inspectAction('Delete history record');
  assert.ok(dialog());
  assert.equal(button('Undo activity'), undefined);
});

test('the reason later work gives stays in the question', async (t) => {
  await openDay(t);
  await choose('Plant lettuce');
  await click('Undo activity');
  f().failing('undo', { code: 'P4527', details: JSON.stringify({ title: 'Harvest', date: '2026-03-11' }) });
  await confirmUndo();
  assert.match(dialog().querySelector('[role="alert"]').textContent, /first take away “Harvest” \(Mar 11, 2026\)/);
  assert.equal(f().records.length, 2);
});

// Six seedlings sown on 10 March, four of them transplanted the day after.
const seedlings = () => {
  const crop = patternArea('single').pattern.crop;
  const event = (id, date, kind, counts) => ({
    id,
    activityId: id,
    order: 1,
    date,
    notes: '',
    kind,
    changes: [{ crop, sown: 0, transplanted: 0, lost: 0, discarded: 0, ...counts }],
  });
  const work = (id, activityType, date, title) => ({
    id,
    gardenId: garden.id,
    bedId: '',
    activityType,
    plannedDate: date,
    completedDate: date,
    sourceDraftId: 'spring',
    title,
    notes: '',
    version: 2,
    order: 1,
    status: 'completed',
    plannedSnapshot: documentOf(garden),
  });
  return {
    records: [record('before', '2026-03-01')],
    activities: [
      {
        ...work('sow', 'seedbed_sowing', '2026-03-10', 'Sow lettuce'),
        seedbedLines: [{ crop, planned: 6, buffer: 0, sources: [] }],
      },
      { ...work('move', 'transplant', '2026-03-11', 'Transplant lettuce'), ...bed, areaNumbers: '2' },
    ],
    seedbedEvents: [
      event('sow', '2026-03-10', 'seedbed_sowing', { sown: 6 }),
      event('move', '2026-03-11', 'transplant', { transplanted: 4 }),
    ],
  };
};

test('a sowing whose seedlings were transplanted is not undone: the question names the transplant', async (t) => {
  await openDay(t, seedlings());
  await choose('Sow lettuce');
  await click('Undo activity');
  await confirmUndo();
  assert.match(
    dialog().querySelector('[role="alert"]').textContent,
    /first take away “Transplant lettuce” \(Mar 11, 2026\)/,
  );
  assert.equal(f().activities.find(({ id }) => id === 'sow').status, 'completed');
  assert.equal(f().seedbedEvents.length, 2, 'the seedlings stay sown');
});

test('a sowing of seedlings nothing took is planned again, without its seedlings in the seedbed', async (t) => {
  const { activities, seedbedEvents, records } = seedlings();
  await openDay(t, { records, activities: [activities[0]], seedbedEvents: [seedbedEvents[0]] });
  await choose('Sow lettuce');
  await click('Undo activity');
  await confirmUndo();
  assert.equal(dialog(), null);
  assert.equal(f().activities[0].status, 'planned');
  assert.deepEqual(f().seedbedEvents, []);
});

test('the sowing of a green manure whose cut is done is not undone: the question names the cut', async (t) => {
  const [plant] = done().activities;
  const sowing = { ...plant, id: 'sow', title: 'Sow green manure', greenManureSowing: true };
  const cut = {
    ...plant,
    id: 'cut',
    title: 'Cut green manure',
    plannedDate: '2026-03-11',
    completedDate: '2026-03-11',
    completionRecordId: undefined,
    greenManureCut: { profile: 'spring', sowingId: 'sow' },
  };
  const [before, planting] = done().records;
  await openDay(t, { records: [before, { ...planting, title: sowing.title }], activities: [sowing, cut] });
  await choose('Sow green manure');
  await click('Undo activity');
  await confirmUndo();
  assert.match(
    dialog().querySelector('[role="alert"]').textContent,
    /first take away “Cut green manure” \(Mar 11, 2026\)/,
  );
  assert.equal(f().records.length, 2, 'the record of the sowing stays');
});

test('an undo whose answer was lost is sent again and takes the work back once', async (t) => {
  await openDay(t);
  await choose('Water');
  await click('Undo activity');
  f().losing('undoActivity');
  await confirmUndo();
  assert.ok(dialog().querySelector('[role="alert"]'), 'the question stays and says it failed');
  await confirmUndo();
  assert.equal(dialog(), null);
  const [first, again] = f().undoWrites;
  assert.equal(again.request, first.request, 'the same request is sent again');
  const water = f().activities.find(({ id }) => id === 'water');
  assert.deepEqual([water.status, water.version], ['planned', 3], 'planned again once');
});

for (const phone of [false, true])
  test(`the full calendar undoes it too${phone ? ', on a phone' : ''}`, async (t) => {
    at(t);
    if (phone) t.after(emulatePhone());
    await open(done());
    await openCalendar();
    const opens = [...agendaEntry(/Plant lettuce/).querySelectorAll('button')];
    await act(async () => opens.find((item) => item.textContent.startsWith('Open')).click());
    await settle();
    await click('Undo activity');
    await confirmUndo();
    assert.deepEqual(undone(), ['plant']);
  });

// The phone's screen of an activity, opened from its list of completed work.
async function openOnPhone(t, title) {
  at(t);
  t.after(emulatePhone());
  await open(done());
  await click('Activities');
  await click('Completed');
  await act(async () =>
    visible('button')
      .find((item) => item.textContent.startsWith(title))
      .click(),
  );
  await settle();
}

test('on a phone, the screen of a completed activity undoes it, and the work is to do again', async (t) => {
  await openOnPhone(t, 'Water');
  await click('Undo activity');
  assert.match(dialog().textContent, /Water · Mar 10, 2026/);
  await confirmUndo();
  assert.equal(dialog(), null);
  assert.deepEqual(undone(), ['water']);
  assert.equal(f().activities.find(({ id }) => id === 'water').status, 'planned');
  assert.equal(visible('h1')[0].textContent, 'Water', 'the screen stays on the activity');
  assert.ok(button('Record done'));
  assert.equal(button('Undo activity'), undefined);
});

test('on a phone, Keep it done leaves the activity as it is', async (t) => {
  await openOnPhone(t, 'Plant lettuce');
  await click('Undo activity');
  await click('Keep it done');
  assert.equal(dialog(), null);
  assert.equal(f().undoWrites, undefined);
  assert.ok(button('Undo activity'));
});

test('on a phone, an activity still to do offers no undo', async (t) => {
  at(t);
  t.after(emulatePhone());
  const [, water] = done().activities;
  await open({ ...done(), activities: [{ ...water, status: 'planned', completedDate: undefined }] });
  await click('Activities');
  await act(async () =>
    visible('button')
      .find((item) => item.textContent.startsWith('Water'))
      .click(),
  );
  await settle();
  assert.ok(button('Record done'));
  assert.equal(button('Undo activity'), undefined);
});

test('in Italian, on a phone, the question says which later work to take away first, with its day', async (t) => {
  at(t);
  t.after(emulatePhone());
  await open({ ...seedlings(), locale: 'it' });
  await click('Attività');
  await click('Eseguito');
  await act(async () =>
    visible('button')
      .find((item) => item.textContent.startsWith('Sow lettuce'))
      .click(),
  );
  await settle();
  await click('Annulla attività');
  const confirm = [...dialog().querySelectorAll('button')].find((item) => item.textContent === 'Annulla attività');
  await act(async () => confirm.click());
  await settle();
  assert.match(
    dialog().querySelector('[role="alert"]').textContent,
    /Un lavoro successivo dipende da questo: prima togli «Transplant lettuce» \(11 mar 2026\)\./,
  );
});
