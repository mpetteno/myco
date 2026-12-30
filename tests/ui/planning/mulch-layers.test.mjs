/*
 * A mulch of several layers in the plan of a draft, divided into one activity for each: their titles
 * and dates, what waits for the layer below, and the way back to one activity.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  act,
  button,
  choosePlanDate,
  click,
  currentForm,
  draft,
  draftCalendar,
  editDraft,
  emulatePhone,
  f,
  garden,
  open,
  planDay,
  planRows,
  rowButton,
} from '../../support/ui/workspace.mjs';

const layer = (name, index) => ({ id: `${name}-${index}`, material: { id: name, name, notes: '', version: 1 } });

// A bed of two areas, each to mulch with straw under leaves.
function mulched() {
  const areas = [0, 1].map((index) => ({
    ...patternArea('single', { id: `area-${index}`, xCm: 0, yCm: index * 40, lengthCm: 40 }),
    mulch: [layer('Straw', index), layer('Leaves', index)],
  }));
  const bed = { ...garden.beds[0], lengthCm: 80, areaPlan: patternPlan(...areas) };
  return {
    drafts: [draft('draft-a', 'Autumn', { ...garden, beds: [bed] })],
    activityProposals: areas.map(({ id, mulch }) => ({
      type: 'mulch',
      bedId: bed.id,
      areaId: id,
      changes: [{ facet: 'mulch', bed: bed.id, area: id, before: [], after: mulch }],
    })),
  };
}

async function openPlan(t) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(mulched());
  await editDraft();
  await click('Plan draft');
}

const titles = () => planRows().map((row) => row.querySelector('legend').textContent);
const press = (row, label) => act(async () => rowButton(row, label).click());
const staged = () => f().drafts[0].document.beds[0].areaPlan.areas.map(({ mulchByLayer }) => mulchByLayer);

const divided = ['Mulch · Whole bed · Straw, layer 1 of 2', 'Mulch · Whole bed · Leaves, layer 2 of 2'];

// The plan with its mulch divided: the straw, then the leaves.
async function openDivided(t) {
  await openPlan(t);
  await click('Lay the layers on different days');
}

test('a mulch is divided into its layers, an activity each', async (t) => {
  await openPlan(t);
  assert.deepEqual(titles(), ['Mulch · Whole bed']);
  await click('Lay the layers on different days');
  assert.deepEqual(staged(), [true, true]);
  assert.deepEqual(titles(), divided);
  const [straw] = planRows();
  assert.equal(document.activeElement, straw);
  assert.match(straw.textContent, /Apply mulch in Herbs: Straw, covering/);
});

test('a layer of a divided mulch is on the plan’s calendar on its own day', async (t) => {
  await openDivided(t);
  const [, leaves] = planRows();
  await choosePlanDate(leaves, '2026-03-24');
  const cell = [...draftCalendar().querySelectorAll('[data-month-day]')].find((item) =>
    item.getAttribute('aria-label').startsWith('Mar 24, 2026, 1 activity'),
  );
  assert.match(cell.textContent, /Mulch · Leaves · Herbs$/);
});

test('the layers of a divided mulch are put together again', async (t) => {
  await openDivided(t);
  // A layer that has its day already is put together like the other.
  await choosePlanDate(planRows()[1], '2026-03-24');
  await press(planRows()[0], 'Lay the layers together');
  assert.deepEqual(staged(), [undefined, undefined]);
  assert.deepEqual(titles(), ['Mulch · Whole bed']);
});

test('a layer waits for the one below', async (t) => {
  await openDivided(t);
  const [straw, leaves] = planRows();
  assert.equal(rowButton(leaves, 'Record done').disabled, true);
  assert.match(leaves.textContent, /Record the mulch layer under this one first/);
  assert.equal(rowButton(straw, 'Record done').disabled, false);
});

// The divided mulch with its straw on the calendar.
async function scheduleStraw(t) {
  await openDivided(t);
  const [straw] = planRows();
  await choosePlanDate(straw, '2026-03-12');
  await press(straw, 'Schedule');
}

test('a layer goes on the calendar alone, for all the areas of the mulch', async (t) => {
  await scheduleStraw(t);
  const { details } = f().planWrites[0];
  assert.deepEqual([details.areaIds, details.mulchLayer], [['area-0', 'area-1'], 1]);
  assert.deepEqual(titles(), divided.slice(1));
});

test('layers cannot be put together while one of them is on the calendar', async (t) => {
  await scheduleStraw(t);
  assert.equal(button('Lay the layers together'), undefined);

  await click(`Move back to draft · ${divided[0]}`);
  assert.deepEqual([...titles()].sort(), [...divided].sort());
  assert.ok(button('Lay the layers together'));
});

// The plan of a phone, which has the drafts in a page of their own, with its mulch divided.
async function openDividedOnPhone(t) {
  t.after(emulatePhone());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(mulched());
  await click('Drafts');
  await click('Go to draft');
  await click('Plan draft');
  await click('Lay the layers on different days');
}

test('on a phone the layers are divided, each given its day in its own row', async (t) => {
  await openDividedOnPhone(t);
  assert.deepEqual(titles(), divided);
  const [straw, leaves] = planRows();
  await choosePlanDate(straw, '2026-03-17');
  await choosePlanDate(leaves, '2026-03-24');
  assert.equal(planDay(straw, '2026-03-17').getAttribute('aria-pressed'), 'true');
  assert.equal(planDay(leaves, '2026-03-24').getAttribute('aria-pressed'), 'true');
  const days = [...draftCalendar().querySelectorAll('[data-month-day]')]
    .map((item) => item.getAttribute('aria-label'))
    .filter((label) => /, 1 activity/.test(label));
  assert.deepEqual(
    days.map((label) => label.slice(0, 12)),
    ['Mar 17, 2026', 'Mar 24, 2026'],
    'the plan’s calendar has each layer on its day',
  );
});

test('on a phone the layers of a divided mulch are put together again', async (t) => {
  await openDividedOnPhone(t);
  await press(planRows()[0], 'Lay the layers together');
  assert.deepEqual(titles(), ['Mulch · Whole bed']);
});

test('in Italian each layer of a divided mulch says its material, its place among the layers and its ground', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open({ ...mulched(), locale: 'it' });
  await editDraft('draft-a', 'Vai alla bozza');
  await click('Pianifica bozza');
  await click('Posa gli strati in date diverse');
  assert.deepEqual(
    [...currentForm().querySelectorAll('li fieldset[id] > legend')].map((legend) => legend.textContent),
    ['Pacciamatura · Intera proda · Straw, strato 1 di 2', 'Pacciamatura · Intera proda · Leaves, strato 2 di 2'],
  );
  assert.match(currentForm().textContent, /Distribuisci la pacciamatura in Herbs: Straw, su 0,8 m²\./);
});
