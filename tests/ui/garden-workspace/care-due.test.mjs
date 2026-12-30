/*
 * «Care to do» in today's work and in the phone's Activities tab: the care the crops in the
 * garden ask for, worked out from the catalogue's care rules, with the ways to skip a care, to
 * stop following it and to take either back. See docs/activities.md, "Care after planting".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { careRule } from '../../support/fixtures/care.mjs';
import { snapshot } from '../../support/fixtures/planting.mjs';
import { undoToast } from '../../support/ui/dom.mjs';
import { activity, settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  adviceCatalogue,
  adviceReferences,
  button,
  click,
  emulatePhone,
  f,
  garden,
  open,
  record,
  visible,
} from '../../support/ui/workspace.mjs';

// The garden as last recorded: its bed planted with rows of Type A.
const planted = { ...garden, beds: [{ ...garden.beds[0], areaPlan: areaPlan(rows({ lengthCm: 100 })) }] };

const rule = (values = {}) =>
  careRule({
    id: 'hoe',
    crop_id: 'type-a',
    name: 'Hoe the rows',
    notes: 'Break the crust between the rows.',
    condition_notes: 'After rain.',
    repeat_days: 14,
    start_month: 1,
    end_month: 12,
    ...values,
  });

// On 20 December, a garden whose crop follows one care all year round, never done yet.
async function openGarden(t, values = {}) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  await open({
    records: [record('existing', '2026-01-01', planted)],
    catalogue: adviceCatalogue(),
    references: { ...adviceReferences(), care_rules: [rule()] },
    careMarkRequests: [],
    ...values,
  });
  await settle();
}

const panel = (title = 'Today’s work') =>
  visible('dialog[open]').find((dialog) => dialog.querySelector('h2')?.textContent === title);

async function openPanel() {
  await click('Menu');
  await click('Today’s work');
  await settle();
}

const careSection = (within = panel(), title = 'Care to do') =>
  [...within.querySelectorAll('section')].find((section) => section.textContent.startsWith(title));

// Each row of the list: the lines of its text.
const careRows = (within, title) =>
  [...(careSection(within, title)?.querySelectorAll('article') ?? [])].map((row) =>
    [...row.querySelectorAll('p, strong, li')].map((line) => line.textContent),
  );

const requests = () => f().careMarkRequests.map(({ marks, ...sent }) => ({ ...sent, marks: marks?.map(withoutId) }));
const withoutId = ({ id: _id, ...mark }) => mark;

async function press(label) {
  await click(label);
  await settle();
}

test('today’s work lists the care the crops of the garden ask for, under the work of the day', async (t) => {
  await openGarden(t, {
    activities: [{ ...activity('today', garden.id, 'Water today'), plannedDate: '2026-12-20' }],
  });
  await openPanel();
  assert.deepEqual(
    [...panel().querySelectorAll('h3')].map((heading) => heading.textContent),
    ['Today', 'Care to do'],
  );
  assert.deepEqual(careRows(), [
    [
      'Work on the plant',
      'Hoe the rows',
      'Type A',
      'Herbs · area 1',
      'To do',
      'Break the crust between the rows.',
      'After rain.',
    ],
  ]);
  assert.ok(button('Skip Hoe the rows'));
  assert.ok(button('Do not follow Hoe the rows'));
});

test('a care for several areas of a bed lists their numbers in words', async (t) => {
  const strip = (index) => rows({ id: `area-${index}`, xCm: index * 30, widthCm: 30, lengthCm: 100, rowCount: 1 });
  const areas = [0, 1, 2].map(strip);
  const three = { ...garden, beds: [{ ...garden.beds[0], areaPlan: areaPlan(...areas) }] };
  await openGarden(t, { records: [record('existing', '2026-01-01', three)] });
  await openPanel();
  assert.equal(careRows()[0][3], 'Herbs · areas 1, 2, and 3');
});

test('a care of a family names the crops it is for as a list, also once it is no longer followed', async (t) => {
  const names = ['A', 'B', 'C'];
  const strip = (name, index) =>
    rows({
      id: `area-${index}`,
      xCm: index * 30,
      widthCm: 30,
      lengthCm: 100,
      rowCount: 1,
      crop: { ...snapshot, id: `type-${name.toLowerCase()}`, name: `Type ${name}` },
    });
  const three = { ...garden, beds: [{ ...garden.beds[0], areaPlan: areaPlan(...names.map(strip)) }] };
  const [crop] = adviceCatalogue().crops;
  await openGarden(t, {
    records: [record('existing', '2026-01-01', three)],
    catalogue: {
      ...adviceCatalogue(),
      crops: names.map((name) => ({ ...crop, id: `type-${name.toLowerCase()}`, name: `Type ${name}` })),
    },
    references: { ...adviceReferences(), care_rules: [rule({ family_id: 'family-a', crop_id: null })] },
  });
  await openPanel();
  assert.equal(careRows()[0][2], 'Type A, Type B, and Type C');
  await press('Do not follow Hoe the rows');
  const left = careSection().querySelector('details');
  assert.deepEqual(
    [...left.querySelectorAll('li')].map((item) => item.querySelector('span').textContent),
    ['Hoe the rowsType A, Type B, and Type C'],
  );
});

test('a day whose only work is care to do lists it, and does not say that nothing is planned', async (t) => {
  await openGarden(t);
  await openPanel();
  assert.equal(careRows().length, 1);
  assert.doesNotMatch(panel().textContent, /Nothing is planned/);
});

// Today’s work of the garden, with its one care skipped.
async function skipped(t) {
  await openGarden(t);
  await openPanel();
  await press('Skip Hoe the rows');
}

test('a care that is skipped comes back one interval later', async (t) => {
  await skipped(t);
  assert.deepEqual(requests(), [
    {
      gardenId: garden.id,
      marks: [
        { kind: 'skipped', ruleId: 'hoe', cropId: 'type-a', bedId: 'bed-a', areaIds: ['area-a'], day: '2026-12-20' },
      ],
    },
  ]);
  // Its next time is in two weeks, past the days the list looks ahead.
  assert.equal(careSection(), undefined);
  assert.match(panel().textContent, /Nothing is planned for today and nothing is overdue\./);
  assert.match(panel().textContent, /Care skipped/);
});

test('Undo takes the skip of a care back', async (t) => {
  await skipped(t);
  const [{ id }] = f().careMarks;
  await press('Undo');
  assert.deepEqual(f().careMarkRequests.at(-1), { gardenId: garden.id, removed: [id] });
  assert.deepEqual(f().careMarks, []);
  assert.equal(careRows().length, 1);
});

test('after a choice the list shows the care as the garden holds it, with what another member put aside', async (t) => {
  const feed = rule({ id: 'feed', name: 'Top dressing', repeat_days: 21 });
  await openGarden(t, { references: { ...adviceReferences(), care_rules: [rule(), feed] } });
  await openPanel();
  assert.equal(careRows().length, 2);
  // Someone else stops following the other care meanwhile.
  f().careMarks = [{ id: 'theirs', gardenId: garden.id, kind: 'not_followed', ruleId: 'feed', cropId: 'type-a' }];
  await press('Skip Hoe the rows');
  assert.deepEqual(careRows(), [], 'the choices were read again once the skip was saved');
  assert.equal(careSection().querySelector('details > summary').textContent, 'Care not followed (1)');
});

test('a care still to come is skipped on its day', async (t) => {
  // Done twelve days ago: it comes again in two days.
  const done = {
    ...activity('done', garden.id, 'Hoe the rows'),
    bedId: 'bed-a',
    status: 'completed',
    plannedDate: '2026-12-08',
    completedDate: '2026-12-08',
    care: { ruleId: 'hoe', cropIds: ['type-a'], areaIds: ['area-a'] },
  };
  await openGarden(t, { activities: [done] });
  await openPanel();
  const [lines] = careRows();
  assert.deepEqual(lines.slice(4, 6), ['Next: Dec 22, 2026', 'Last time: Dec 8, 2026 · 1 time this year']);
  await press('Skip Hoe the rows');
  assert.equal(f().careMarks[0].day, '2026-12-22');
  assert.equal(careSection(), undefined);
});

// Today’s work of the garden, with its one care no longer followed.
async function notFollowed(t) {
  await openGarden(t);
  await openPanel();
  await press('Do not follow Hoe the rows');
}

test('a care no longer followed is listed apart', async (t) => {
  await notFollowed(t);
  assert.deepEqual(requests(), [
    { gardenId: garden.id, marks: [{ kind: 'not_followed', ruleId: 'hoe', cropId: 'type-a' }] },
  ]);
  assert.deepEqual(careRows(), []);
  assert.match(panel().textContent, /Care no longer followed/);
  const section = careSection();
  assert.match(section.textContent, /No care to do in the next days\./);
  const left = section.querySelector('details');
  assert.equal(left.querySelector('summary').textContent, 'Care not followed (1)');
  assert.deepEqual(
    [...left.querySelectorAll('li')].map((item) => item.querySelector('span').textContent),
    ['Hoe the rowsType A'],
  );
});

test('a care no longer followed is followed again from its list', async (t) => {
  await notFollowed(t);
  const [{ id }] = f().careMarks;
  await press('Follow Hoe the rows again');
  assert.deepEqual(f().careMarkRequests.at(-1), { gardenId: garden.id, removed: [id] });
  assert.equal(careRows().length, 1);
  assert.equal(careSection().querySelector('details'), null);
});

test('a choice that could not be saved says so, and the care stays to do', async (t) => {
  await openGarden(t, {
    careMarkGate: () => {
      throw new TypeError('Failed to fetch');
    },
  });
  await openPanel();
  await press('Skip Hoe the rows');
  assert.equal(careRows().length, 1);
  assert.equal(careSection().querySelector('[role="alert"]').textContent.length > 0, true);
  assert.doesNotMatch(panel().textContent, /Care skipped/);
});

test('care an activity plans says its day and is not put aside from the list', async (t) => {
  const planned = {
    ...activity('planned', garden.id, 'Hoe the rows'),
    bedId: 'bed-a',
    plannedDate: '2026-12-22',
    care: { ruleId: 'hoe', cropIds: ['type-a'], areaIds: ['area-a'] },
  };
  await openGarden(t, { activities: [planned] });
  await openPanel();
  const [lines] = careRows();
  assert.equal(lines[4], 'In the calendar · Dec 22, 2026');
  assert.equal(button('Skip Hoe the rows'), undefined);
  assert.equal(button('Do not follow Hoe the rows'), undefined);
});

test('care the catalogue could not be read for says so, with a way to read it again', async (t) => {
  await openGarden(t, { referenceLoadError: true });
  await openPanel();
  assert.match(careSection().textContent, /The care to do could not be read\./);
  f().referenceLoadError = false;
  await act(async () =>
    [...careSection().querySelectorAll('button')].find((item) => item.textContent === 'Try again').click(),
  );
  await settle();
  assert.equal(careRows().length, 1);
});

test('on a phone, the Activities tab lists the care to do between today’s work and what comes later', async (t) => {
  t.after(emulatePhone());
  await openGarden(t, {
    activities: [
      { ...activity('today', garden.id, 'Water today'), plannedDate: '2026-12-20' },
      { ...activity('later', garden.id, 'Water tomorrow'), plannedDate: '2026-12-21' },
    ],
  });
  await press('Activities');
  // The care to do of the tab on screen: the other tabs are hidden.
  const care = () => visible('section').find((section) => section.textContent.startsWith('Care to do'));
  assert.deepEqual(
    visible('h2').map((heading) => heading.textContent),
    ['Today', 'Care to do', 'Upcoming'],
  );
  assert.equal(care().querySelectorAll('article').length, 1);
  await press('Skip Hoe the rows');
  assert.equal(care(), undefined);
  assert.equal(f().careMarks.length, 1);
  // The care is no part of the work that is done.
  await press('Completed');
  assert.equal(care(), undefined);
});

// The phone's Activities tab, which lists the care on the page itself.
async function openActivitiesTab(t, values) {
  t.after(emulatePhone());
  await openGarden(t, values);
  await press('Activities');
}

async function goTo(name) {
  await press('Menu');
  await press(name);
}

test('the Undo message of a skipped care goes when the garden is left for the catalogue', async (t) => {
  await openActivitiesTab(t);
  await press('Skip Hoe the rows');
  assert.match(undoToast().textContent, /Care skipped/);
  await goTo('Catalogue');
  assert.equal(undoToast(), null);
  assert.equal(f().careMarks.length, 1, 'the care stays skipped');
});

test('a skip saved once the person is in the catalogue shows no Undo message there', async (t) => {
  let release;
  await openActivitiesTab(t, { careMarkGate: () => new Promise((resolve) => (release = resolve)) });
  await press('Skip Hoe the rows');
  assert.equal(f().careMarks, undefined, 'the skip is still being saved');
  await goTo('Catalogue');
  await act(async () => release());
  await settle();
  assert.equal(f().careMarks.length, 1);
  assert.equal(undoToast(), null);
});

test('in Italian, a care says its areas, its next day and its last time in Italian words', async (t) => {
  const strip = (index) => rows({ id: `area-${index}`, xCm: index * 30, widthCm: 30, lengthCm: 100, rowCount: 1 });
  const areas = [0, 1, 2].map(strip);
  const three = { ...garden, beds: [{ ...garden.beds[0], areaPlan: areaPlan(...areas) }] };
  // Done twelve days ago: it comes again in two days.
  const done = {
    ...activity('done', garden.id, 'Hoe the rows'),
    bedId: 'bed-a',
    status: 'completed',
    plannedDate: '2026-12-08',
    completedDate: '2026-12-08',
    care: { ruleId: 'hoe', cropIds: ['type-a'], areaIds: areas.map(({ id }) => id) },
  };
  await openGarden(t, { locale: 'it', records: [record('existing', '2026-01-01', three)], activities: [done] });
  await click('Menu');
  await click('Lavori di oggi');
  await settle();
  const [lines] = careRows(panel('Lavori di oggi'), 'Cure da fare');
  assert.deepEqual(lines.slice(3, 6), [
    'Herbs · aree 1, 2 e 3',
    'Prossima: 22 dic 2026',
    'Ultima volta: 8 dic 2026 · 1 volta quest’anno',
  ]);
});
