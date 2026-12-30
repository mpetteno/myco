/*
 * The base dressing of a preparation: what the planner advises for each group of areas, how a
 * person changes it, and the amounts that go with the work on the calendar, when it is recorded
 * and when they are corrected later.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  activityRow,
  calendar,
  change,
  choosePlanDate,
  click,
  currentForm,
  dressingRow,
  editDraft,
  emulatePhone,
  f,
  field,
  garden,
  open,
  record,
  rowButton,
  submit,
  switchPage,
  transplantReadinessFixture,
} from '../../support/ui/workspace.mjs';

const category = (kind, name) => ({ id: kind, name, version: 1, preparation_kind: kind });

const productCatalogue = {
  products: [],
  rates: [],
  categories: [
    category('compost', 'Compost'),
    category('manure', 'Manure'),
    category('pelleted_manure', 'Pelleted manure'),
    category('soil_amendment', 'Biochar'),
  ],
};

// A draft with a new bed: a demanding crop on 1 m² and a modest one on 1.5 m².
function dressingFixture() {
  const fixture = transplantReadinessFixture();
  const { crop, area } = fixture;
  const bean = { ...crop, id: 'bean', name: 'Bean' };
  const beans = patternArea('single', {
    id: 'beans',
    yCm: 100,
    lengthCm: 150,
    pattern: { ...area.pattern, crop: bean },
  });
  const bed = { ...fixture.bed, lengthCm: 250, areaPlan: patternPlan(area, beans) };
  const doc = { ...fixture.garden, beds: [bed] };
  fixture.drafts[0].document.beds = [bed];
  fixture.references.plant_guidance[0].organic_feed_level = 'abundant';
  fixture.references.plant_guidance.push({ crop_id: bean.id, cultivar_id: null, organic_feed_level: 'low' });
  const changes = [{ facet: 'bed', bed: bed.id, area: null, before: null, after: bed }];
  const activityProposals = [{ type: 'layout', bedId: bed.id, changes }];
  return { ...fixture, garden: doc, activityProposals, productCatalogue, records: [] };
}

const preparation = () => activityRow('Layout work');

const dressing = () => preparation().querySelector('[aria-label="Base dressing"]');

const groups = () => [...dressing().querySelectorAll('fieldset')];

const choice = (group, label) => rowButton(group, label);

// The amount of a material, by the label a screen reader says: it is not written beside the field.
const amount = (name, within = document) =>
  [...within.querySelectorAll('label')].find((label) => label.textContent.startsWith(name))?.control;

const lines = () => [...dressing().querySelectorAll('li')].map((line) => line.querySelector('strong').textContent);

async function openPlanner(t, options = {}) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open({ ...dressingFixture(), ...options });
  await editDraft();
  await click('Plan draft');
  await settle();
}

test('each group of areas says the ground its amounts are worked out from', async (t) => {
  await openPlanner(t);
  const [demanding, modest] = groups();
  assert.match(demanding.querySelector('legend').textContent, /area 1 · 1 m²/);
  assert.match(
    modest.querySelector('legend').textContent,
    /area 2 · 1\.5 m²/,
    'the ground its amounts are worked out from',
  );
});

test('a group of areas is offered the mix and each material alone, with its amount', async (t) => {
  await openPlanner(t);
  const [demanding] = groups();
  assert.match(choice(demanding, 'Suggested mix').textContent, /2 kg Compost \+ 2 kg Manure/);
  assert.match(choice(demanding, 'Compost alone').textContent, /4 kg/);
  assert.match(choice(demanding, 'Pelleted manure alone').textContent, /250 g/);
});

test('a material that does not suit the crops of a group says so and cannot be chosen', async (t) => {
  await openPlanner(t);
  const [, modest] = groups();
  assert.match(choice(modest, 'Manure alone').textContent, /not suitable/);
  assert.equal(choice(modest, 'Manure alone').disabled, true);
});

test('the mix of each group is in the list already, with the total for the bed', async (t) => {
  await openPlanner(t);
  assert.deepEqual(lines(), ['Compost', 'Manure', 'Compost']);
  assert.match(dressing().textContent, /Total for the bed: 3.5 kg Compost · 2 kg Manure/);
});

test('a chosen material and a changed amount go with the work, and come back when it leaves the calendar', async (t) => {
  await openPlanner(t);
  await act(async () => choice(groups()[0], 'Pelleted manure alone').click());
  assert.deepEqual(lines(), ['Pelleted manure', 'Compost']);
  await change(amount('Amount of Pelleted manure'), '300');
  assert.ok(rowButton(dressing(), 'Restore the suggested amounts'));
  await click('Save draft changes');
  assert.deepEqual(
    f().draftActivities['draft-a'].rows[0].amendments.lines.map((line) => line.grams),
    [300, 1500],
  );
  await choosePlanDate(preparation(), '2026-03-10');
  await act(async () => rowButton(preparation(), 'Schedule').click());
  const spread = f().planWrites[0].details.amendments;
  assert.deepEqual(
    spread.map(({ name, grams, areaIds }) => [name, grams, areaIds.length]),
    [
      ['Pelleted manure', 300, 1],
      ['Compost', 1500, 1],
    ],
  );
  const scheduled = () => document.getElementById(f().activities[0].id);
  assert.match(scheduled().textContent, /300 g Pelleted manure · area 1/);
  await act(async () => rowButton(scheduled(), 'Move back to draft').click());
  await settle();
  assert.equal(amount('Amount of Pelleted manure').value, '300');
  assert.deepEqual(lines(), ['Pelleted manure', 'Compost']);
});

test('on a phone the dressing of a preparation is chosen in the plan, and goes with the work', async (t) => {
  t.after(emulatePhone());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(dressingFixture());
  await click('Drafts');
  await click('Go to draft');
  await click('Plan draft');
  await settle();
  assert.deepEqual(lines(), ['Compost', 'Manure', 'Compost']);
  await act(async () => choice(groups()[0], 'Pelleted manure alone').click());
  await change(amount('Amount of Pelleted manure'), '300');
  await choosePlanDate(preparation(), '2026-03-10');
  await act(async () => rowButton(preparation(), 'Schedule').click());
  assert.deepEqual(
    f().planWrites[0].details.amendments.map(({ name, grams }) => [name, grams]),
    [
      ['Pelleted manure', 300],
      ['Compost', 1500],
    ],
  );
});

test('an amount left empty goes back to the last good one', async (t) => {
  await openPlanner(t);
  const input = () => amount('Amount of Manure');
  await change(input(), '3');
  await change(input(), '');
  assert.equal(input().getAttribute('aria-invalid'), 'true');
  // The field is left once the press that left it has ended, a moment later.
  await act(async () => {
    input().focus();
    input().blur();
    await new Promise((done) => setTimeout(done));
  });
  assert.equal(input().value, '3');
});

test('a changed amount goes back to the advice with Restore the suggested amounts', async (t) => {
  await openPlanner(t);
  const input = () => amount('Amount of Manure');
  await change(input(), '3');
  await act(async () => rowButton(dressing(), 'Restore the suggested amounts').click());
  assert.equal(input().value, '2');
});

test('a material is added by hand with Enter, which sends nothing', async (t) => {
  await openPlanner(t);
  // The fields that add a material stand under the materials, whose amounts are labelled too.
  const labelled = (label) =>
    [...dressing().querySelectorAll('label')]
      .findLast((item) => item.textContent.startsWith(label))
      .querySelector('input, select');
  await change(labelled('Material'), 'soil_amendment');
  await change(labelled('Product name'), 'Local char');
  await change(labelled('Amount'), '2');
  await act(async () => {
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    assert.equal(labelled('Amount').dispatchEvent(enter), false);
  });
  assert.equal(lines().at(-1), 'Local char');
  assert.match(dressing().textContent, /2 kg Local char/);
});

// The preparation recorded as done, with the amounts the plan advised unless `spread` changes them first.
async function recordDone(t, spread = async () => {}) {
  await openPlanner(t);
  await act(async () => rowButton(preparation(), 'Record done').click());
  await spread();
  await act(async () => field('I confirm').click());
  await submit();
  await settle();
}

const kept = () => f().activities[0].completedAmendments.map(({ name, grams }) => [name, grams]);

test('recording asks the amounts really spread', async (t) => {
  await recordDone(t, () => change(amount('Amount of Manure'), '1.5'));
  assert.deepEqual(kept(), [
    ['Compost', 2000],
    ['Manure', 1500],
    ['Compost', 1500],
  ]);
});

test('what was spread is corrected afterwards from the calendar of Actual state', async (t) => {
  await recordDone(t);
  await click('Back to draft');
  await switchPage('actualState');
  await calendar();
  await settle();
  const correct = () => document.querySelector('[aria-label^="Correct what was spread"]');
  await act(async () => correct().click());
  await settle();
  await change(amount('Amount of Manure'), '1');
  await act(async () => rowButton(document.querySelector('dialog[open]'), 'Save what was spread').click());
  await settle();
  assert.deepEqual(kept()[1], ['Manure', 1000]);
  assert.match(document.body.textContent, /1 kg Manure/);
});

// The green card of the preparation recorded as done, and the sheet that corrects what was spread.
const doneCard = () => document.getElementById(f().activities[0].id);

const sheet = () => document.querySelector('dialog[open]');

test('a correction of what was spread that is cancelled sends nothing', async (t) => {
  await recordDone(t);
  await act(async () => rowButton(doneCard(), 'Correct what was spread').click());
  await settle();
  await act(async () => rowButton(sheet(), 'Cancel').click());
  assert.equal(sheet(), null);
  assert.equal(f().amendmentWrites, undefined);
});

test('the green card of work done corrects what was spread, and the record stays', async (t) => {
  await recordDone(t);
  assert.match(doneCard().textContent, /2 kg Manure/);
  const records = f().records.length;
  const { completedDate } = f().activities[0];

  await act(async () => rowButton(doneCard(), 'Correct what was spread').click());
  await settle();
  await change(amount('Amount of Manure', sheet()), '1');
  await act(async () => rowButton(sheet(), 'Save what was spread').click());
  await settle();
  assert.equal(sheet(), null);
  assert.equal(f().amendmentWrites.length, 1);
  assert.match(doneCard().textContent, /1 kg Manure/, 'the card reads it again');
  assert.equal(f().records.length, records);
  assert.deepEqual([f().activities[0].status, f().activities[0].completedDate], ['completed', completedDate]);

  await act(async () => rowButton(doneCard(), 'Correct what was spread').click());
  await settle();
  assert.equal(amount('Amount of Manure', sheet()).value, '1', 'it opens on what was saved');
});

test('ground fed before is taken off, and says when', async (t) => {
  const fixture = dressingFixture();
  const [bed] = fixture.garden.beds;
  const ground = [{ xCm: bed.xCm, yCm: bed.yCm, widthCm: bed.widthCm, lengthCm: 100 }];
  const line = { id: 'line', kind: 'compost', name: 'Compost', grams: 8000, fullDose: 4000, areas: [], ground };
  const done = {
    id: 'fed',
    gardenId: garden.id,
    bedId: bed.id,
    activityType: 'care',
    plannedDate: '2026-02-01',
    title: 'Fed',
    notes: '',
    status: 'completed',
    completedDate: '2026-02-01',
    version: 1,
    order: 1,
    completedAmendments: [line],
  };
  await openPlanner(t, { ...fixture, activities: [done], records: [record('start', '2026-01-01', garden)] });
  const [fed] = groups();
  assert.match(fed.textContent, /Feb 1, 2026 · 8 kg of Compost, already taken off/);
  assert.match(fed.textContent, /last 12 months is enough/);
  assert.equal(choice(fed, 'Nothing to spread').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(lines(), ['Compost']);
});

test('without the catalogue the dressing says so and no work is sent', async (t) => {
  await openPlanner(t, { productLoadError: true });
  assert.match(dressing().textContent, /could not be loaded/);
  await choosePlanDate(preparation(), '2026-03-10');
  await act(async () => rowButton(preparation(), 'Schedule').click());
  assert.equal(f().planWrites?.length ?? 0, 0);
  assert.match(document.body.textContent, /Wait until the base dressing advice has loaded/);
});

test('advice that could not be loaded is read again with Try again', async (t) => {
  await openPlanner(t, { productLoadError: true });
  f().productLoadError = false;
  await act(async () => rowButton(dressing(), 'Try again').click());
  await settle();
  assert.deepEqual(lines(), ['Compost', 'Manure', 'Compost']);
});

// The same bed used again: its ground is there already, and only its first area gets a new crop.
function usedAgain() {
  const fixture = dressingFixture();
  const [bed] = fixture.garden.beds;
  const [area] = bed.areaPlan.areas;
  fixture.drafts[0].document.seedbed.links = [];
  const planting = {
    type: 'planting',
    bedId: bed.id,
    areaId: area.id,
    changes: [{ facet: 'crop', bed: bed.id, area: area.id, before: null, after: { pattern: area.pattern } }],
  };
  return { ...fixture, activityProposals: [planting] };
}

const inDressing = () => dressingRow().querySelector('[aria-label="Base dressing"]');

const summary = () => dressingRow().closest('details').querySelector('summary').textContent;

test('a bed used again gets a dressing of its own, fed before the planting', async (t) => {
  await openPlanner(t, usedAgain());
  assert.match(inDressing().textContent, /Total for the bed: 2 kg Compost · 2 kg Manure/);
  assert.equal(inDressing().querySelectorAll('fieldset').length, 1, 'only the area with a new crop');
  await choosePlanDate(dressingRow(), '2026-03-10');
  await act(async () => rowButton(dressingRow(), 'Schedule').click());
  const [{ details }] = f().planWrites;
  assert.deepEqual([details.activityType, details.title, details.areaId], ['care', 'Dressing', undefined]);
  const { areaId } = usedAgain().activityProposals[0];
  assert.deepEqual(
    details.amendments.map(({ grams, areaIds }) => [grams, areaIds]),
    [
      [2000, [areaId]],
      [2000, [areaId]],
    ],
  );
  await settle();
  assert.equal(dressingRow(), undefined, 'it is not proposed again');
  await act(async () => rowButton(document.getElementById(f().activities[0].id), 'Move back to draft').click());
  await settle();
  assert.match(inDressing().textContent, /Total for the bed: 2 kg Compost · 2 kg Manure/);
});

test('a dressing left out is remembered when the plan is opened again', async (t) => {
  await openPlanner(t, usedAgain());
  await act(async () => rowButton(dressingRow(), 'Not needed').click());
  assert.match(summary(), /Nothing to spread/);
  assert.equal(rowButton(dressingRow(), 'Schedule').disabled, true);
  await click('Save draft changes');
  await click('Back to draft');
  await click('Plan draft');
  await settle();
  assert.match(summary(), /Nothing to spread/);
});

test('a dressing left out comes back without a date, which stops nothing else from being scheduled', async (t) => {
  await openPlanner(t, usedAgain());
  await act(async () => rowButton(dressingRow(), 'Not needed').click());
  await choosePlanDate(activityRow('Direct sowing'), '2026-04-10');
  await act(async () => rowButton(inDressing(), 'Restore the suggested amounts').click());
  assert.match(summary(), /Undated/);
  await submit();
  assert.deepEqual(
    f().planWrites.map(({ details }) => details.activityType),
    ['planting'],
    'a dressing without a date stays in the draft',
  );
});

test('on a phone a way to feed the ground is pressed, and its materials take the place of the mix', async (t) => {
  t.after(emulatePhone());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(dressingFixture());
  await click('Drafts');
  await click('Go to draft');
  await click('Plan draft');
  await settle();
  const pressed = (label) => choice(groups()[0], label).getAttribute('aria-pressed');
  assert.deepEqual([pressed('Suggested mix'), pressed('Pelleted manure alone')], ['true', 'false']);
  await act(async () => choice(groups()[0], 'Pelleted manure alone').click());
  assert.deepEqual([pressed('Suggested mix'), pressed('Pelleted manure alone')], ['false', 'true']);
  assert.deepEqual(lines(), ['Pelleted manure', 'Compost']);
});

test('in Italian a group says its ground, a material alone its amount and the bed its total', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open({ ...dressingFixture(), locale: 'it' });
  await editDraft('draft-a', 'Vai alla bozza');
  await click('Pianifica bozza');
  await settle();
  const said = currentForm().querySelector('[aria-label="Concimazione di fondo"]');
  const [, modest] = said.querySelectorAll('fieldset');
  assert.equal(modest.querySelector('legend').textContent, 'area 2 · 1,5 m²');
  assert.equal(rowButton(modest, 'Solo Compost').textContent, 'Solo Compost1,5 kg');
  assert.match(said.textContent, /Totale per la proda: 3,5 kg Compost · 2 kg Manure/);
});
