/*
 * Choosing several activities of a plan and recording them as done on one day, and how a plan with
 * many activities on a day lists them: by area, with the crop and cultivar of each.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { shownAsPage } from '../../support/ui/dom.mjs';
import {
  act,
  activityGroups,
  activityList,
  button,
  change,
  choosePlanDate,
  click,
  currentForm,
  day,
  draft,
  draftCalendar,
  editDraft,
  emulatePhone,
  f,
  field,
  garden,
  open,
  planRows,
  tick,
  tickBox,
  transplantReadinessFixture,
  visible,
  withManualSowing,
} from '../../support/ui/workspace.mjs';

const names = ['Tomato', 'Pepper', 'Basil', 'Lettuce'];

const plantedArea = (name, index) => {
  const area = patternArea('single', { id: `area-${index + 1}`, xCm: 0, yCm: index * 40, lengthCm: 40 });
  return { ...area, pattern: { ...area.pattern, crop: { ...area.pattern.crop, id: `crop-${index}`, name } } };
};

// One bed of four areas, whose plantings the review lists in another order than the bed's.
const planted = () => {
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(...names.map(plantedArea)) };
  const planting = (area) => ({
    type: 'planting',
    bedId: bed.id,
    areaId: area,
    changes: [{ facet: 'crop', bed: bed.id, area, before: null, after: {} }],
  });
  return {
    drafts: [draft('draft-a', 'Spring', { ...garden, beds: [bed] })],
    activityProposals: [
      { type: 'care', bedId: bed.id, areaId: 'area-1' },
      ...['area-3', 'area-1', 'area-4', 'area-2'].map(planting),
    ],
  };
};

const at = (t) => t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });

async function openPlan(fixture) {
  await open(fixture);
  await editDraft();
  await click('Plan draft');
}

const recorded = () => f().activities?.filter(({ status }) => status === 'completed') ?? [];

// The titles of the bed's rows, in the order the plan lists them.
const bedTitles = () =>
  [...activityGroups()[0].querySelectorAll('li fieldset[id] > legend')].map((legend) => legend.textContent);

const plantings = names.map((name, index) => `Direct sowing · ${name} · Area ${index + 1}`);

test('a bed lists its plantings by area, each with its crop', async (t) => {
  at(t);
  await openPlan(planted());
  assert.deepEqual(bedTitles(), [...plantings, 'Dressing', 'Care · Area 1']);
});

// The plan with every activity of the bed on the same day.
async function openFullDay(t) {
  at(t);
  await openPlan(planted());
  for (const row of planRows()) await choosePlanDate(row, day());
}

test('a full day of the plan’s calendar names two activities and counts the rest', async (t) => {
  await openFullDay(t);
  const cell = [...draftCalendar().querySelectorAll('[data-month-day]')].find((item) =>
    item.getAttribute('aria-label').startsWith('Mar 10, 2026, 5 activities'),
  );
  assert.match(cell.textContent, /Tomato.*Pepper.*\+3 more$/s);
  assert.doesNotMatch(cell.textContent, /Basil|Lettuce/);
});

test('the activities of a day are listed under the calendar as in the bed, without a dressing that spreads nothing', async (t) => {
  await openFullDay(t);
  const agenda = [...draftCalendar().querySelectorAll('[aria-label="Activities"] button')];
  assert.deepEqual(
    agenda.map((item) => item.textContent),
    [...plantings, 'Care · Area 1'],
    'a dressing with nothing to spread is not in the calendar',
  );
});

// The plan with all the work of the bed chosen but the lettuce: three plantings and the care.
async function chooseFour(t) {
  at(t);
  await openPlan(planted());
  await tick('Select all (5)');
  await tick('Select “Direct sowing · Lettuce · Area 4”');
}

test('Record selected shows once work is chosen, which is counted', async (t) => {
  at(t);
  await openPlan(planted());
  assert.equal(button('Record selected'), undefined);
  await tick('Select all (5)');
  await tick('Select “Direct sowing · Lettuce · Area 4”');
  assert.equal(tickBox('Select all (5)').indeterminate, true);
  assert.match(currentForm().textContent, /4 selected/);
  assert.ok(button('Record selected'));
});

test('the sheet that records the chosen work lists it by bed, without the rest', async (t) => {
  await chooseFour(t);
  await click('Record selected');
  const dialog = document.querySelector('dialog[open]');
  assert.match(dialog.textContent, /Herbs.*Tomato · Area 1.*Pepper · Area 2.*Basil · Area 3.*Care/s);
  assert.doesNotMatch(dialog.textContent, /Lettuce/);
});

test('work chosen is not recorded until it is confirmed as done', async (t) => {
  await chooseFour(t);
  await click('Record selected');
  await click('Record 4 activities');
  assert.match(document.querySelector('dialog[open]').textContent, /confirm that the work is done/);
  assert.equal(recorded().length, 0);
});

test('the activities chosen are recorded together on a past day, and the rest stay in the plan', async (t) => {
  await chooseFour(t);
  await click('Record selected');
  await change(field('Date'), '2026-03-01');
  await tick('I confirm all this work is done');
  await click('Record 4 activities');
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.deepEqual(
    recorded().map(({ activityType, areaId, completedDate }) => [activityType, areaId, completedDate]),
    [
      ['planting', 'area-1', '2026-03-01'],
      ['planting', 'area-2', '2026-03-01'],
      ['planting', 'area-3', '2026-03-01'],
      ['care', 'area-1', '2026-03-01'],
    ],
  );
  assert.match(currentForm().textContent, /4 activities were recorded\./);
  assert.equal(button('Record selected'), undefined);
});

// The sheet that records the tomato and the pepper, confirmed as done.
async function confirmTwo(t) {
  at(t);
  await openPlan(planted());
  await tick('Select “Direct sowing · Tomato · Area 1”');
  await tick('Select “Direct sowing · Pepper · Area 2”');
  await click('Record selected');
  await tick('I confirm all this work is done');
}

test('a day after today is not sent', async (t) => {
  await confirmTwo(t);
  await change(field('Date'), '2026-03-11');
  await click('Record 2 activities');
  assert.match(document.querySelector('dialog[open]').textContent, /Choose a day up to today/);
  assert.equal(recorded().length, 0);
});

test('a failed recording keeps the choice and says why', async (t) => {
  await confirmTwo(t);
  await change(field('Date'), '2026-03-09');
  f().failing('recordCompletion', Error('Recording unavailable'));
  await click('Record 2 activities');
  assert.match(document.querySelector('dialog[open] [role="alert"]').textContent, /Check your connection/);
  assert.equal(recorded().length, 0);
  delete f().completionSave;
  await click('Record 2 activities');
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.equal(recorded().length, 2);
});

test('a sowing, which asks what was sown, cannot be chosen', async (t) => {
  at(t);
  await openPlan(withManualSowing(transplantReadinessFixture()));
  assert.equal(
    visible('input[type="checkbox"]').filter((input) => input.labels[0].textContent.startsWith('Select “')).length,
    1,
  );
});

test('a transplant chosen is recorded with all its plants', async (t) => {
  at(t);
  await openPlan(withManualSowing(transplantReadinessFixture()));
  await tick('Select “Transplant · Type A');
  await click('Record selected');
  await change(field('Date'), '2026-03-01');
  await tick('I confirm all this work is done');
  await click('Record 1 activity');
  assert.deepEqual(
    recorded().map(({ activityType, plannedDate, transplantBatch }) => [
      activityType,
      plannedDate,
      transplantBatch.positions.length,
    ]),
    [['transplant', '2026-03-01', 6]],
  );
});

// The four areas of a bed, each mulched with its material, and the work the review lists for them.
function mulched(...materials) {
  const areas = names.map((name, index) => ({
    ...plantedArea(name, index),
    mulch: [
      { id: `mulch-${index}`, material: { id: materials[index], name: materials[index], notes: '', version: 1 } },
    ],
  }));
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(...areas) };
  return {
    bed,
    drafts: [draft('draft-a', 'Spring', { ...garden, beds: [bed] })],
    activityProposals: areas.map(({ id, mulch }) => ({
      type: 'mulch',
      bedId: bed.id,
      areaId: id,
      changes: [{ facet: 'mulch', bed: bed.id, area: id, before: [], after: mulch }],
    })),
  };
}

test('the areas of a bed that need the same mulch are one activity, named and recorded with its areas', async (t) => {
  at(t);
  const { bed, ...fixture } = mulched('Bark', 'Straw', 'Straw', 'Straw');
  await openPlan(fixture);
  const titles = planRows().map((row) => row.querySelector('legend').textContent);
  assert.equal(titles.length, 2);
  assert.match(titles[0], /^Mulch · .*Tomato.* · Area 1$/);
  assert.equal(titles[1], 'Mulch · Areas 2–4');
  assert.match(planRows()[1].textContent, /Apply mulch in Herbs · Areas 2–4: Straw, covering/);
  await choosePlanDate(planRows()[1], day());
  const cell = [...draftCalendar().querySelectorAll('[data-month-day]')].find((item) =>
    item.getAttribute('aria-label').startsWith('Mar 10, 2026, 1 activity'),
  );
  assert.match(cell.textContent, /Mulch · Herbs · Areas 2–4$/);

  await tick('Select “Mulch · Areas 2–4”');
  await click('Record selected');
  await tick('I confirm all this work is done');
  await click('Record 1 activity');
  assert.deepEqual(
    recorded().map(({ activityType, bedId, areaId, areaIds }) => [activityType, bedId, areaId, areaIds]),
    [['mulch', bed.id, undefined, ['area-2', 'area-3', 'area-4']]],
  );
});

test('a mulch taken back to the draft joins the areas that need the same one', async (t) => {
  at(t);
  const { bed, ...fixture } = mulched('Straw', 'Straw', 'Straw', 'Bark');
  const [first] = fixture.activityProposals;
  await openPlan({
    ...fixture,
    activities: [
      {
        id: 'planned',
        bedId: bed.id,
        areaId: first.areaId,
        activityChanges: first.changes,
        status: 'planned',
        gardenId: garden.id,
        sourceDraftId: 'draft-a',
        plannedSourceVersion: 1,
        activityType: 'mulch',
        title: 'Mulch · Tomato · Area 1',
        notes: 'Straw from the barn',
        version: 1,
        order: 1,
        plannedDate: '2026-03-12',
      },
    ],
  });
  const titles = () => planRows().map((row) => row.querySelector('legend').textContent);
  assert.deepEqual(titles().slice(0, 1), ['Mulch · Areas 2–3']);
  assert.equal(titles().length, 2);
  await click('Move back to draft · Mulch · Tomato · Area 1');
  const [joined] = planRows().filter((row) => row.querySelector('legend').textContent === 'Mulch · Areas 1–3');
  assert.equal(titles().length, 2, titles().join(', '));
  assert.equal(joined.querySelector('textarea').value, 'Straw from the barn');
});

test('a bed mulched alike all over has one mulch activity, recorded for the whole bed', async (t) => {
  at(t);
  const { bed, ...fixture } = mulched('Straw', 'Straw', 'Straw', 'Straw');
  await openPlan(fixture);
  const [row, ...others] = planRows();
  assert.deepEqual(others, []);
  assert.equal(row.querySelector('legend').textContent, 'Mulch · Whole bed');
  await choosePlanDate(row, day());
  const cell = [...draftCalendar().querySelectorAll('[data-month-day]')].find((item) =>
    item.getAttribute('aria-label').startsWith('Mar 10, 2026, 1 activity'),
  );
  assert.match(cell.textContent, /Mulch · Herbs$/);

  await tick('Select “Mulch · Whole bed”');
  await click('Record selected');
  await tick('I confirm all this work is done');
  await click('Record 1 activity');
  assert.deepEqual(
    recorded().map(({ activityType, bedId, areaId }) => [activityType, bedId, areaId]),
    [['mulch', bed.id, undefined]],
  );
});

const cardLines = (group) =>
  [...group.querySelectorAll('details[data-draft-activity-card]')].map(
    (card) => card.querySelector('summary').textContent,
  );

test('in a bed with work still to do, only the cards of what is done say so', async (t) => {
  at(t);
  const work = (title, status) => ({
    id: title,
    bedId: garden.beds[0].id,
    status,
    gardenId: garden.id,
    sourceDraftId: 'draft-a',
    plannedSourceVersion: 1,
    activityType: 'care',
    title,
    notes: '',
    version: 1,
    order: 1,
    plannedDate: '2026-03-10',
    ...(status === 'completed' && { completedDate: '2026-03-10' }),
  });
  await openPlan({
    drafts: [draft('draft-a', 'Spring', garden)],
    activities: [work('Weed', 'completed'), work('Water', 'planned')],
  });
  const [bed] = activityGroups();
  assert.equal(bed.querySelector('summary').textContent, 'HerbsAll planned');
  assert.deepEqual(cardLines(bed), ['WaterMar 10, 2026 · Scheduled', 'WeedMar 10, 2026 · Completed']);
});

for (const [status, label] of [
  ['planned', 'All planned'],
  ['completed', 'All completed'],
])
  test(`the whole garden, like a bed, says “${label}”`, async (t) => {
    at(t);
    const work = (id, bedId) => ({
      id,
      bedId,
      status,
      gardenId: garden.id,
      sourceDraftId: 'draft-a',
      plannedSourceVersion: 1,
      activityType: 'care',
      title: id,
      notes: '',
      version: 1,
      order: 1,
      plannedDate: '2026-03-10',
      ...(status === 'completed' && { completedDate: '2026-03-10' }),
    });
    await openPlan({
      drafts: [draft('draft-a', 'Spring', garden)],
      activities: [work('Tidy the paths', ''), work('Weed', garden.beds[0].id)],
    });
    assert.deepEqual(
      activityGroups().map((group) => group.querySelector('summary').textContent),
      [`Whole garden${label}`, `Herbs${label}`],
    );
  });

async function openPhonePlan(t) {
  t.after(emulatePhone());
  at(t);
  await open(planted());
  await click('Drafts');
  await click('Go to draft');
  await click('Plan draft');
}

test('on a phone the plan’s calendar stands above the beds, counts a day’s work and goes to the one pressed under it', async (t) => {
  await openPhonePlan(t);
  assert.equal(draftCalendar().nextElementSibling, activityList());
  const [tomato, pepper] = planRows();
  await choosePlanDate(tomato, day());
  await choosePlanDate(pepper, day());
  const cell = draftCalendar().querySelector('[data-month-day][aria-pressed="true"]');
  assert.match(
    cell.getAttribute('aria-label'),
    /^Mar 10, 2026, 2 activities\. Direct sowing · Tomato · Area 1 · Herbs/,
  );
  const agenda = [...draftCalendar().querySelectorAll('[aria-label="Activities"] button')];
  assert.deepEqual(
    agenda.map((item) => item.textContent),
    ['Direct sowing · Tomato · Area 1', 'Direct sowing · Pepper · Area 2'],
  );
  await act(async () => agenda[1].click());
  assert.equal(document.activeElement, pepper, 'the row of the work pressed takes the focus');
});

// A finger lands on the room around a box, which is its label: the name is read out, not written.
const pressName = (label) => act(async () => tickBox(label).labels[0].click());

test('on a phone work is chosen by pressing the names of its boxes', async (t) => {
  await openPhonePlan(t);
  await pressName('Select “Direct sowing · Tomato · Area 1”');
  await pressName('Select “Direct sowing · Pepper · Area 2”');
  assert.equal(tickBox('Select “Direct sowing · Tomato · Area 1”').checked, true);
  assert.match(currentForm().textContent, /2 selected/);
});

test('on a phone the work chosen is recorded in a sheet that fills the screen', async (t) => {
  await openPhonePlan(t);
  await pressName('Select “Direct sowing · Tomato · Area 1”');
  await pressName('Select “Direct sowing · Pepper · Area 2”');
  await click('Record selected');
  const dialog = document.querySelector('dialog[open]');
  assert.ok(shownAsPage(dialog), 'the sheet fills a phone');
  await change(field('Date'), '2026-03-09');
  await tick('I confirm all this work is done');
  await click('Record 2 activities');
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.deepEqual(
    recorded().map(({ areaId, completedDate }) => [areaId, completedDate]),
    [
      ['area-1', '2026-03-09'],
      ['area-2', '2026-03-09'],
    ],
  );
});

test('in Italian work chosen and recorded is counted in the singular and in the plural', async (t) => {
  at(t);
  await open({ ...planted(), locale: 'it' });
  await editDraft('draft-a', 'Vai alla bozza');
  await click('Pianifica bozza');
  const count = () =>
    [...currentForm().querySelectorAll('p')].map((line) => line.textContent).find((text) => /selezionat/.test(text));
  await tick('Seleziona «Semina diretta · Tomato · Area 1»');
  assert.equal(count(), '1 selezionata');
  await tick('Seleziona «Semina diretta · Pepper · Area 2»');
  assert.equal(count(), '2 selezionate');
  await click('Registra selezionate');
  await tick('Confermo che tutto questo lavoro è stato eseguito');
  await click('Registra 2 attività');
  assert.match(currentForm().textContent, /2 attività sono state registrate\./);
});
