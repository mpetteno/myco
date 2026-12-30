/*
 * Mulch taken off and plants taken out in the plan of a draft: how the work is listed and named,
 * what the place of an area that goes waits for, and the order it is all recorded in together.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  act,
  activityGroups,
  change,
  choosePlanDate,
  click,
  currentForm,
  draft,
  draftCalendar,
  editDraft,
  emulatePhone,
  f,
  field,
  garden,
  open,
  planCard,
  planCards,
  planRows,
  record,
  rowButton,
  tick,
  tickBox,
} from '../../support/ui/workspace.mjs';

const straw = (id) => [{ id: `straw-${id}`, material: { id: 'straw', name: 'Straw', notes: '', version: 1 } }];
const ids = ['a', 'b', 'c'];

const planted = (id, values = {}) => {
  const place = { id, xCm: 0, yCm: ids.indexOf(id) * 30, lengthCm: 30, rowCount: 1, mulch: straw(id) };
  const area = patternArea('single', { ...place, ...values });
  return {
    ...area,
    pattern: { ...area.pattern, crop: { ...area.pattern.crop, id: `crop-${id}`, name: `Crop ${id}` } },
  };
};

const bedOf = (...areas) => ({ ...garden.beds[0], areaPlan: patternPlan(...areas) });
const bed = bedOf();

// The recorded bed has three planted, mulched areas. The draft takes the mulch off two, and puts a new area where the third was, or leaves its place bare.
function cleared({ replaced = true } = {}) {
  const added = planted('n', { yCm: 60, mulch: [] });
  const next = bedOf(planted('a', { mulch: [] }), planted('b', { mulch: [] }), ...(replaced ? [added] : []));
  const mulchOff = (area, values = {}) => ({
    type: 'mulch',
    bedId: bed.id,
    areaId: area,
    changes: [{ facet: 'mulch', bed: bed.id, area, before: straw(area), after: [], ...values }],
  });
  const { xCm, yCm, widthCm, lengthCm } = added;
  return {
    drafts: [draft('draft-a', 'Autumn', { ...garden, beds: [next] })],
    records: [record('existing', '2026-01-01', { ...garden, beds: [bedOf(...ids.map((id) => planted(id)))] })],
    activityProposals: [
      ...(replaced
        ? [
            {
              type: 'layout',
              bedId: bed.id,
              areaId: 'n',
              changes: [
                { facet: 'area', bed: bed.id, area: 'n', before: null, after: { xCm, yCm, widthCm, lengthCm } },
              ],
            },
          ]
        : []),
      {
        type: 'planting',
        bedId: bed.id,
        areaId: 'c',
        changes: [{ facet: 'crop', bed: bed.id, area: 'c', before: { kind: 'rows' }, after: null, leaves: true }],
      },
      mulchOff('a'),
      mulchOff('c', { leaves: true }),
      mulchOff('b'),
    ],
  };
}

async function openPlan(t, fixture = cleared()) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
}

const titles = () =>
  [...activityGroups()[0].querySelectorAll('li fieldset[id] > legend')].map((legend) => legend.textContent);

const rowOf = (title) => planRows().find((row) => row.querySelector('legend').textContent.startsWith(title));
const press = (row, label) => act(async () => rowButton(row, label).click());

const closedLine = (card) => card.querySelector(':scope > summary').textContent;

// The cards a preparation holds, by what their closed lines say.
const stepsIn = (card) =>
  [...card.querySelectorAll('ul[aria-label="Layout work"] details[data-draft-activity-card]')].map(closedLine);

const outerCard = (row) => planCard(row).parentElement.closest('details[data-draft-activity-card]');

test('clearings lead the preparation of their bed, named after what they take away and where', async (t) => {
  await openPlan(t);
  assert.deepEqual(titles(), [
    'Take off the mulch · Areas 1–2',
    'Take off the mulch · Crop c · Area 3',
    'Remove the plants · Crop c · Area 3',
    'Layout work',
  ]);
  assert.match(rowOf('Take off the mulch · Areas').textContent, /Take all the mulch \(Straw\) off Herbs · Areas 1–2\./);
  assert.match(
    rowOf('Remove the plants').textContent,
    /Take all the plants out of Herbs · Area 3, as numbered until now\./,
  );
});

test('what an area that goes still holds and the ground laid in its place are the steps of one preparation', async (t) => {
  await openPlan(t);
  const [preparation] = planCards('Layout work');
  assert.equal(closedLine(preparation), 'Layout work3 to do');
  assert.deepEqual(stepsIn(preparation), [
    'Take off the mulch · Crop c · Area 3Undated',
    'Remove the plants · Crop c · Area 3Undated',
    'Preparing the groundUndated',
  ]);
  assert.equal(outerCard(rowOf('Remove the plants')), preparation);
  assert.equal(outerCard(rowOf('Layout work')), preparation, 'the ground is a card among the others');
  assert.equal(outerCard(rowOf('Take off the mulch · Areas')), null, 'the mulch of areas that stay is work of its own');
  assert.ok(tickBox('Select “Layout work”'), 'the ground keeps its own box');
});

test('each step of a preparation is a card with its own day', async (t) => {
  await openPlan(t);
  const [preparation] = planCards('Layout work');
  await choosePlanDate(rowOf('Remove the plants'), '2026-03-12');
  await choosePlanDate(rowOf('Layout work'), '2026-03-14');
  assert.deepEqual(stepsIn(preparation), [
    'Take off the mulch · Crop c · Area 3Undated',
    'Remove the plants · Crop c · Area 3Mar 12, 2026',
    'Preparing the groundMar 14, 2026',
  ]);
  assert.equal(closedLine(preparation), 'Layout work3 to do');
  assert.match(activityGroups()[0].querySelector('summary').textContent, /4 of 4 to plan/);
});

// The boxes of the three steps of the preparation, and the box that chooses them all.
const steps = ['Take off the mulch · Crop c', 'Remove the plants', 'Layout work”'].map((title) => `Select “${title}`);
const wholePreparation = 'Select all of “Layout work” (3)';

test('the box of a preparation chooses all its steps and no other work of the bed', async (t) => {
  await openPlan(t);
  await tick(wholePreparation);
  assert.deepEqual(
    steps.map((label) => tickBox(label).checked),
    [true, true, true],
  );
  assert.equal(tickBox('Select “Take off the mulch · Areas').checked, false, 'other work of the bed is left as it is');
});

test('the box of a preparation is half full when some of its steps are chosen', async (t) => {
  await openPlan(t);
  await tick(wholePreparation);
  await tick(steps[1]);
  const whole = tickBox(wholePreparation);
  assert.deepEqual([whole.checked, whole.indeterminate], [false, true]);
});

test('the half full box of a preparation chooses all its steps again, then none', async (t) => {
  await openPlan(t);
  await tick(wholePreparation);
  await tick(steps[1]);
  await tick(wholePreparation);
  await tick(wholePreparation);
  assert.deepEqual(
    steps.map((label) => tickBox(label).checked),
    [false, false, false],
  );
});

test('a clearing opened from the calendar opens the preparation it stands in', async (t) => {
  await openPlan(t);
  await choosePlanDate(rowOf('Remove the plants'), '2026-03-12');
  const [preparation] = planCards('Layout work');
  preparation.open = false;
  await act(async () => rowButton(draftCalendar(), 'Remove the plants · Crop c · Area 3').click());
  assert.equal(preparation.open, true);
  assert.equal(planCard(rowOf('Remove the plants')).open, true);
});

test('an area that goes with nothing in its place still has a preparation card for its clearings', async (t) => {
  await openPlan(t, cleared({ replaced: false }));
  assert.deepEqual(titles(), [
    'Take off the mulch · Whole bed',
    'Take off the mulch · Crop c · Area 3',
    'Remove the plants · Crop c · Area 3',
  ]);
  const [preparation] = planCards('Layout work');
  assert.equal(closedLine(preparation), 'Layout work2 to do');
  assert.equal(stepsIn(preparation).length, 2);
  await tick('Select “Take off the mulch · Crop c');
  await tick('Select “Remove the plants');
  await click('Record selected');
  await click('Record 2 activities');
  await change(field('Date'), '2026-03-01');
  await tick('I confirm all this work is done');
  // Once they are recorded the review proposes only the work of the areas that stay.
  f().activityProposals = f().activityProposals.filter(({ changes }) => !changes.some(({ leaves }) => leaves));
  await click('Record 2 activities');
  assert.equal(closedLine(planCards('Layout work')[0]), 'Layout workCompleted');
  assert.deepEqual(stepsIn(planCards('Layout work')[0]), [
    'Take off the mulch · Crop c · Area 3Mar 1, 2026 · Completed',
    'Remove the plants · Crop c · Area 3Mar 1, 2026 · Completed',
  ]);
});

test('the place of an area that goes waits for its clearings', async (t) => {
  await openPlan(t);
  const layout = rowOf('Layout work');
  assert.equal(rowButton(layout, 'Record done').disabled, true);
  assert.match(layout.textContent, /An area that goes still holds plants or mulch here/);
  assert.equal(rowButton(rowOf('Remove the plants'), 'Record done').disabled, false);
});

test('Record done on a row of the plan opens with the title of the row, its area number in it', async (t) => {
  await openPlan(t);
  await press(rowOf('Remove the plants'), 'Record done');
  const shown = [...document.querySelectorAll('dialog[open] input')].map((input) => input.value);
  assert.ok(
    shown.some((value) => /^Remove the plants · .* · Area \d+$/.test(value)),
    `the title in the dialog: ${JSON.stringify(shown)}`,
  );
});

test('the mulch taken off several areas is planned as one activity', async (t) => {
  await openPlan(t);
  await choosePlanDate(rowOf('Take off the mulch · Areas'), '2026-03-12');
  await press(rowOf('Take off the mulch · Areas'), 'Schedule');
  const { details } = f().planWrites[0];
  assert.deepEqual([details.activityType, details.areaIds], ['mulch', ['a', 'b']]);
});

test('recorded together, what goes with its area is done first, then the ground, then the other clearings', async (t) => {
  await openPlan(t);
  await tick('Select all (4)');
  await click('Record selected');
  await click('Record 4 activities');
  await change(field('Date'), '2026-03-01');
  await tick('I confirm all this work is done');
  await click('Record 4 activities');
  const done = f().activities.filter(({ status }) => status === 'completed');
  assert.deepEqual(
    done.map(({ title }) => title.split(' · ')[0]),
    ['Take off the mulch', 'Remove the plants', 'Layout work', 'Take off the mulch'],
  );
});

// One row of three plants: one died, one came to the end of its cycle, and the draft takes those two out.
function spent() {
  const row = (values) => planted('a', { widthCm: 50, lengthCm: 100, mulch: [], ...values });
  const [first, second] = ['0:0:0', '0:0:1'];
  const marks = { [first]: 'dead', [second]: 'finished' };
  const { id: _id, name: _name, xCm: _x, yCm: _y, widthCm: _width, lengthCm: _length, mulch: _mulch, ...crop } = row();
  const removal = { facet: 'plant-removal', bed: bed.id, area: 'a', positions: [first, second] };
  return {
    drafts: [draft('draft-a', 'Autumn', { ...garden, beds: [bedOf(row({ removedPlantPositions: [first, second] }))] })],
    records: [record('existing', '2026-01-01', { ...garden, beds: [bedOf(row({ spentPlantPositions: marks }))] })],
    activityProposals: [
      {
        type: 'planting',
        bedId: bed.id,
        areaId: 'a',
        changes: [{ ...removal, before: { ...crop, spentPlantPositions: marks }, after: crop }],
      },
    ],
  };
}

test('spent plants taken out of an area that keeps its crop are work of their own, named after how many go', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(spent());
  await editDraft();
  await click('Plan draft');
  assert.deepEqual(titles(), ['Remove 2 plants · Crop a · Area 1']);
  const row = rowOf('Remove 2 plants');
  assert.match(
    row.textContent,
    /Take 2 plants out of Herbs · Area 1 \(1 dead · 1 at end of cycle\)\. The others stay\./,
  );
  await choosePlanDate(row, '2026-03-12');
  await press(row, 'Schedule');
  const { details } = f().planWrites[0];
  assert.deepEqual([details.activityType, details.areaId, details.plantRemoval], ['planting', 'a', true]);
});

test('on a phone a step of a preparation is given its own day', async (t) => {
  t.after(emulatePhone());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(cleared());
  // A phone has the drafts in a page of their own.
  await click('Drafts');
  await click('Go to draft');
  await click('Plan draft');
  await choosePlanDate(rowOf('Remove the plants'), '2026-03-12');
  assert.deepEqual(stepsIn(planCards('Layout work')[0]), [
    'Take off the mulch · Crop c · Area 3Undated',
    'Remove the plants · Crop c · Area 3Mar 12, 2026',
    'Preparing the groundUndated',
  ]);
});

test('in Italian the clearings say what they take away and from which areas, beside a preparation of 3 steps', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open({ ...cleared(), locale: 'it' });
  await editDraft('draft-a', 'Vai alla bozza');
  await click('Pianifica bozza');
  assert.deepEqual(
    [...currentForm().querySelectorAll('li fieldset[id] > legend')].map((legend) => legend.textContent),
    [
      'Togli la pacciamatura · Aree 1–2',
      'Togli la pacciamatura · Crop c · Area 3',
      'Rimuovi le piante · Crop c · Area 3',
      'Lavori di preparazione',
    ],
  );
  assert.match(currentForm().textContent, /Togli tutta la pacciamatura \(Straw\) da Herbs · Aree 1–2\./);
  assert.match(currentForm().textContent, /Lavori di preparazione3 lavori da fare/);
});
